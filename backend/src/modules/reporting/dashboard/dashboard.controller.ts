import { Controller, Get, HttpCode, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiData, ApiErrors } from '../../../common/api-response.decorators.js';
import { CurrentPrincipal, RequirePermissions } from '../../../common/auth.decorators.js';
import type { AuthPrincipal } from '../../identity/auth.types.js';
import * as Queries from './dashboard.query.dto.js';
import * as Response from './dashboard.response.js';
import { DashboardService } from './dashboard.service.js';

@ApiTags('Dashboard')
@ApiBearerAuth()
@ApiErrors()
@Controller()
export class DashboardController {
  constructor(private readonly service: DashboardService) {}

  @ApiData(Response.GetBranchPerformanceResponse, { status: 200, array: true })
  @Get('dashboard/branch-performance')
  @HttpCode(200)
  @RequirePermissions('dashboard.branch-performance')
  @ApiOperation({
    summary: 'Hiệu suất chi nhánh',
    operationId: 'DashboardController_getBranchPerformance',
  })
  getBranchPerformance(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Query() query: Queries.SalesReportQueryDto,
  ) {
    return this.service.getBranchPerformance(principal, query);
  }

  @ApiData(Response.GetInventoryAlertsResponse, { status: 200 })
  @Get('dashboard/inventory-alerts')
  @HttpCode(200)
  @RequirePermissions('dashboard.inventory-alerts')
  @ApiOperation({
    summary: 'Cảnh báo tồn kho',
    operationId: 'DashboardController_getInventoryAlerts',
  })
  getInventoryAlerts(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Query() query: Queries.InventoryAlertsQueryDto,
  ) {
    return this.service.getInventoryAlerts(principal, query);
  }

  @ApiData(Response.ListRecentOrdersResponse, { status: 200, list: true })
  @Get('dashboard/recent-orders')
  @HttpCode(200)
  @RequirePermissions('dashboard.recent-orders')
  @ApiOperation({
    summary: 'Đơn hàng gần đây',
    operationId: 'DashboardController_listRecentOrders',
  })
  listRecentOrders(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Query() query: Queries.OrderQueryDto,
  ) {
    return this.service.listRecentOrders(principal, query);
  }

  @ApiData(Response.GetOrderStatusChartResponse, { status: 200, array: true })
  @Get('dashboard/order-status')
  @HttpCode(200)
  @RequirePermissions('dashboard.order-status')
  @ApiOperation({
    summary: 'Tình trạng đơn hàng',
    operationId: 'DashboardController_getOrderStatusChart',
  })
  getOrderStatusChart(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Query() query: Queries.SalesReportQueryDto,
  ) {
    return this.service.getOrderStatusChart(principal, query);
  }

  @ApiData(Response.GetDashboardOverviewResponse, { status: 200 })
  @Get('dashboard/overview')
  @HttpCode(200)
  @RequirePermissions('dashboard.overview')
  @ApiOperation({
    summary: 'KPI tổng quan',
    operationId: 'DashboardController_getDashboardOverview',
  })
  getDashboardOverview(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Query() query: Queries.SalesReportQueryDto,
  ) {
    return this.service.getDashboardOverview(principal, query);
  }

  @ApiData(Response.GetProductPerformanceResponse, { status: 200, array: true })
  @Get('dashboard/products')
  @HttpCode(200)
  @RequirePermissions('dashboard.products')
  @ApiOperation({
    summary: 'Sản phẩm bán chạy/bán chậm',
    operationId: 'DashboardController_getProductPerformance',
  })
  getProductPerformance(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Query() query: Queries.ProductPerformanceQueryDto,
  ) {
    return this.service.getProductPerformance(principal, query);
  }

  @ApiData(Response.GetRevenueChartResponse, { status: 200, array: true })
  @Get('dashboard/revenue')
  @HttpCode(200)
  @RequirePermissions('dashboard.revenue')
  @ApiOperation({
    summary: 'Doanh thu theo thời gian',
    operationId: 'DashboardController_getRevenueChart',
  })
  getRevenueChart(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Query() query: Queries.RevenueChartQueryDto,
  ) {
    return this.service.getRevenueChart(principal, query);
  }
}
