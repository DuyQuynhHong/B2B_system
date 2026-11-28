import { Controller, Get, HttpCode, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiData, ApiErrors } from '../../../common/api-response.decorators.js';
import { CurrentPrincipal, RequirePermissions } from '../../../common/auth.decorators.js';
import type { AuthPrincipal } from '../../identity/auth.types.js';
import { LedgerReportsService } from './ledger-reports.service.js';
import * as Queries from './reports.query.dto.js';
import * as Response from './reports.response.js';
import { ReportsService } from './reports.service.js';

@ApiTags('Reports')
@ApiBearerAuth()
@ApiErrors()
@Controller()
export class ReportsController {
  constructor(
    private readonly service: ReportsService,
    private readonly ledgers: LedgerReportsService,
  ) {}

  @Get('reports/revenue-ledger')
  @RequirePermissions('reports.sales')
  getRevenueLedger(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Query() query: Queries.RevenueLedgerQueryDto,
  ) {
    return this.ledgers.revenue(principal, query);
  }

  @Get('reports/cash-ledger')
  @RequirePermissions('cashbook.read')
  getCashLedger(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Query() query: Queries.CashLedgerQueryDto,
  ) {
    return this.ledgers.cash(principal, query);
  }

  @Get('reports/money-reconciliation')
  @RequirePermissions('cash-settlements.read')
  getMoneyReconciliation(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Query() query: Queries.SalesReportQueryDto,
  ) {
    return this.ledgers.reconciliation(principal, query);
  }

  @Get('reports/product-revenue')
  @RequirePermissions('reports.products')
  @ApiData(Response.ProductRevenueReportRow, { array: true })
  getProductRevenueReport(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Query() query: Queries.SalesReportQueryDto,
  ) {
    return this.service.getProductRevenueReport(principal, query);
  }

  @Get('reports/order-status')
  @RequirePermissions('orders.read')
  @ApiData(Response.OrderStatusReportRow, { array: true })
  getOrderStatusReport(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Query() query: Queries.SalesReportQueryDto,
  ) {
    return this.service.getOrderStatusReport(principal, query);
  }

  @ApiData(Response.GetInventoryMovementsReportResponse, { status: 200, list: true })
  @Get('reports/inventory-movements')
  @HttpCode(200)
  @RequirePermissions('reports.inventory-movements')
  @ApiOperation({
    summary: 'Báo cáo biến động tồn',
    operationId: 'ReportsController_getInventoryMovementsReport',
  })
  getInventoryMovementsReport(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Query() query: Queries.InventoryMovementsReportQueryDto,
  ) {
    return this.service.getInventoryMovementsReport(principal, query);
  }

  @ApiData(Response.GetInventoryReportResponse, { status: 200 })
  @Get('reports/inventory')
  @HttpCode(200)
  @RequirePermissions('reports.inventory')
  @ApiOperation({ summary: 'Báo cáo tồn kho', operationId: 'ReportsController_getInventoryReport' })
  getInventoryReport(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Query() query: Queries.InventoryValuationQueryDto,
  ) {
    return this.service.getInventoryReport(principal, query);
  }

  @ApiData(Response.GetPurchasesReportResponse, { status: 200 })
  @Get('reports/purchases')
  @HttpCode(200)
  @RequirePermissions('reports.purchases')
  @ApiOperation({
    summary: 'Báo cáo nhập hàng',
    operationId: 'ReportsController_getPurchasesReport',
  })
  getPurchasesReport(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Query() query: Queries.PurchasesReportQueryDto,
  ) {
    return this.service.getPurchasesReport(principal, query);
  }

  @ApiData(Response.GetCustomersReportResponse, { status: 200, array: true })
  @Get('reports/customers')
  @HttpCode(200)
  @RequirePermissions('reports.customers')
  @ApiOperation({
    summary: 'Báo cáo khách hàng',
    operationId: 'ReportsController_getCustomersReport',
  })
  getCustomersReport(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Query() query: Queries.SalesReportQueryDto,
  ) {
    return this.service.getCustomersReport(principal, query);
  }

  @ApiData(Response.GetEmployeesReportResponse, { status: 200, array: true })
  @Get('reports/employees')
  @HttpCode(200)
  @RequirePermissions('reports.employees')
  @ApiOperation({
    summary: 'Báo cáo nhân viên',
    operationId: 'ReportsController_getEmployeesReport',
  })
  getEmployeesReport(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Query() query: Queries.SalesReportQueryDto,
  ) {
    return this.service.getEmployeesReport(principal, query);
  }

  @ApiData(Response.GetProductsReportResponse, { status: 200, array: true })
  @Get('reports/products')
  @HttpCode(200)
  @RequirePermissions('reports.products')
  @ApiOperation({ summary: 'Báo cáo sản phẩm', operationId: 'ReportsController_getProductsReport' })
  getProductsReport(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Query() query: Queries.ProductPerformanceQueryDto,
  ) {
    return this.service.getProductsReport(principal, query);
  }

  @ApiData(Response.GetCashflowReportResponse, { status: 200 })
  @Get('reports/cashflow')
  @HttpCode(200)
  @RequirePermissions('reports.cashflow')
  @ApiOperation({
    summary: 'Báo cáo dòng tiền',
    operationId: 'ReportsController_getCashflowReport',
  })
  getCashflowReport(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Query() query: Queries.SalesReportQueryDto,
  ) {
    return this.service.getCashflowReport(principal, query);
  }

  @ApiData(Response.GetBranchesReportResponse, { status: 200, array: true })
  @Get('reports/branches')
  @HttpCode(200)
  @RequirePermissions('reports.branches')
  @ApiOperation({
    summary: 'Báo cáo chi nhánh',
    operationId: 'ReportsController_getBranchesReport',
  })
  getBranchesReport(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Query() query: Queries.SalesReportQueryDto,
  ) {
    return this.service.getBranchesReport(principal, query);
  }

  @ApiData(Response.GetProfitReportResponse, { status: 200 })
  @Get('reports/profit')
  @HttpCode(200)
  @RequirePermissions('reports.profit', 'data.profit.read')
  @ApiOperation({ summary: 'Báo cáo lợi nhuận', operationId: 'ReportsController_getProfitReport' })
  getProfitReport(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Query() query: Queries.SalesReportQueryDto,
  ) {
    return this.service.getProfitReport(principal, query);
  }

  @ApiData(Response.GetSalesReportResponse, { status: 200 })
  @Get('reports/sales')
  @HttpCode(200)
  @RequirePermissions('reports.sales')
  @ApiOperation({ summary: 'Báo cáo bán hàng', operationId: 'ReportsController_getSalesReport' })
  getSalesReport(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Query() query: Queries.SalesReportQueryDto,
  ) {
    return this.service.getSalesReport(principal, query);
  }
}
