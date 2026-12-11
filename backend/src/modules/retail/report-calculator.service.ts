import { Injectable } from '@nestjs/common';
import { Prisma } from '../../../generated/prisma/client.js';
import { RetailCore } from './retail-core.service.js';
import type { Input, OperationInput, Principal, Row, Transaction } from './retail.types.js';
import { decimal, sum, text } from './retail.validation.js';
import { WALK_IN_CUSTOMER } from './walk-in-customer.js';

const businessDay = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' });
const businessHour = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Asia/Ho_Chi_Minh',
  hour: '2-digit',
  hourCycle: 'h23',
});

const salesOrderFields = {
  id: true,
  code: true,
  branchId: true,
  createdBy: true,
  customerId: true,
  channel: true,
  completedAt: true,
  orderDate: true,
  subtotal: true,
  discountAmount: true,
  promotionDiscountAmount: true,
  shippingFee: true,
  taxAmount: true,
  totalAmount: true,
} as const;

export function orderRevenue(order: Row) {
  return decimal(order.subtotal)
    .minus(decimal(order.discountAmount))
    .minus(decimal(order.promotionDiscountAmount));
}

export function returnCredit(refund: Row, order: Row) {
  return decimal(order.totalAmount).isZero()
    ? decimal(0)
    : decimal(refund.amount)
        .mul(orderRevenue(order))
        .div(decimal(order.totalAmount))
        .toDecimalPlaces(4);
}

@Injectable()
export class ReportCalculator {
  constructor(private readonly core: RetailCore) {}

  completedOrdersByDay(orders: Row[]) {
    const datedOrders = orders.map((order) => ({
      date: this.day(order.completedAt ?? order.orderDate),
      totalAmount: order.totalAmount,
    }));

    return this.valueGroups(datedOrders, 'date', 'totalAmount').sort((left, right) =>
      String(right.key).localeCompare(String(left.key)),
    );
  }

  async inventorySnapshot(context: OperationInput, transaction: Transaction) {
    const { principal, query } = context;

    if (query.to) {
      const transactions = await this.load(
        'InventoryTransaction',
        principal,
        { ...query, from: undefined },
        {},
        transaction,
      );
      const grouped = new Map<string, Row>();

      for (const row of transactions) {
        const key = `${String(row.warehouseId)}:${String(row.productId)}`;
        const entry = grouped.get(key) ?? {
          warehouseId: row.warehouseId,
          productId: row.productId,
          quantity: decimal(0),
          stockValue: decimal(0),
        };

        entry.quantity = decimal(entry.quantity).plus(decimal(row.quantity));
        entry.stockValue = decimal(entry.stockValue).plus(
          decimal(row.quantity).mul(decimal(row.unitCost)),
        );
        grouped.set(key, entry);
      }

      const items = [...grouped.values()];

      return { asOf: query.to, historical: true, stockValue: sum(items, 'stockValue'), items };
    }

    const rows = await this.load('Inventory', principal, this.withoutDates(query), {}, transaction);
    const items: (Row & {
      availableQuantity: ReturnType<typeof decimal>;
      stockValue: ReturnType<typeof decimal>;
    })[] = rows.map((row) => ({
      ...row,
      availableQuantity: decimal(row.quantity).minus(decimal(row.reservedQuantity)),
      stockValue: decimal(row.quantity).mul(decimal(row.averageCost)).toDecimalPlaces(4),
    }));

    return { asOf: new Date(), historical: false, stockValue: sum(items, 'stockValue'), items };
  }

  async inventoryAlerts(context: OperationInput, transaction: Transaction) {
    const { principal, query } = context;
    const scope = this.core.scope('Inventory', principal);
    const empty = { lowStock: [], outOfStock: [] };

    if (scope.warehouseId && query.warehouseId && scope.warehouseId !== query.warehouseId) {
      return empty;
    }

    const warehouseId = scope.warehouseId ?? query.warehouseId;
    const warehouses = await transaction.warehouse.findMany({
      where: {
        AND: [
          { businessId: principal.businessId },
          (scope.warehouses ?? {}) as Prisma.WarehouseWhereInput,
          {
            ...(warehouseId ? { id: String(warehouseId) } : {}),
            ...(query.branchId ? { branchId: String(query.branchId) } : {}),
          },
        ],
      },
      select: { id: true },
    });

    if (!warehouses.length) {
      return empty;
    }

    const warehouseIds = Prisma.join(warehouses.map(({ id }) => Prisma.sql`${id}::uuid`));
    const productFilter = query.productId
      ? Prisma.sql`AND product_id = ${String(query.productId)}::uuid`
      : Prisma.empty;
    const alerts = await transaction.$queryRaw<(Row & { availableQuantity: Prisma.Decimal })[]>`
      SELECT id, business_id AS "businessId", warehouse_id AS "warehouseId",
             product_id AS "productId", quantity, reserved_quantity AS "reservedQuantity",
             reorder_level AS "reorderLevel", average_cost AS "averageCost", version,
             created_at AS "createdAt", updated_at AS "updatedAt",
             quantity - reserved_quantity AS "availableQuantity",
             round(quantity * average_cost, 4) AS "stockValue"
      FROM inventories
      WHERE business_id = ${principal.businessId}::uuid AND warehouse_id IN (${warehouseIds})
        ${productFilter}
        AND (quantity - reserved_quantity <= 0 OR quantity - reserved_quantity <= reorder_level)
      ORDER BY created_at DESC, id
    `;

    return {
      lowStock: alerts.filter(({ availableQuantity }) => availableQuantity.gt(0)),
      outOfStock: alerts.filter(({ availableQuantity }) => availableQuantity.lte(0)),
    };
  }

  load(model: string, principal: Principal, query: Input, extra: Input, transaction: Transaction) {
    const filters = { ...query };

    delete filters.type;
    delete filters.sort;
    delete filters.direction;

    return this.core.list(model, principal, filters, extra, transaction, true) as Promise<Row[]>;
  }

  withoutDates(query: Input) {
    const result = { ...query };

    delete result.from;
    delete result.to;

    return result;
  }

  valueGroups(rows: Row[], field: string, amount: string) {
    const groups = new Map<
      string,
      {
        key: unknown;
        count: number;
        amount: ReturnType<typeof decimal>;
      }
    >();

    for (const row of rows) {
      const key = String(row[field] ?? 'RETAIL');
      const group = groups.get(key) ?? { key: row[field] ?? null, count: 0, amount: decimal(0) };

      group.count += 1;
      group.amount = group.amount.plus(decimal(row[amount]));
      groups.set(key, group);
    }

    return [...groups.values()];
  }

  countGroups(rows: Row[], field: string) {
    const groups = new Map<string, number>();

    for (const row of rows) {
      const key = String(row[field]);

      groups.set(key, (groups.get(key) ?? 0) + 1);
    }

    return [...groups].map(([key, count]) => ({ [field]: key, count }));
  }

  private day(value: unknown) {
    return businessDay.format(new Date(String(value)));
  }

  async salesDetails(context: OperationInput, transaction: Transaction) {
    const { principal, query } = context;
    const orders = await this.completedOrders(principal, query, transaction);
    const refunds = await this.load(
      'Refund',
      principal,
      query,
      {
        status: 'COMPLETED',
        returnId: { not: null },
        payments: { orders: { status: 'COMPLETED' } },
      },
      transaction,
    );
    const orderIds = orders.map((order) => text(order, 'id'));
    const lines = await this.core.rows(
      'OrderItem',
      principal,
      { orderId: { in: orderIds } },
      transaction,
    );
    const grossRevenue = orders.reduce(
      (total, order) => total.plus(orderRevenue(order)),
      decimal(0),
    );
    let creditedRevenue = decimal(0);
    const refundedOrders = await this.relatedOrders(refunds, principal, transaction);

    for (const refund of refunds) {
      const order = refundedOrders.get(text(refund, 'orderId'))!;

      creditedRevenue = creditedRevenue.plus(returnCredit(refund, order));
    }

    const salesCost = lines
      .reduce(
        (total, line) => total.plus(decimal(line.quantity).mul(decimal(line.costPrice))),
        decimal(0),
      )
      .toDecimalPlaces(4);
    const receivedFilter =
      query.from || query.to
        ? { receivedAt: this.core.range(query) }
        : { receivedAt: { not: null } };
    const { branchId, warehouseId, ...returnQuery } = this.withoutDates(query);
    const received = await this.load(
      'SaleReturn',
      principal,
      returnQuery,
      {
        ...receivedFilter,
        status: { notIn: ['DRAFT', 'CONFIRMED', 'CANCELLED'] },
        ...(branchId || warehouseId ? { orders: { branchId, warehouseId } } : {}),
      },
      transaction,
    );
    const returnLines = await transaction.returnItem.findMany({
      where: {
        businessId: principal.businessId,
        returnId: { in: received.map((row) => text(row, 'id')) },
        condition: 'RESALABLE',
      },
      include: { orderItems: { select: { costPrice: true } } },
    });
    const recoveredCost = returnLines
      .reduce((total, line) => total.plus(line.quantity.mul(line.orderItems.costPrice)), decimal(0))
      .toDecimalPlaces(4);
    const netRevenue = grossRevenue.minus(creditedRevenue);
    const profit = netRevenue.minus(salesCost).plus(recoveredCost);
    const customerIds = [
      ...new Set(
        orders.flatMap(({ customerId }) => (typeof customerId === 'string' ? [customerId] : [])),
      ),
    ];
    const purchasingCustomers = await transaction.customer.count({
      where: {
        businessId: principal.businessId,
        id: { in: customerIds },
        code: { not: WALK_IN_CUSTOMER.code },
      },
    });

    const summary = {
      completedOrders: orders.length,
      returnedOrders: new Set([...received, ...refunds].map((row) => text(row, 'orderId'))).size,
      purchasingCustomers,
      grossRevenue,
      creditedRevenue,
      netRevenue,
      salesCost,
      recoveredCost,
      grossProfit: profit,
      tax: sum(orders, 'taxAmount'),
      averageOrderValue: orders.length
        ? sum(orders, 'totalAmount').div(orders.length).toDecimalPlaces(4)
        : decimal(0),
    };

    return { summary, orders, refunds, refundedOrders, received, lines, returnLines };
  }

  async relatedOrders(records: Row[], principal: Principal, transaction: Transaction) {
    const ids = [...new Set(records.map((record) => text(record, 'orderId')))];

    if (!ids.length) {
      return new Map<string, Row>();
    }

    const rows = await transaction.order.findMany({
      where: { AND: [this.core.scope('Order', principal), { id: { in: ids } }] },
      select: salesOrderFields,
    });

    return new Map(rows.map((row) => [text(row, 'id'), row]));
  }

  async productPerformance(context: OperationInput, transaction: Transaction) {
    const { principal, query } = context;
    const products = await transaction.product.findMany({
      where: this.core.scope('Product', principal),
      select: { id: true, code: true, name: true },
      orderBy: { createdAt: 'desc' },
    });
    const components = await transaction.orderItemComponent.findMany({
      where: {
        businessId: principal.businessId,
        orderItems: {
          AND: [
            this.core.scope('OrderItem', principal),
            { orders: this.completedOrderScope(principal, query) },
          ],
        },
      },
      select: {
        productId: true,
        quantityPerItem: true,
        unitCost: true,
        orderItems: { select: { quantity: true } },
      },
    });
    const groups = new Map(
      products.map((product) => [
        product.id,
        {
          productId: product.id,
          code: product.code,
          name: product.name,
          quantity: decimal(0),
          salesCost: decimal(0),
        },
      ]),
    );

    for (const component of components) {
      const entry = groups.get(component.productId);

      if (entry) {
        const quantity = component.orderItems.quantity.mul(component.quantityPerItem);

        entry.quantity = entry.quantity.plus(quantity);
        entry.salesCost = entry.salesCost.plus(quantity.mul(component.unitCost));
      }
    }

    return [...groups.values()].sort(
      (a, b) => b.quantity.comparedTo(a.quantity) * (query.type === 'slow' ? -1 : 1),
    );
  }

  async productRevenue(context: OperationInput, transaction: Transaction) {
    const { principal } = context;
    const { orders, refunds, refundedOrders, received } = await this.salesDetails(
      context,
      transaction,
    );
    const ordersById = new Map(orders.map((order) => [text(order, 'id'), order]));
    const receivedIds = new Set(received.map((returned) => text(returned, 'id')));
    const creditByReturn = new Map<string, ReturnType<typeof decimal>>();

    for (const refund of refunds) {
      const returnId = text(refund, 'returnId');
      const credit = returnCredit(refund, refundedOrders.get(text(refund, 'orderId'))!);

      creditByReturn.set(returnId, (creditByReturn.get(returnId) ?? decimal(0)).plus(credit));
    }

    const include = {
      orderItemComponents: { include: { products: { select: { name: true, code: true } } } },
    } as const;
    const [soldLines, returnLines] = await Promise.all([
      transaction.orderItem.findMany({
        where: { businessId: principal.businessId, orderId: { in: [...ordersById.keys()] } },
        include,
      }),
      transaction.returnItem.findMany({
        where: {
          businessId: principal.businessId,
          returnId: { in: [...new Set([...receivedIds, ...creditByReturn.keys()])] },
        },
        include: { orderItems: { include } },
      }),
    ]);
    const lineValue = (line: (typeof soldLines)[number]) =>
      line.quantity.mul(line.unitPrice).minus(line.discountAmount);
    const baseByOrder = new Map<string, ReturnType<typeof decimal>>();
    const baseByReturn = new Map<string, ReturnType<typeof decimal>>();

    for (const line of soldLines) {
      baseByOrder.set(
        line.orderId,
        (baseByOrder.get(line.orderId) ?? decimal(0)).plus(lineValue(line)),
      );
    }

    for (const line of returnLines) {
      baseByReturn.set(
        line.returnId,
        (baseByReturn.get(line.returnId) ?? decimal(0)).plus(line.refundAmount),
      );
    }

    const groups = new Map<
      string,
      {
        code: string;
        name: string;
        quantity: ReturnType<typeof decimal>;
        revenue: ReturnType<typeof decimal>;
      }
    >();

    function add(
      key: string,
      code: string,
      name: string,
      quantity: ReturnType<typeof decimal>,
      revenue: ReturnType<typeof decimal>,
    ) {
      const group = groups.get(key) ?? { code, name, quantity: decimal(0), revenue: decimal(0) };

      group.quantity = group.quantity.plus(quantity);
      group.revenue = group.revenue.plus(revenue);
      groups.set(key, group);
    }

    function addLine(
      line: (typeof soldLines)[number],
      quantity: ReturnType<typeof decimal>,
      revenue: ReturnType<typeof decimal>,
    ) {
      add(
        line.comboId ? `combo:${line.comboId}` : `product:${line.productId ?? line.itemCode}`,
        line.itemCode,
        line.itemName,
        quantity,
        revenue,
      );

      if (line.comboId) {
        for (const component of line.orderItemComponents) {
          add(
            `component:${component.productId}`,
            component.products.code,
            `${component.products.name} (trong combo)`,
            quantity.mul(component.quantityPerItem),
            decimal(0),
          );
        }
      }
    }

    for (const line of soldLines) {
      const base = baseByOrder.get(line.orderId)!;
      const merchandise = orderRevenue(ordersById.get(line.orderId)!);

      addLine(
        line,
        line.quantity,
        base.isZero() ? decimal(0) : merchandise.mul(lineValue(line)).div(base),
      );
    }

    for (const line of returnLines) {
      const credit = creditByReturn.get(line.returnId) ?? decimal(0);
      const base = baseByReturn.get(line.returnId)!;
      const returnedQuantity = receivedIds.has(line.returnId)
        ? line.quantity.negated()
        : decimal(0);

      addLine(
        line.orderItems,
        returnedQuantity,
        base.isZero() ? decimal(0) : credit.mul(line.refundAmount).div(base).negated(),
      );
    }

    return [...groups.values()]
      .filter((item) => !item.quantity.isZero() || !item.revenue.isZero())
      .map((item) => ({ ...item, revenue: item.revenue.toDecimalPlaces(4) }))
      .sort(
        (left, right) =>
          right.revenue.comparedTo(left.revenue) || left.name.localeCompare(right.name, 'vi'),
      );
  }

  async branchPerformance(context: OperationInput, transaction: Transaction) {
    const { principal, query } = context;
    const filter = query.from || query.to ? { completedAt: this.core.range(query) } : {};
    const orders = await this.load(
      'Order',
      principal,
      this.withoutDates(query),
      { status: 'COMPLETED', ...filter },
      transaction,
    );
    const refunds = await this.load(
      'Refund',
      principal,
      query,
      {
        status: 'COMPLETED',
        returnId: { not: null },
        payments: { orders: { status: 'COMPLETED' } },
      },
      transaction,
    );
    const credits = new Map<string, ReturnType<typeof decimal>>();

    const refundedOrders = await this.relatedOrders(refunds, principal, transaction);

    for (const refund of refunds) {
      const order = refundedOrders.get(text(refund, 'orderId'))!;
      const netValue = decimal(order.subtotal)
        .minus(decimal(order.discountAmount))
        .minus(decimal(order.promotionDiscountAmount));
      const credit = decimal(order.totalAmount).isZero()
        ? decimal(0)
        : decimal(refund.amount).mul(netValue).div(decimal(order.totalAmount)).toDecimalPlaces(4);

      credits.set(
        text(order, 'branchId'),
        (credits.get(text(order, 'branchId')) ?? decimal(0)).plus(credit),
      );
    }

    const groups = this.valueGroups(
      orders.map((order) => ({
        ...order,
        revenue: decimal(order.subtotal)
          .minus(decimal(order.discountAmount))
          .minus(decimal(order.promotionDiscountAmount)),
      })),
      'branchId',
      'revenue',
    );
    const branches = await this.core.rows('Branch', principal, {}, transaction);

    return branches
      .filter((branch) => !query.branchId || branch.id === query.branchId)
      .map((branch) => {
        const group = groups.find((entry) => entry.key === branch.id);
        const refunded = credits.get(text(branch, 'id')) ?? decimal(0);

        return {
          branchId: branch.id,
          name: branch.name,
          orders: group?.count ?? 0,
          revenue: group?.amount ?? decimal(0),
          refunded,
          netRevenue: decimal(group?.amount ?? 0).minus(refunded),
        };
      });
  }

  async completedOrders(principal: Principal, query: Input, transaction: Transaction) {
    return transaction.order.findMany({
      where: this.completedOrderScope(principal, query),
      select: salesOrderFields,
    });
  }

  private completedOrderScope(principal: Principal, query: Input) {
    return {
      AND: [
        this.core.scope('Order', principal),
        {
          branchId: query.branchId as string | undefined,
          warehouseId: query.warehouseId as string | undefined,
          status: 'COMPLETED' as const,
          completedAt: query.from || query.to ? this.core.range(query) : undefined,
        },
      ],
    };
  }

  async revenueChart(
    context: OperationInput,
    transaction: Transaction,
    granularity: 'day' | 'hour' = 'day',
  ) {
    const { orders, refunds, refundedOrders } = await this.salesDetails(context, transaction);

    return this.revenueSeries(orders, refunds, refundedOrders, granularity);
  }

  revenueSeries(
    orders: Row[],
    refunds: Row[],
    refundedOrders: Map<string, Row>,
    granularity: 'day' | 'hour' = 'day',
  ) {
    const periods = new Map<string, Row>();
    const period = (value: unknown) => {
      const timestamp = new Date(String(value));
      const date = businessDay.format(timestamp);

      return granularity === 'hour' ? `${date}T${businessHour.format(timestamp)}:00` : date;
    };

    for (const order of orders) {
      const date = period(order.completedAt);
      const entry = periods.get(date) ?? {
        date,
        orders: 0,
        revenue: decimal(0),
        refunds: decimal(0),
      };

      entry.orders = Number(entry.orders) + 1;
      entry.revenue = decimal(entry.revenue).plus(orderRevenue(order));
      periods.set(date, entry);
    }

    for (const refund of refunds) {
      const date = period(refund.refundedAt);
      const entry = periods.get(date) ?? {
        date,
        orders: 0,
        revenue: decimal(0),
        refunds: decimal(0),
      };
      const order = refundedOrders.get(text(refund, 'orderId'))!;

      entry.refunds = decimal(entry.refunds).plus(returnCredit(refund, order));
      periods.set(date, entry);
    }

    return [...periods.values()]
      .sort((a, b) => String(a.date).localeCompare(String(b.date)))
      .map((row) => ({ ...row, netRevenue: decimal(row.revenue).minus(decimal(row.refunds)) }));
  }
}
