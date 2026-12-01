import { Injectable } from '@nestjs/common';
import { ReportCalculator } from '../../retail/report-calculator.service.js';
import { RetailCore } from '../../retail/retail-core.service.js';
import { RetailTransactions } from '../../retail/retail-transactions.service.js';
import type { Principal } from '../../retail/retail.types.js';
import * as Queries from './dashboard.query.dto.js';

@Injectable()
export class DashboardService {
  constructor(
    private readonly transactions: RetailTransactions,
    private readonly core: RetailCore,
    private readonly reportCalculator: ReportCalculator,
  ) {}

  getBranchPerformance(principal: Principal, query: Queries.SalesReportQueryDto) {
    return this.transactions.run(
      principal,
      { query },
      { write: false },
      async (context, transaction) => {
        return this.reportCalculator.branchPerformance(context, transaction);
      },
    );
  }

  getInventoryAlerts(principal: Principal, query: Queries.InventoryAlertsQueryDto) {
    return this.transactions.run(
      principal,
      { query },
      { write: false },
      async (context, transaction) => {
        return this.reportCalculator.inventorySnapshot(context, transaction, 'alerts');
      },
    );
  }

  listRecentOrders(principal: Principal, query: Queries.OrderQueryDto) {
    return this.transactions.run(
      principal,
      { query },
      { write: false },
      async (context, transaction) => {
        const { principal, query } = context;

        return this.core.list(
          'Order',
          principal,
          { ...query, limit: query.limit ?? 10 },
          {},
          transaction,
        );
      },
    );
  }

  getOrderStatusChart(principal: Principal, query: Queries.SalesReportQueryDto) {
    return this.transactions.run(
      principal,
      { query },
      { write: false },
      async (context, transaction) => {
        const { principal, query } = context;
        const rows = await this.reportCalculator.load('Order', principal, query, {}, transaction);

        return this.reportCalculator.countGroups(rows, 'status');
      },
    );
  }

  getDashboardOverview(principal: Principal, query: Queries.SalesReportQueryDto) {
    return this.transactions.run(
      principal,
      { query },
      { write: false },
      async (context, transaction) => {
        return (await this.reportCalculator.salesDetails(context, transaction)).summary;
      },
    );
  }

  getProductPerformance(principal: Principal, query: Queries.ProductPerformanceQueryDto) {
    return this.transactions.run(
      principal,
      { query },
      { write: false },
      async (context, transaction) => {
        return this.reportCalculator.productPerformance(context, transaction);
      },
    );
  }

  getRevenueChart(principal: Principal, { granularity, ...query }: Queries.RevenueChartQueryDto) {
    return this.transactions.run(
      principal,
      { query },
      { write: false },
      async (context, transaction) => {
        return this.reportCalculator.revenueChart(context, transaction, granularity);
      },
    );
  }
}
