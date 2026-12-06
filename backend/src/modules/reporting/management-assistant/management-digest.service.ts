import { Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash } from 'node:crypto';
import type { ManagementDigest } from '../../../../generated/prisma/client.js';
import { badRequest, forbidden, serviceUnavailable } from '../../../common/http-errors.js';
import { businessDate } from '../../../common/request-validation.js';
import { assertActiveUser, safeUser, sessionUserInclude } from '../../identity/session.service.js';
import { RetailCore } from '../../retail/retail-core.service.js';
import type { Principal } from '../../retail/retail.types.js';
import { ReportsService } from '../reports/reports.service.js';
import { ManagementAttention } from './management-attention.service.js';
import { ManagementExplanation } from './management-explanation.service.js';
import { grounded } from './management-grounding.js';
import { priorPeriod, profitPermissions, reportMoney } from './management-insights.service.js';

const hourlyClock = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Ho_Chi_Minh',
  hour: '2-digit',
  hourCycle: 'h23',
});
const retryDelay = 5 * 60_000;

export function managementDigestDay(now: Date) {
  return Number(hourlyClock.format(now)) >= 22 ? businessDate(now) : undefined;
}

@Injectable()
export class ManagementDigestService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(ManagementDigestService.name);

  private timer?: ReturnType<typeof setInterval>;

  private running = false;

  constructor(
    private readonly core: RetailCore,
    private readonly config: ConfigService,
    private readonly reports: ReportsService,
    private readonly attention: ManagementAttention,
    private readonly explanation: ManagementExplanation,
  ) {}

  onModuleInit() {
    if (this.delivery()) {
      this.timer = setInterval(() => void this.sendDue(), 60_000);
      this.timer.unref();
      void this.sendDue();
    }
  }

  onModuleDestroy() {
    clearInterval(this.timer);
  }

  private assertManager(principal: Principal) {
    if (
      !principal.isBusinessManager ||
      principal.branchId ||
      principal.warehouseId ||
      principal.managedLocation ||
      principal.workLocation
    ) {
      throw forbidden('MANAGEMENT_DIGEST_FORBIDDEN', 'Báo cáo email dành cho quản lý toàn chuỗi.');
    }
  }

  async preference(principal: Principal) {
    this.assertManager(principal);
    const { businessId, userId } = principal;
    const [setting, user] = await Promise.all([
      this.core.prisma.managementDigest.findUnique({
        where: { businessId_userId: { businessId, userId } },
      }),
      this.core.prisma.user.findUniqueOrThrow({
        where: { businessId_id: { businessId, id: userId } },
        select: { email: true },
      }),
    ]);

    return {
      enabled: setting?.enabled ?? false,
      email: user.email,
      available: Boolean(this.delivery()),
    };
  }

  async save(principal: Principal, enabled: boolean) {
    const current = await this.preference(principal);

    if (enabled) {
      if (!current.email) {
        throw badRequest('MANAGEMENT_DIGEST_EMAIL_REQUIRED', 'Tài khoản chưa có địa chỉ email.');
      }

      if (!current.available) {
        throw serviceUnavailable(
          'MANAGEMENT_DIGEST_UNAVAILABLE',
          'Máy chủ chưa cấu hình gửi email.',
        );
      }

      if (!profitPermissions.every((permission) => principal.permissions.includes(permission))) {
        throw forbidden(
          'MANAGEMENT_DIGEST_FORBIDDEN',
          'Tài khoản chưa có quyền đọc báo cáo lãi gộp.',
        );
      }
    }

    const { businessId, userId } = principal;

    await this.core.prisma.managementDigest.upsert({
      where: { businessId_userId: { businessId, userId } },
      create: { businessId, userId, enabled },
      update: { enabled },
    });

    return { ...current, enabled };
  }

  private delivery() {
    const key = this.config.get<string>('LOGIN_OTP_RESEND_API_KEY')?.trim();
    const from = this.config.get<string>('LOGIN_OTP_FROM')?.trim();

    return key && from ? { key, from } : undefined;
  }

  private async sendDue(now = new Date()) {
    const day = managementDigestDay(now);
    const delivery = this.delivery();

    if (!day || !delivery || this.running) {
      return;
    }

    this.running = true;

    try {
      const due = {
        enabled: true,
        AND: [
          { OR: [{ deliveryDay: null }, { deliveryDay: { lt: day } }, { sentAt: null }] },
          { OR: [{ retryAt: null }, { retryAt: { lte: now } }] },
        ],
      };
      const settings = await this.core.prisma.managementDigest.findMany({
        where: due,
        orderBy: [{ retryAt: { sort: 'asc', nulls: 'first' } }, { userId: 'asc' }],
        take: 20,
      });

      for (const setting of settings) {
        try {
          const where = { businessId: setting.businessId, userId: setting.userId };
          const retryAt = new Date(Date.now() + retryDelay);
          const claim = await this.core.prisma.managementDigest.updateMany({
            where: { ...where, ...due },
            data: { retryAt },
          });

          if (claim.count) {
            await this.send(setting, day, retryAt, delivery, now);
          }
        } catch {
          this.logger.warn('Unable to deliver a management digest. Will retry.');
        }
      }
    } catch {
      this.logger.warn('Unable to check scheduled management digests.');
    } finally {
      this.running = false;
    }
  }

  private async send(
    setting: ManagementDigest,
    day: Date,
    retryAt: Date,
    delivery: { key: string; from: string },
    now: Date,
  ) {
    const { businessId, userId } = setting;
    const user = await this.core.prisma.user.findUniqueOrThrow({
      where: { businessId_id: { businessId, id: userId } },
      include: sessionUserInclude,
    });
    const scoped = safeUser(user);

    if (
      !user.email ||
      !user.roles.isSystem ||
      scoped.role.code !== 'MANAGER' ||
      scoped.branchId ||
      scoped.warehouseId ||
      !profitPermissions.every((permission) => scoped.permissions.includes(permission))
    ) {
      return;
    }

    assertActiveUser(user);
    const principal: Principal = {
      businessId,
      userId,
      sessionId: '',
      branchId: null,
      roleCode: 'MANAGER',
      isBusinessManager: true,
      permissions: scoped.permissions,
    };
    const date = day.toISOString().slice(0, 10);
    const text =
      setting.deliveryDay?.getTime() === day.getTime() &&
      setting.deliveryEmail === user.email &&
      setting.deliveryText
        ? setting.deliveryText
        : await this.body(principal, date, now);
    const activeClaim = {
      businessId,
      userId,
      enabled: true,
      retryAt,
      user: { email: user.email, status: 'ACTIVE' as const, roleId: user.roleId },
    };
    const saved = await this.core.prisma.managementDigest.updateMany({
      where: activeClaim,
      data: { deliveryDay: day, deliveryEmail: user.email, deliveryText: text, sentAt: null },
    });

    if (!saved.count) {
      return;
    }

    const recipient = createHash('sha256').update(user.email).digest('hex').slice(0, 24);
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${delivery.key}`,
        'Content-Type': 'application/json',
        'Idempotency-Key': `management-${userId}-${date}-${recipient}`,
      },
      body: JSON.stringify({
        from: delivery.from,
        to: [user.email],
        subject: `DH Kiot · Báo cáo cuối ngày ${date}`,
        text,
      }),
      signal: AbortSignal.timeout(8000),
    });

    if (!response.ok) {
      throw new Error(`Digest delivery returned HTTP ${response.status}`);
    }

    await this.core.prisma.managementDigest.updateMany({
      where: { businessId, userId, retryAt },
      data: {
        sentAt: new Date(),
        deliveryText: null,
        deliveryEmail: null,
        retryAt: null,
      },
    });
  }

  private async body(principal: Principal, date: string, now: Date) {
    const period = { from: date, to: date };
    const [current, previous, attention, branches] = await Promise.all([
      this.reports.getProfitReport(principal, period),
      this.reports.getProfitReport(principal, priorPeriod(period)),
      this.attention.read(principal, undefined, now),
      this.core.prisma.branch.findMany({
        where: { AND: [this.core.scope('Branch', principal), { status: 'ACTIVE' }] },
        select: { id: true, name: true },
        orderBy: { name: 'asc' },
      }),
    ]);
    const summarize = (report: typeof current) =>
      [
        `doanh thu thuần ${reportMoney(report.netRevenue)}`,
        `giá vốn sau thu hồi ${reportMoney(report.salesCost.minus(report.recoveredCost))}`,
        `lãi gộp ${reportMoney(report.grossProfit)}`,
        `${report.returnedOrders} đơn hoàn trả`,
      ].join(' · ');
    const rows = [];

    for (const branch of branches) {
      const report = await this.reports.getProfitReport(principal, {
        ...period,
        branchId: branch.id,
      });

      rows.push(`• ${branch.name} — ${summarize(report)}.`);
    }

    const url = this.config.getOrThrow<string>('FRONTEND_URL');
    const change = `So với cả ngày hôm qua: doanh thu thuần ${reportMoney(current.netRevenue.minus(previous.netRevenue))}, lãi gộp ${reportMoney(current.grossProfit.minus(previous.grossProfit))}.`;
    const summary = await this.explanation.explain(
      grounded(
        'Báo cáo bán hàng cuối ngày',
        `Toàn chuỗi: ${summarize(current)}.`,
        change,
        ...(attention?.grounding.facts ?? []),
      ),
    );

    return [
      `Báo cáo ngày ${date} (số liệu đến lúc lập báo cáo, giờ Việt Nam)`,
      `Toàn chuỗi: ${summarize(current)}.`,
      change,
      summary ? `Diễn giải AI: ${summary}` : undefined,
      ...rows,
      attention?.text,
      new URL('/reports', url).href,
      ...(attention?.sources.map(({ title, href }) => `${title}: ${new URL(href, url).href}`) ??
        []),
    ]
      .filter(Boolean)
      .join('\n');
  }
}
