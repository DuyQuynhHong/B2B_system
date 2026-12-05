import { Injectable } from '@nestjs/common';
import { Prisma } from '../../../../generated/prisma/client.js';
import { businessDate } from '../../../common/request-validation.js';
import { assignedLocation } from '../../identity/auth.types.js';
import { RetailCore } from '../../retail/retail-core.service.js';
import type { Principal } from '../../retail/retail.types.js';
import { QuotationsService } from '../../sales/quotations/quotations.service.js';
import { documentSources } from './management-assistant.documents.js';
import { grounded } from './management-grounding.js';

type Location = { id: string; name: string; kind: 'branches' | 'warehouses' };

export const attentionKinds = ['quotations', 'deliveries', 'stock'] as const;

export type AttentionKind = (typeof attentionKinds)[number];
type Pagination = { skip: number; take: number };
type Section = { title: string; href: string; summary: string; total: number; rows: string[] };

export type AttentionContext = {
  asOf: string;
  locationId?: string;
  locationKind?: Location['kind'];
  kind?: AttentionKind;
  page?: number;
};

export const leadBranchFields = {
  quotations: 'quotationLeadBranchId',
  deliveries: 'deliveryLeadBranchId',
  stock: 'stockLeadBranchId',
} as const;

export type AttentionComparison = {
  asOf: string;
  branchIds?: string[];
  selectionKind?: AttentionKind;
} & Partial<Record<(typeof leadBranchFields)[AttentionKind], string | null>>;

const day = 86_400_000;
const detailPageSize = 10;
const localTime = new Intl.DateTimeFormat('vi-VN', {
  timeZone: 'Asia/Ho_Chi_Minh',
  dateStyle: 'short',
  timeStyle: 'short',
});
const calendarLabel = (date: Date) => date.toISOString().slice(0, 10);
const number = (value: number) => value.toLocaleString('vi-VN');

const sectionNames = {
  quotations: 'Báo giá sắp hết hạn',
  deliveries: 'Vận đơn chậm',
  stock: 'Hàng dưới hoặc bằng ngưỡng tồn',
};
const sectionUnits = { quotations: 'báo giá', deliveries: 'vận đơn', stock: 'lượt SKU' };

function section(
  title: string,
  href: string,
  summary: string,
  total: number,
  rows: string[],
): Section {
  return { title, href, summary, total, rows };
}

@Injectable()
export class ManagementAttention {
  constructor(
    private readonly core: RetailCore,
    private readonly quotations: QuotationsService,
  ) {}

  async read(principal: Principal, location?: Location, now = new Date()) {
    const assignment = assignedLocation(principal);
    const warehouse = location?.kind === 'warehouses' || assignment?.kind === 'warehouses';
    const today = businessDate(now);
    const [quotations, deliveries, stock] = await Promise.all(
      attentionKinds.map((kind) => this.load(principal, kind, now, location, { skip: 0, take: 3 })),
    );
    const sections = [quotations, deliveries, stock].filter((entry) => entry !== undefined);

    if (!sections.length) {
      return undefined;
    }

    const notices = [
      quotations
        ? undefined
        : warehouse
          ? 'Báo giá áp dụng theo chi nhánh bán hàng.'
          : 'Tài khoản chưa có quyền đọc báo giá.',
      deliveries ? undefined : 'Tài khoản chưa có quyền đọc vận đơn.',
      stock ? undefined : 'Tài khoản chưa có quyền đọc nguồn tồn kho.',
    ].filter(Boolean);

    return {
      status: 'answered',
      text: [
        `Việc cần xử lý hôm nay (${calendarLabel(today)}) — ${this.scopeName(principal, location)}`,
        ...sections.map(({ summary, rows }) =>
          [summary, ...rows.map((row) => `• ${row}`)].join('\n'),
        ),
        ...notices,
      ].join('\n\n'),
      sources: sections.map(({ title, href }) => ({ title, href })),
      grounding: grounded(
        'Việc cần xử lý hôm nay trong phạm vi đang xem',
        quotations?.summary,
        deliveries?.summary,
        stock?.summary,
      ),
      attention: {
        asOf: now.toISOString(),
        ...(location ? { locationId: location.id, locationKind: location.kind } : {}),
      } satisfies AttentionContext,
    };
  }

  async compare(principal: Principal, first: Location, second: Location, now = new Date()) {
    const comparisons = await Promise.all(
      attentionKinds.map(async (kind) => {
        const [left, right] = await Promise.all([
          this.load(principal, kind, now, first, { skip: 0, take: 1 }),
          this.load(principal, kind, now, second, { skip: 0, take: 1 }),
        ]);

        if (!left || !right) {
          return { kind, unavailable: `${sectionNames[kind]}: chưa đủ dữ liệu để so sánh.` };
        }

        const gap = left.total - right.total;
        const unit = sectionUnits[kind];
        const difference = gap
          ? `Chi nhánh hỏi ${gap > 0 ? 'trước' : 'sau'} nhiều hơn ${number(Math.abs(gap))} ${unit}.`
          : 'Hai chi nhánh bằng nhau.';
        const fact = `${sectionNames[kind]}: ${number(left.total)} ${unit} ở chi nhánh hỏi trước và ${number(right.total)} ${unit} ở chi nhánh hỏi sau. ${difference}`;

        return { kind, gap, fact, source: { title: left.title, href: left.href } };
      }),
    );
    const available = comparisons.filter((comparison) => comparison.fact !== undefined);

    if (!available.length) {
      return undefined;
    }

    const attentionComparison: AttentionComparison = {
      asOf: now.toISOString(),
      branchIds: [first.id, second.id],
    };

    for (const { kind, gap } of available) {
      attentionComparison[leadBranchFields[kind]] = gap ? (gap > 0 ? first : second).id : null;
    }

    return {
      status: 'answered',
      text: [
        `So sánh việc cần xử lý hôm nay (${calendarLabel(businessDate(now))})`,
        `Chi nhánh hỏi trước: ${first.name}\nChi nhánh hỏi sau: ${second.name}`,
        ...comparisons.map(({ fact, unavailable }) => fact ?? unavailable),
      ].join('\n\n'),
      sources: available.map(({ source }) => source),
      attentionComparison,
      grounding: grounded(
        'So sánh việc cần xử lý giữa chi nhánh hỏi trước và chi nhánh hỏi sau',
        ...available.map(({ fact }) => fact),
      ),
    };
  }

  async page(
    principal: Principal,
    context: AttentionContext,
    kind: AttentionKind,
    page: number,
    location?: Location,
  ) {
    const skip = (page - 1) * detailPageSize;
    const result = await this.load(principal, kind, new Date(context.asOf), location, {
      skip,
      take: detailPageSize,
    });

    if (!result) {
      return undefined;
    }

    const { title, href, summary, total, rows } = result;
    const end = skip + rows.length;
    const heading = `${sectionNames[kind]} — ${this.scopeName(principal, location)}`;
    const message = rows.length
      ? [
          `${heading}: ${number(skip + 1)}–${number(end)} trên ${number(total)}.`,
          ...rows.map((row) => `• ${row}`),
          end < total ? 'Nhắn “xem tiếp” để xem phần kế tiếp.' : 'Đã đến cuối danh sách.',
        ].join('\n')
      : page === 1
        ? `${heading}\n${summary}`
        : `${heading}\nĐã xem hết danh sách.`;

    return {
      status: 'answered',
      text: message,
      sources: [{ title, href }],
      attention: { ...context, kind, page: rows.length ? page : Math.max(1, page - 1) },
    };
  }

  private scopeName(principal: Principal, location?: Location) {
    return (
      location?.name ??
      assignedLocation(principal)?.name ??
      (principal.branchId ? 'Chi nhánh được cấp' : 'Toàn chuỗi')
    );
  }

  private load(
    principal: Principal,
    kind: AttentionKind,
    now: Date,
    location: Location | undefined,
    pagination: Pagination,
  ) {
    const has = (permission: string) => principal.permissions.includes(permission);

    switch (kind) {
      case 'quotations':
        return has('orders.read') &&
          location?.kind !== 'warehouses' &&
          assignedLocation(principal)?.kind !== 'warehouses'
          ? this.expiring(principal, businessDate(now), location, pagination)
          : undefined;
      case 'deliveries':
        return has('deliveries.read')
          ? this.delayed(principal, now, location, pagination)
          : undefined;
      case 'stock':
        return has('inventory.read') && has('products.read') && has('warehouses.read')
          ? this.lowStock(principal, location, pagination)
          : undefined;
    }
  }

  private async expiring(
    principal: Principal,
    today: Date,
    location: Location | undefined,
    pagination: Pagination,
  ) {
    const lastDay = new Date(today.getTime() + 2 * day);
    const until = new Date(today.getTime() + 3 * day);
    const { total, rows } = await this.quotations.expiring(
      principal,
      today,
      until,
      location?.id,
      pagination,
    );

    return section(
      'Xử lý báo giá',
      '/sales/quotations',
      `Báo giá sắp hết hạn: ${number(total)} báo giá nháp hoặc đã gửi, hết hạn từ hôm nay đến hết ${calendarLabel(lastDay)}.`,
      total,
      rows.map((row) => `${row.code} — ${row.branch.name}, hạn ${calendarLabel(row.validUntil)}.`),
    );
  }

  private async delayed(
    principal: Principal,
    now: Date,
    location: Location | undefined,
    pagination: Pagination,
  ) {
    const orderScope: Prisma.OrderWhereInput = {
      AND: [
        this.core.scope('Order', principal),
        {
          branchId: location?.kind === 'branches' ? location.id : undefined,
          warehouseId: location?.kind === 'warehouses' ? location.id : undefined,
          status: { notIn: ['COMPLETED', 'CANCELLED'] },
        },
      ],
    };
    const where: Prisma.DeliveryWhereInput = {
      AND: [
        this.core.scope('Delivery', principal),
        {
          status: { in: ['PENDING', 'ASSIGNED', 'DELIVERING'] },
          OR: [
            { orders: { AND: [orderScope, { scheduledAt: { lt: now } }] } },
            {
              createdAt: { lte: new Date(now.getTime() - day) },
              orders: { AND: [orderScope, { scheduledAt: null }] },
            },
          ],
        },
      ],
    };
    const db = this.core.prisma;
    const [total, rows] = await db.$transaction(
      [
        db.delivery.count({ where }),
        db.delivery.findMany({
          where,
          select: {
            code: true,
            orders: { select: { scheduledAt: true, branches: { select: { name: true } } } },
          },
          orderBy: [
            { orders: { scheduledAt: { sort: 'asc', nulls: 'last' } } },
            { createdAt: 'asc' },
            { code: 'asc' },
          ],
          ...pagination,
        }),
      ],
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );

    return section(
      'Xử lý vận đơn',
      documentSources.deliveries.href,
      `Vận đơn chậm: ${number(total)} vận đơn đang mở, đã quá giờ hẹn hoặc đã mở ít nhất 24 giờ khi chưa có lịch hẹn.`,
      total,
      rows.map(
        ({ code, orders }) =>
          `${code} — ${orders.branches.name}, ${orders.scheduledAt ? `hẹn ${localTime.format(orders.scheduledAt)}` : 'mở ít nhất 24 giờ, chưa có lịch hẹn'}.`,
      ),
    );
  }

  private async lowStock(
    principal: Principal,
    location: Location | undefined,
    pagination: Pagination,
  ) {
    const db = this.core.prisma;
    const warehouses = await db.warehouse.findMany({
      where: {
        AND: [
          this.core.scope('Warehouse', principal),
          {
            status: 'ACTIVE',
            id: location?.kind === 'warehouses' ? location.id : undefined,
            branchId: location?.kind === 'branches' ? location.id : undefined,
          },
        ],
      },
      select: { id: true, name: true },
    });
    const title = 'Kiểm tra tồn kho';
    const href = '/inventory/stock';

    if (!warehouses.length) {
      return section(title, href, 'Tồn kho: chưa có kho đang hoạt động trong phạm vi hỏi.', 0, []);
    }

    const ids = Prisma.join(warehouses.map(({ id }) => Prisma.sql`${id}::uuid`));
    const rows = await db.$queryRaw<
      {
        code: string;
        warehouseId: string;
        available: Prisma.Decimal;
        threshold: Prisma.Decimal;
        total: number;
      }[]
    >`
      SELECT p.code, i.warehouse_id AS "warehouseId",
             i.quantity - i.reserved_quantity AS available, i.reorder_level AS threshold,
             count(*) OVER ()::int AS total
      FROM inventories i JOIN products p ON (p.business_id, p.id) = (i.business_id, i.product_id)
      WHERE i.business_id = ${principal.businessId}::uuid AND i.warehouse_id IN (${ids})
        AND p.status = 'ACTIVE' AND i.reorder_level > 0
        AND i.quantity - i.reserved_quantity <= i.reorder_level
      ORDER BY available ASC, p.code ASC, i.warehouse_id ASC
      LIMIT ${pagination.take} OFFSET ${pagination.skip}
    `;
    const byId = new Map(warehouses.map(({ id, name }) => [id, name]));

    return section(
      title,
      href,
      `Hàng dưới hoặc bằng ngưỡng tồn: ${number(rows[0]?.total ?? 0)} lượt SKU theo kho có ngưỡng cảnh báo lớn hơn 0.`,
      rows[0]?.total ?? 0,
      rows.map(
        (row) =>
          `${row.code} — ${byId.get(row.warehouseId)}, còn ${number(row.available.toNumber())}, ngưỡng ${number(row.threshold.toNumber())}.`,
      ),
    );
  }
}
