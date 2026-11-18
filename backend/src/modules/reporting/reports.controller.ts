import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiData } from '../../common/api-response.decorators.js';
import { AuthGuard } from '../../common/auth.guard.js';
import { Roles } from '../identity/auth/auth.decorators.js';
import { RolesGuard } from '../identity/common/roles.guard.js';
import { ReportsService } from './reports.service.js';
import {
  DashboardQueryDto,
  InventoryReportQueryDto,
  PurchasesReportQueryDto,
  ReceivablesReportQueryDto,
  SalesReportQueryDto,
} from './report.dto.js';
import {
  DashboardResponseModel,
  SalesReportResponseModel,
  PurchasesReportResponseModel,
  InventoryReportResponseModel,
  ReceivablesReportResponseModel,
} from './report.response.js';

@ApiTags('Reports')
@ApiBearerAuth()
@UseGuards(AuthGuard, RolesGuard)
@Roles('MANAGER', 'ADMIN')
@Controller('reports')
export class ReportsController {
  constructor(private readonly reports: ReportsService) {}

  @Get('sales')
  @ApiOperation({
    summary: 'Report confirmed sales orders by order date; exclude drafts and cancellations',
  })
  @ApiData(SalesReportResponseModel)
  sales(@Query() query: SalesReportQueryDto) {
    return this.reports.sales(query);
  }

  @Get('purchases')
  @ApiOperation({ summary: 'Report approved purchase orders and their posted received quantities' })
  @ApiData(PurchasesReportResponseModel)
  purchases(@Query() query: PurchasesReportQueryDto) {
    return this.reports.purchases(query);
  }

  @Get('inventory')
  @Roles('WAREHOUSE', 'MANAGER', 'ADMIN')
  @ApiOperation({ summary: 'Report current default-warehouse stock including zero-stock products' })
  @ApiData(InventoryReportResponseModel)
  inventory(@Query() query: InventoryReportQueryDto) {
    return this.reports.inventory(query);
  }

  @Get('receivables')
  @Roles('ACCOUNTANT', 'MANAGER', 'ADMIN')
  @ApiOperation({
    summary: 'Report issued invoice balances as of a business date',
    description:
      'Uses current invoice/payment lifecycle states and completed payment allocations through asOfDate. Voided invoices and unbilled orders are excluded.',
  })
  @ApiData(ReceivablesReportResponseModel)
  receivables(@Query() query: ReceivablesReportQueryDto) {
    return this.reports.receivables(query);
  }
}

@ApiTags('Dashboard')
@ApiBearerAuth()
@UseGuards(AuthGuard, RolesGuard)
@Roles('MANAGER', 'ADMIN')
@Controller('dashboard')
export class DashboardController {
  constructor(private readonly reports: ReportsService) {}

  @Get('overview')
  @ApiOperation({
    summary: 'Dashboard overview',
    description:
      'Date range applies to sales orders; receivables, stock and pending workflows show the current snapshot.',
  })
  @ApiData(DashboardResponseModel)
  overview(@Query() query: DashboardQueryDto) {
    return this.reports.overview(query);
  }
}
