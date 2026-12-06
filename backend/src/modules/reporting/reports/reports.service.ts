import { Injectable } from '@nestjs/common';
import { ReportCalculator } from '../../retail/report-calculator.service.js';
import { RetailCore } from '../../retail/retail-core.service.js';
import { RetailTransactions } from '../../retail/retail-transactions.service.js';
import type { Principal } from '../../retail/retail.types.js';
import { sum } from '../../retail/retail.validation.js';
import { WALK_IN_CUSTOMER } from '../../retail/walk-in-customer.js';
import * as Queries from './reports.query.dto.js';

@Injectable()
export class ReportsService {
  constructor(
    private readonly transactions: RetailTransactions,
    private readonly core: RetailCore,
    private readonly reportCalculator: ReportCalculator,
  ) {}

  getProductRevenueReport(principal: Principal, query: Queries.SalesReportQueryDto) {
    return this.transactions.run(principal, { query }, { write: false }, (context, transaction) =>
      this.reportCalculator.productRevenue(context, transaction),
    );
  }

  getOrderStatusReport(principal: Principal, query: Queries.SalesReportQueryDto) {
    return this.transactions.run(
      principal,
      { query },
      { write: false },
      async (context, transaction) => {
        const groups = await transaction.order.groupBy({
          by: ['status'],
          where: {
            AND: [
              this.core.scope('Order', principal),
              {
                branchId: query.branchId,
                warehouseId: query.warehouseId,
                createdAt: this.core.range(context.query),
              },
            ],
          },
          _count: { _all: true },
          _sum: { totalAmount: true },
          orderBy: { status: 'asc' },
        });

        return groups.map((group) => ({
          status: group.status,
          count: group._count._all,
          amount: group._sum.totalAmount?.toString() ?? '0',
        }));
      },
    );
  }

  getInventoryMovementsReport(
    principal: Principal,
    query: Queries.InventoryMovementsReportQueryDto,
  ) {
    return this.transactions.run(
      principal,
      { query },
      { write: false },
      async (context, transaction) => {
        const { principal, query } = context;

        return this.core.list('InventoryTransaction', principal, query, {}, transaction);
      },
    );
  }

  getInventoryReport(principal: Principal, query: Queries.InventoryValuationQueryDto) {
    return this.transactions.run(
      principal,
      { query },
      { write: false },
      async (context, transaction) => {
        const snapshot = await this.reportCalculator.inventorySnapshot(
          context,
          transaction,
          'valuation',
        );

        const items = snapshot.items;

        if (snapshot.historical || !items?.length) {
          return snapshot;
        }

        const [products, warehouses] = await Promise.all([
          transaction.product.findMany({
            where: {
              businessId: principal.businessId,
              id: { in: items.map((item) => String(item.productId)) },
            },
            select: { id: true, name: true, code: true },
          }),
          transaction.warehouse.findMany({
            where: {
              businessId: principal.businessId,
              id: { in: items.map((item) => String(item.warehouseId)) },
            },
            select: { id: true, name: true },
          }),
        ]);
        const productById = new Map(products.map((item) => [item.id, item]));
        const warehouseNames = new Map(warehouses.map((item) => [item.id, item.name]));

        return {
          ...snapshot,
          items: items.map((item) => ({
            ...item,
            productName: productById.get(String(item.productId))?.name,
            productCode: productById.get(String(item.productId))?.code,
            warehouseName: warehouseNames.get(String(item.warehouseId)),
          })),
        };
      },
    );
  }

  getPurchasesReport(principal: Principal, query: Queries.PurchasesReportQueryDto) {
    return this.transactions.run(
      principal,
      { query },
      { write: false },
      async (context, transaction) => {
        const { principal, query } = context;
        const filter = query.from || query.to ? { completedAt: this.core.range(query) } : {};
        const rows = await this.reportCalculator.load(
          'Purchase',
          principal,
          this.reportCalculator.withoutDates(query),
          { status: 'COMPLETED', ...filter },
          transaction,
        );

        return {
          count: rows.length,
          subtotal: sum(rows, 'subtotal'),
          discount: sum(rows, 'discountAmount'),
          tax: sum(rows, 'taxAmount'),
          total: sum(rows, 'totalAmount'),
          receivedTotal: sum(rows, 'receivedAmount'),
          suppliers: this.reportCalculator.valueGroups(rows, 'supplierId', 'totalAmount'),
        };
      },
    );
  }

  getCustomersReport(principal: Principal, query: Queries.SalesReportQueryDto) {
    return this.transactions.run(
      principal,
      { query },
      { write: false },
      async (context, transaction) => {
        const { principal, query } = context;
        const orders = await this.reportCalculator.completedOrders(principal, query, transaction);

        const customers = await transaction.customer.findMany({
          where: {
            businessId: principal.businessId,
            id: {
              in: [
                ...new Set(
                  orders.flatMap(({ customerId }) =>
                    typeof customerId === 'string' ? [customerId] : [],
                  ),
                ),
              ],
            },
          },
          select: { id: true, name: true, code: true },
        });
        const names = new Map(customers.map(({ id, name }) => [id, name]));
        const walkInId = customers.find(({ code }) => code === WALK_IN_CUSTOMER.code)?.id;
        const groups = this.reportCalculator.valueGroups(
          walkInId
            ? orders.map((order) =>
                order.customerId === walkInId ? { ...order, customerId: null } : order,
              )
            : orders,
          'customerId',
          'totalAmount',
        );

        return groups.map((group) => ({
          ...group,
          name: group.key ? (names.get(String(group.key)) ?? null) : WALK_IN_CUSTOMER.name,
        }));
      },
    );
  }

  getEmployeesReport(principal: Principal, query: Queries.SalesReportQueryDto) {
    return this.transactions.run(
      principal,
      { query },
      { write: false },
      async (context, transaction) => {
        const { principal, query } = context;
        const orders = await this.reportCalculator.completedOrders(principal, query, transaction);

        const groups = this.reportCalculator.valueGroups(orders, 'createdBy', 'totalAmount');
        const employees = await transaction.user.findMany({
          where: {
            businessId: principal.businessId,
            id: { in: groups.flatMap(({ key }) => (typeof key === 'string' ? [key] : [])) },
          },
          select: { id: true, fullName: true },
        });
        const names = new Map(employees.map(({ id, fullName }) => [id, fullName]));

        return groups.map((group) => ({ ...group, name: names.get(String(group.key)) ?? null }));
      },
    );
  }

  getProductsReport(principal: Principal, query: Queries.ProductPerformanceQueryDto) {
    return this.transactions.run(
      principal,
      { query },
      { write: false },
      async (context, transaction) => {
        return this.reportCalculator.productPerformance(context, transaction);
      },
    );
  }

  getCashflowReport(principal: Principal, query: Queries.SalesReportQueryDto) {
    return this.transactions.run(
      principal,
      { query },
      { write: false },
      async (context, transaction) => {
        const { principal, query } = context;
        const payments = await this.reportCalculator.load(
          'Payment',
          principal,
          query,
          {
            status: { in: ['COMPLETED', 'CANCELLED'] },
            ...(query.warehouseId ? { orders: { warehouseId: query.warehouseId } } : {}),
          },
          transaction,
        );
        const refunds = await this.reportCalculator.load(
          'Refund',
          principal,
          query,
          { status: 'COMPLETED' },
          transaction,
        );
        const cashbook = await this.reportCalculator.load(
          'CashbookEntry',
          principal,
          query,
          { status: 'POSTED' },
          transaction,
        );
        const inflow = sum(payments, 'amount').plus(
          sum(
            cashbook.filter((row) => row.type === 'INCOME'),
            'amount',
          ),
        );
        const outflow = sum(refunds, 'amount').plus(
          sum(
            cashbook.filter((row) => row.type === 'EXPENSE'),
            'amount',
          ),
        );

        return {
          inflow,
          outflow,
          net: inflow.minus(outflow),
          payments: this.reportCalculator.valueGroups(payments, 'method', 'amount'),
          refunds: this.reportCalculator.valueGroups(refunds, 'method', 'amount'),
        };
      },
    );
  }

  getBranchesReport(principal: Principal, query: Queries.SalesReportQueryDto) {
    return this.transactions.run(
      principal,
      { query },
      { write: false },
      async (context, transaction) => {
        return this.reportCalculator.branchPerformance(context, transaction);
      },
    );
  }

  getProfitReport(principal: Principal, query: Queries.SalesReportQueryDto) {
    return this.transactions.run(
      principal,
      { query },
      { write: false },
      async (context, transaction) => {
        return (await this.reportCalculator.salesDetails(context, transaction)).summary;
      },
    );
  }

  getSalesReport(principal: Principal, query: Queries.SalesReportQueryDto) {
    return this.transactions.run(
      principal,
      { query },
      { write: false },
      async (context, transaction) => {
        const { summary, orders, refunds, refundedOrders } =
          await this.reportCalculator.salesDetails(context, transaction);

        return {
          ...summary,
          orders,
          refunds,
          daily: this.reportCalculator.completedOrdersByDay(orders),
          dailyRevenue: this.reportCalculator.revenueSeries(orders, refunds, refundedOrders),
        };
      },
    );
  }
}
