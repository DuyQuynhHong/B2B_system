import { Controller, Get, HttpCode, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentPrincipal, RequirePermissions } from '../../../common/auth.decorators.js';
import type { AuthPrincipal } from '../../identity/auth.types.js';
import * as Queries from './reports.query.dto.js';
import { ReportsService } from './reports.service.js';

@ApiTags('Reports')
@ApiBearerAuth()
@Controller()
export class ReportsController {
  constructor(private readonly service: ReportsService) {}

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

  @Get('reports/profit')
  @HttpCode(200)
  @RequirePermissions('reports.profit')
  @ApiOperation({ summary: 'Báo cáo lợi nhuận', operationId: 'ReportsController_getProfitReport' })
  getProfitReport(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Query() query: Queries.SalesReportQueryDto,
  ) {
    return this.service.getProfitReport(principal, query);
  }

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
