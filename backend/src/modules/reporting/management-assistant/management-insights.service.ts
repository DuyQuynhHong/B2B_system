import { Injectable } from '@nestjs/common';
import { Prisma } from '../../../../generated/prisma/client.js';
import { businessDate } from '../../../common/request-validation.js';
import { RetailCore } from '../../retail/retail-core.service.js';
import type { Principal } from '../../retail/retail.types.js';
import { sum } from '../../retail/retail.validation.js';
import { ReportsService } from '../reports/reports.service.js';
import { grounded } from './management-grounding.js';

export const profitPermissions = ['reports.profit', 'data.profit.read', 'branches.read'];
const day = 86_400_000;
const display = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 3 });

type Period = { from: string; to: string };
type Location = { id: string; name: string; kind: 'branches' | 'warehouses' };
type Forecast = {
  code: string;
  product: string;
  warehouse: string;
  available: Prisma.Decimal;
  demand: Prisma.Decimal;
  shortage: Prisma.Decimal;
  donor: string | null;
  donorId: string | null;
  surplus: Prisma.Decimal | null;
};

const label = (date: Date) => date.toISOString().slice(0, 10);
const quantity = (value: Prisma.Decimal | number) => display.format(Number(value));

export const reportMoney = (value: Prisma.Decimal) => `${quantity(value)} ₫`;

export function priorPeriod({ from, to }: Period): Period {
  const first = Date.parse(from);
  const days = Math.round((Date.parse(to) - first) / day) + 1;

  return { from: label(new Date(first - days * day)), to: label(new Date(first - day)) };
}

function result(title: string, lines: string[], href: string, facts: string[] = []) {
  return {
    status: 'answered',
    text: [title, ...lines].join('\n'),
    sources: [{ title: 'Mở dữ liệu nguồn', href }],
    ...(facts.length ? { grounding: grounded('So sánh số liệu hai kỳ liền kề', ...facts) } : {}),
  };
}

@Injectable()
export class ManagementInsights {
  constructor(
    private readonly core: RetailCore,
    private readonly reports: ReportsService,
  ) {}

  async explainProfit(principal: Principal, period: Period, branch?: Location) {
    const prior = priorPeriod(period);
    const scope = branch ? { branchId: branch.id } : {};
    const [current, previous] = await Promise.all([
      this.reports.getSalesReport(principal, { ...period, ...scope }),
      this.reports.getSalesReport(principal, { ...prior, ...scope }),
    ]);

    if (
      !current.completedOrders &&
      !previous.completedOrders &&
      !current.returnedOrders &&
      !previous.returnedOrders
    ) {
      return undefined;
    }

    const values = [current, previous].map((report) => {
      const discount = sum(report.orders, 'discountAmount').plus(
        sum(report.orders, 'promotionDiscountAmount'),
      );

      return {
        salesBeforeDiscount: report.grossRevenue.plus(discount),
        discount,
        returns: report.creditedRevenue,
        netCost: report.salesCost.minus(report.recoveredCost),
      };
    });
    const [now, before] = values;
    const changes = [
      {
        title: 'Doanh thu trước giảm giá',
        difference: now!.salesBeforeDiscount.minus(before!.salesBeforeDiscount),
      },
      { title: 'Giảm giá và khuyến mãi', difference: before!.discount.minus(now!.discount) },
      { title: 'Doanh thu ghi giảm do trả hàng', difference: before!.returns.minus(now!.returns) },
      { title: 'Giá vốn sau thu hồi hàng', difference: before!.netCost.minus(now!.netCost) },
    ].sort((left, right) => right.difference.abs().comparedTo(left.difference.abs()));
    const metrics = [
      `Lãi gộp: ${reportMoney(previous.grossProfit)} → ${reportMoney(current.grossProfit)}.`,
      `Doanh thu thuần: ${reportMoney(previous.netRevenue)} → ${reportMoney(current.netRevenue)}.`,
      `Đơn hoàn thành: ${quantity(previous.completedOrders)} → ${quantity(current.completedOrders)}.`,
      ...changes.map(
        ({ title, difference }) =>
          `${title}: ${difference.isPositive() ? '+' : ''}${reportMoney(difference)} vào chênh lệch lãi gộp.`,
      ),
    ];

    return result(
      `Biến động doanh thu và lãi gộp${branch ? ` — ${branch.name}` : ''}`,
      [
        `Kỳ trước ${prior.from} đến ${prior.to}. Kỳ hỏi ${period.from} đến ${period.to}.`,
        ...metrics,
      ],
      '/reports',
      metrics,
    );
  }

  async restock(principal: Principal, days: number, location?: Location, now = new Date()) {
    const warehouses = await this.core.prisma.warehouse.findMany({
      where: { AND: [this.core.scope('Warehouse', principal), { status: 'ACTIVE' }] },
      select: { id: true, branchId: true },
    });
    const destinations = location
      ? warehouses.filter((warehouse) =>
          location.kind === 'branches'
            ? warehouse.branchId === location.id
            : warehouse.id === location.id,
        )
      : warehouses;

    if (!destinations.length) {
      return undefined;
    }

    const eligible = Prisma.join(warehouses.map(({ id }) => Prisma.sql`${id}::uuid`));
    const targets = Prisma.join(destinations.map(({ id }) => Prisma.sql`${id}::uuid`));
    const from = new Date(now.getTime() - 28 * day);
    const rows = await this.core.prisma.$queryRaw<Forecast[]>(Prisma.sql`
      WITH sales AS (
        SELECT warehouse_id, product_id, SUM(ABS(quantity)) AS sold
        FROM inventory_transactions
        WHERE business_id = ${principal.businessId}::uuid AND warehouse_id IN (${eligible})
          AND type = 'SALE_OUT' AND created_at >= ${from} AND created_at < ${now}
        GROUP BY warehouse_id, product_id
      ), stock AS (
        SELECT i.warehouse_id, i.product_id, w.name AS warehouse, p.code, p.name AS product,
          i.quantity - i.reserved_quantity AS available,
          COALESCE(s.sold, 0) AS sold,
          CEIL(COALESCE(s.sold, 0) * ${days}::numeric / 28) AS demand,
          i.reorder_level
        FROM inventories i
        JOIN warehouses w ON (w.business_id, w.id) = (i.business_id, i.warehouse_id)
        JOIN products p ON (p.business_id, p.id) = (i.business_id, i.product_id)
        LEFT JOIN sales s ON (s.warehouse_id, s.product_id) = (i.warehouse_id, i.product_id)
        WHERE i.business_id = ${principal.businessId}::uuid AND i.warehouse_id IN (${eligible})
          AND p.status = 'ACTIVE'
      ), risks AS (
        SELECT *, demand - available AS shortage FROM stock
        WHERE warehouse_id IN (${targets}) AND sold > 0 AND available < demand
        ORDER BY available / sold, shortage DESC, warehouse_id, product_id LIMIT 8
      )
      SELECT r.code, r.product, r.warehouse, r.available, r.demand, r.shortage,
        d.warehouse AS donor, d.warehouse_id AS "donorId", d.surplus
      FROM risks r
      LEFT JOIN LATERAL (
        SELECT s.warehouse, s.warehouse_id, FLOOR(s.available - GREATEST(s.demand, s.reorder_level)) AS surplus
        FROM stock s WHERE s.product_id = r.product_id AND s.warehouse_id <> r.warehouse_id
          AND s.available - GREATEST(s.demand, s.reorder_level) >= 1
        ORDER BY surplus DESC, s.warehouse_id LIMIT 1
      ) d ON true
      ORDER BY r.available / r.sold, r.shortage DESC, r.warehouse_id, r.product_id
    `);

    if (!rows.length) {
      const hasSales = await this.core.prisma.inventoryTransaction.findFirst({
        where: {
          businessId: principal.businessId,
          warehouseId: { in: destinations.map(({ id }) => id) },
          type: 'SALE_OUT',
          createdAt: { gte: from, lt: now },
        },
        select: { id: true },
      });

      return hasSales
        ? result(
            'Chưa thấy SKU có tồn khả dụng thấp hơn nhu cầu dự kiến.',
            [`Dự báo ${days} ngày dựa trên lượng xuất bán trong 28 ngày gần nhất.`],
            '/inventory/stock',
          )
        : undefined;
    }

    const canTransfer = principal.permissions.includes('stock-transfers.write');
    const remaining = new Map<string, number>();
    const forecast = result(
      `Hàng có nguy cơ thiếu trong ${days} ngày${location ? ` — ${location.name}` : ''}`,
      [
        'Ước tính theo lượng xuất bán 28 ngày gần nhất. Tồn khả dụng đã trừ lượng giữ chỗ.',
        ...rows.map((row) => {
          const donor = row.donorId && `${row.donorId}:${row.code}`;
          const surplus = donor && row.surplus ? (remaining.get(donor) ?? Number(row.surplus)) : 0;
          const transfer = canTransfer ? Math.min(surplus, Math.ceil(Number(row.shortage))) : 0;

          if (donor) {
            remaining.set(donor, surplus - transfer);
          }

          const purchase = Math.max(0, Math.ceil(Number(row.shortage)) - transfer);

          return `• ${row.code} ${row.product} — ${row.warehouse}. Tồn ${quantity(row.available)}, nhu cầu ${quantity(row.demand)}. ${[
            transfer ? `Gợi ý chuyển ${quantity(transfer)} từ ${row.donor}` : '',
            purchase ? `Gợi ý nhập ${quantity(purchase)}` : '',
          ]
            .filter(Boolean)
            .join('; ')}.`;
        }),
        'Kiểm tra số lượng và chọn kho trên màn hình nghiệp vụ trước khi lập phiếu.',
      ],
      '/inventory/stock',
    );

    if (canTransfer) {
      forecast.sources.push({ title: 'Mở chuyển kho', href: '/exchange/exports' });
    }

    if (principal.permissions.includes('purchases.write')) {
      forecast.sources.push({ title: 'Mở nhập hàng', href: '/exchange/imports/new' });
    }

    return forecast;
  }

  async staffing(principal: Principal, period: Period, minimum: number, branchId?: string) {
    const branches = await this.core.prisma.branch.findMany({
      where: { AND: [this.core.scope('Branch', principal), { status: 'ACTIVE', id: branchId }] },
      select: { id: true, name: true },
      orderBy: { name: 'asc' },
    });

    if (!branches.length) {
      return undefined;
    }

    const ids = branches.map(({ id }) => id);
    const [templates, scheduled] = await Promise.all([
      this.core.prisma.shiftTemplate.findMany({
        where: { businessId: principal.businessId, branchId: { in: ids } },
        orderBy: [{ startTime: 'asc' }, { name: 'asc' }],
      }),
      this.core.prisma.employeeSchedule.findMany({
        where: {
          AND: [
            this.core.scope('EmployeeSchedule', principal),
            {
              branchId: { in: ids },
              workDate: { gte: new Date(period.from), lte: new Date(period.to) },
              status: { in: ['SCHEDULED', 'COMPLETED'] },
              users: { status: 'ACTIVE' },
            },
          ],
        },
        select: { branchId: true, workDate: true, startsAt: true, endsAt: true, userId: true },
      }),
    ]);
    const today = label(businessDate());
    const days = Array.from(
      { length: (Date.parse(period.to) - Date.parse(period.from)) / day + 1 },
      (_, index) => label(new Date(Date.parse(period.from) + index * day)),
    );
    const missing: string[] = [];
    const uncovered: string[] = [];
    const byBranchAndDate = new Map<string, typeof scheduled>();

    for (const slot of scheduled) {
      const key = `${slot.branchId}:${label(slot.workDate)}`;
      const entries = byBranchAndDate.get(key) ?? [];

      entries.push(slot);
      byBranchAndDate.set(key, entries);
    }

    for (const branch of branches) {
      const shifts = templates.filter(({ branchId: id }) => id === branch.id);

      if (!shifts.length) {
        uncovered.push(branch.name);
        continue;
      }

      for (const date of days) {
        const slots = byBranchAndDate.get(`${branch.id}:${date}`) ?? [];

        for (const shift of shifts) {
          const start = new Date(`${date}T${shift.startTime}:00+07:00`);
          const end = new Date(`${date}T${shift.endTime}:00+07:00`);
          const staff = new Set(
            slots
              .filter((slot) => slot.startsAt <= start && slot.endsAt >= end)
              .map(({ userId }) => userId),
          );

          if (staff.size < minimum) {
            missing.push(
              `• ${date} ${branch.name} — ${shift.name} (${shift.startTime}–${shift.endTime}): ${staff.size}/${minimum}, thiếu ${minimum - staff.size}.`,
            );
          }
        }
      }
    }

    if (uncovered.length === branches.length) {
      return undefined;
    }

    return result(
      'Đủ người theo ca đã cấu hình',
      [
        `${period.from} đến ${period.to}. Mức tối thiểu ${minimum} người trọn ca. Các mẫu ca chi nhánh được đối chiếu cho từng ngày trong kỳ.`,
        ...(period.from < today
          ? ['Kỳ này có ngày đã qua. Kết quả dựa trên lịch phân ca, không dùng dữ liệu chấm công.']
          : []),
        ...(missing.length
          ? [`${quantity(missing.length)} ca dưới mức tối thiểu.`, ...missing.slice(0, 12)]
          : ['Các ca đã đối chiếu đều đủ người.']),
        ...(uncovered.length
          ? [`Chưa có mẫu ca cấp chi nhánh để đối chiếu: ${uncovered.join(', ')}.`]
          : []),
      ],
      '/staffs/workforce',
    );
  }
}
