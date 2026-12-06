import { Injectable } from '@nestjs/common';
import {
  orderRevenue,
  ReportCalculator,
  returnCredit,
} from '../../retail/report-calculator.service.js';
import { RetailCore } from '../../retail/retail-core.service.js';
import { RetailTransactions } from '../../retail/retail-transactions.service.js';
import type { Principal, Row, Transaction } from '../../retail/retail.types.js';
import { decimal, sum, text } from '../../retail/retail.validation.js';
import type {
  CashLedgerQueryDto,
  RevenueLedgerQueryDto,
  SalesReportQueryDto,
} from './reports.query.dto.js';

function paginate<RowType extends { id: string; date: Date }>(
  rows: RowType[],
  { page = 1, limit = 20 }: { page?: number; limit?: number },
) {
  rows.sort((a, b) => b.date.getTime() - a.date.getTime() || a.id.localeCompare(b.id));

  return {
    rows: rows.slice((page - 1) * limit, page * limit),
    total: rows.length,
    totalPages: Math.max(1, Math.ceil(rows.length / limit)),
  };
}

const locationFields = {
  branches: { select: { name: true } },
  warehouses: { select: { name: true, branchId: true } },
} as const;

@Injectable()
export class LedgerReportsService {
  constructor(
    private readonly transactions: RetailTransactions,
    private readonly core: RetailCore,
    private readonly calculator: ReportCalculator,
  ) {}

  revenue(principal: Principal, query: RevenueLedgerQueryDto) {
    return this.transactions.run(
      principal,
      { query },
      { write: false },
      async (context, transaction) => {
        const { page, limit, type, ...filters } = query;
        const details = await this.calculator.salesDetails(
          { ...context, query: filters },
          transaction,
        );
        const branches = await transaction.branch.findMany({
          where: this.core.scope('Branch', principal),
          select: { id: true, name: true },
        });
        const names = new Map(branches.map((branch) => [branch.id, branch.name]));
        const costs = new Map<string, ReturnType<typeof decimal>>();
        const returnedCosts = new Map<string, ReturnType<typeof decimal>>();

        for (const line of details.lines) {
          const id = text(line, 'orderId');

          costs.set(
            id,
            (costs.get(id) ?? decimal(0)).plus(decimal(line.costPrice).mul(decimal(line.quantity))),
          );
        }

        for (const line of details.returnLines) {
          const cost = line.quantity.mul(line.orderItems.costPrice);

          returnedCosts.set(
            line.returnId,
            (returnedCosts.get(line.returnId) ?? decimal(0)).plus(cost),
          );
        }

        const returnedOrders = await this.calculator.relatedOrders(
          details.received,
          principal,
          transaction,
        );
        const rows = [
          ...details.orders.map((order) => ({
            id: order.id,
            orderId: order.id,
            date: order.completedAt ?? order.orderDate,
            type: 'SALE',
            orderCode: order.code,
            branch: names.get(order.branchId) ?? null,
            channel: order.channel,
            merchandise: orderRevenue(order),
            shipping: order.shippingFee,
            salesCost: costs.get(order.id) ?? decimal(0),
          })),
          ...details.refunds.flatMap((refund) => {
            const order = details.refundedOrders.get(text(refund, 'orderId'));

            if (!order) {
              return [];
            }

            const total = decimal(order.totalAmount);

            return [
              {
                id: text(refund, 'id'),
                orderId: text(order, 'id'),
                date: new Date(String(refund.refundedAt)),
                type: 'RETURN',
                orderCode: text(order, 'code'),
                branch: names.get(text(order, 'branchId')) ?? null,
                channel: text(order, 'channel'),
                merchandise: returnCredit(refund, order).negated(),
                shipping: total.isZero()
                  ? decimal(0)
                  : decimal(order.shippingFee)
                      .mul(decimal(refund.amount))
                      .div(total)
                      .toDecimalPlaces(4)
                      .negated(),
                salesCost: null,
              },
            ];
          }),
          ...details.received.flatMap((returned) => {
            const id = text(returned, 'id');
            const order = returnedOrders.get(text(returned, 'orderId'));
            const cost = returnedCosts.get(id);

            if (!order || !cost || cost.isZero()) {
              return [];
            }

            return [
              {
                id,
                orderId: text(order, 'id'),
                date: new Date(String(returned.receivedAt)),
                type: 'RETURN',
                orderCode: text(order, 'code'),
                branch: names.get(text(order, 'branchId')) ?? null,
                channel: text(order, 'channel'),
                merchandise: decimal(0),
                shipping: decimal(0),
                salesCost: cost.negated(),
              },
            ];
          }),
        ]
          .filter((row) => !type || row.type === type)
          .map((row) => ({ ...row, total: row.merchandise.plus(row.shipping) }));

        return {
          ...paginate(rows, { page, limit }),
          totals: {
            net: sum(rows, 'total'),
            merchandise: sum(rows, 'merchandise'),
            shipping: sum(rows, 'shipping'),
            salesCost: sum(
              rows.filter((row) => row.salesCost !== null),
              'salesCost',
            ),
          },
        };
      },
    );
  }

  private async cashRows(
    principal: Principal,
    query: SalesReportQueryDto,
    transaction: Transaction,
  ) {
    const { branchId, warehouseId } = query;
    const dates = this.core.range({ from: query.from, to: query.to });
    const orderLocation = { branchId, warehouseId };
    const sale = {
      select: {
        id: true,
        code: true,
        fulfillmentType: true,
        branchId: true,
        warehouseId: true,
        ...locationFields,
      },
    } as const;
    const [payments, refunds, manual] = await Promise.all([
      transaction.payment.findMany({
        where: {
          AND: [
            this.core.scope('Payment', principal),
            {
              status: { in: ['COMPLETED', 'CANCELLED'] },
              paymentDate: dates,
              orders: orderLocation,
            },
          ],
        },
        include: { orders: sale },
      }),
      transaction.refund.findMany({
        where: {
          AND: [
            this.core.scope('Refund', principal),
            {
              status: 'COMPLETED',
              refundedAt: dates,
              payments: { orders: orderLocation },
            },
          ],
        },
        include: { payments: { select: { method: true, orders: sale } } },
      }),
      transaction.cashbookEntry.findMany({
        where: {
          AND: [
            this.core.scope('CashbookEntry', principal),
            { ...orderLocation, status: 'POSTED', occurredAt: dates },
          ],
        },
        include: locationFields,
      }),
    ]);

    return [
      ...payments.map((payment) => ({
        id: payment.id,
        orderId: payment.orderId,
        date: payment.paymentDate,
        type: 'INCOME',
        category: 'order_collection',
        source: 'sales',
        fund:
          payment.method === 'CASH' &&
          payment.orders.fulfillmentType === 'PICKUP' &&
          payment.orders.warehouses?.branchId === null
            ? 'other'
            : this.fund(payment.method, payment.branchId),
        note: null,
        reference: payment.orders.code,
        branch: payment.orders.branches.name,
        location: payment.orders.warehouses?.name ?? payment.orders.branches.name,
        method: payment.method,
        amount: payment.amount,
        categoryDetail: null,
      })),
      ...refunds.map((refund) => {
        const order = refund.payments.orders;

        return {
          id: refund.id,
          orderId: order.id,
          date: refund.refundedAt ?? refund.createdAt,
          type: 'EXPENSE',
          category: 'order_refund',
          source: 'sales',
          fund: this.fund(refund.method, order.branchId),
          note: null,
          reference: order.code,
          branch: order.branches.name,
          location: order.branches.name,
          method: refund.method,
          amount: refund.amount,
          categoryDetail:
            refund.method === 'CASH' &&
            refund.payments.method === 'CASH' &&
            order.fulfillmentType === 'PICKUP' &&
            order.warehouses?.branchId === null
              ? 'warehouse-refund'
              : null,
        };
      }),
      ...manual.map((entry) => ({
        id: entry.id,
        date: entry.occurredAt,
        type: entry.type,
        category: entry.category,
        source: entry.referenceType === 'SUPPLIER_PAYMENT' ? 'supplier' : 'manual',
        fund: this.fund(entry.method, entry.branchId),
        note: entry.note,
        reference: entry.code,
        branch: entry.branches?.name ?? null,
        location: entry.warehouses?.name ?? entry.branches?.name ?? null,
        method: entry.method,
        amount: entry.amount,
        categoryDetail: null,
      })),
    ];
  }

  private fund(method: string, branchId: string | null) {
    if (method === 'CASH') {
      return branchId ? 'cash' : 'owner';
    }

    return method === 'BANK_TRANSFER' ? 'bank' : 'other';
  }

  cash(principal: Principal, query: CashLedgerQueryDto) {
    return this.transactions.run(
      principal,
      { query },
      { write: false, feature: 'FINANCE' },
      async (_, transaction) => {
        const { type, source, fund, category } = query;
        const rows = (await this.cashRows(principal, query, transaction)).filter(
          (row) =>
            (!type || row.type === type) &&
            (!source || row.source === source) &&
            (!fund || row.fund === fund) &&
            (!category || row.category === category),
        );
        const income = sum(
          rows.filter((row) => row.type === 'INCOME'),
          'amount',
        );
        const expense = sum(
          rows.filter((row) => row.type === 'EXPENSE'),
          'amount',
        );

        return {
          ...paginate(rows, query),
          totals: { income, expense, net: income.minus(expense) },
        };
      },
    );
  }

  reconciliation(principal: Principal, query: SalesReportQueryDto) {
    return this.transactions.run(
      principal,
      { query },
      { write: false, feature: 'FINANCE' },
      async (_, transaction) => {
        const cash = await this.cashRows(principal, query, transaction);
        const pending = await transaction.payment.findMany({
          where: {
            AND: [
              this.core.scope('Payment', principal),
              {
                branchId: query.branchId,
                method: 'BANK_TRANSFER',
                status: 'PENDING',
                orders: { warehouseId: query.warehouseId },
              },
            ],
          },
          select: {
            id: true,
            orderId: true,
            amount: true,
            paymentDate: true,
            orders: { select: { code: true } },
          },
          orderBy: [{ paymentDate: 'desc' }, { id: 'asc' }],
        });
        const paidOrders = await transaction.order.findMany({
          where: {
            AND: [
              this.core.scope('Order', principal),
              {
                branchId: query.branchId,
                warehouseId: query.warehouseId,
                status: 'COMPLETED',
                payments: { some: { status: 'COMPLETED' } },
              },
            ],
          },
          select: {
            id: true,
            code: true,
            totalAmount: true,
            payments: {
              where: { status: 'COMPLETED' },
              select: {
                amount: true,
                refunds: { where: { status: 'COMPLETED' }, select: { amount: true } },
              },
            },
          },
        });
        const overpaid = paidOrders.flatMap((order) => {
          const amount = sum(order.payments, 'amount')
            .minus(
              sum(
                order.payments.flatMap((payment) => payment.refunds),
                'amount',
              ),
            )
            .minus(order.totalAmount);

          return amount.gt(0)
            ? [{ id: order.id, orderId: order.id, orderCode: order.code, amount }]
            : [];
        });
        const owner = cash.filter((row) => row.fund === 'owner');
        const warehouse = cash.filter(
          (row) => row.fund === 'other' && row.method === 'CASH' && row.type === 'INCOME',
        );
        const refunds = cash.filter((row) => row.categoryDetail === 'warehouse-refund');
        const summarize = (rows: Row[]) => ({ count: rows.length, amount: sum(rows, 'amount') });
        const income = sum(
          owner.filter((row) => row.type === 'INCOME'),
          'amount',
        );
        const expense = sum(
          owner.filter((row) => row.type === 'EXPENSE'),
          'amount',
        );

        return {
          asOf: new Date(),
          pendingBank: {
            ...summarize(pending),
            rows: pending.map(({ orders, ...payment }) => ({ ...payment, orderCode: orders.code })),
          },
          overpaid: { ...summarize(overpaid), rows: overpaid },
          owner: { income, expense, net: income.minus(expense) },
          warehouse: summarize(warehouse),
          refunds: summarize(refunds),
        };
      },
    );
  }
}
