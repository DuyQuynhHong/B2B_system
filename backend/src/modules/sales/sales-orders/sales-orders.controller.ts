import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiData } from '../../../common/api-response.decorators.js';
import { AuthGuard } from '../../../common/auth.guard.js';
import { EmptyActionDto } from '../../../common/request-validation.js';
import { Roles } from '../../identity/auth/auth.decorators.js';
import { RolesGuard } from '../../identity/common/roles.guard.js';
import type { AuthenticatedRequest } from '../../identity/common/identity.types.js';
import { ReasonDto } from '../shared/sales.dto.js';
import {
  ConfirmSalesOrderDto,
  CreateSalesOrderDto,
  SalesOrdersQueryDto,
  UpdateSalesOrderDto,
} from './sales-order.dto.js';
import {
  OrderPaymentSummaryResponseModel,
  OrderStockCheckResponseModel,
  SalesOrderCancelResponseModel,
  SalesOrderConfirmResponseModel,
  SalesOrderDetailResponseModel,
  SalesOrderResponseModel,
} from './sales-order.response.js';
import { SalesOrdersService } from './sales-orders.service.js';

@ApiTags('Sales orders')
@ApiBearerAuth()
@UseGuards(AuthGuard, RolesGuard)
@Roles('SALES', 'WAREHOUSE', 'ACCOUNTANT', 'MANAGER', 'ADMIN')
@Controller('sales-orders')
export class SalesOrdersController {
  constructor(private readonly orders: SalesOrdersService) {}

  @Get()
  @ApiOperation({ summary: 'List sales orders' })
  @ApiData(SalesOrderResponseModel, { list: true })
  list(@Query() query: SalesOrdersQueryDto) {
    return this.orders.list(query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a sales order with prices and reservation balances' })
  @ApiData(SalesOrderDetailResponseModel)
  get(@Param('id', new ParseUUIDPipe({ version: '4' })) id: string) {
    return this.orders.get(id);
  }

  @Post()
  @Roles('SALES', 'MANAGER')
  @ApiOperation({ summary: 'Create a draft order or copy an accepted quotation' })
  @ApiData(SalesOrderDetailResponseModel, { status: 201 })
  create(@Body() dto: CreateSalesOrderDto, @Req() request: AuthenticatedRequest) {
    return this.orders.create(dto, request.user.id);
  }

  @Patch(':id')
  @Roles('SALES', 'MANAGER')
  @ApiOperation({ summary: 'Update a draft sales order' })
  @ApiData(SalesOrderDetailResponseModel)
  update(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() dto: UpdateSalesOrderDto,
  ) {
    return this.orders.update(id, dto);
  }

  @Get(':id/stock-check')
  @Roles('SALES', 'MANAGER')
  @ApiOperation({ summary: 'Check stock without reserving it' })
  @ApiData(OrderStockCheckResponseModel)
  stockCheck(@Param('id', new ParseUUIDPipe({ version: '4' })) id: string) {
    return this.orders.stockCheck(id);
  }

  @Post(':id/confirm')
  @HttpCode(200)
  @Roles('SALES', 'MANAGER')
  @ApiOperation({ summary: 'Confirm an order and reserve full or partial available stock' })
  @ApiData(SalesOrderConfirmResponseModel)
  confirm(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() dto: ConfirmSalesOrderDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.orders.confirm(id, dto.reservationStrategy, request.user.id);
  }

  @Post(':id/allocate-stock')
  @HttpCode(200)
  @Roles('SALES', 'WAREHOUSE', 'MANAGER')
  @ApiOperation({ summary: 'Allocate newly available stock to order shortages' })
  @ApiData(SalesOrderConfirmResponseModel)
  allocate(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Req() request: AuthenticatedRequest,
    @Body() _dto: EmptyActionDto,
  ) {
    return this.orders.allocate(id, request.user.id);
  }

  @Post(':id/cancel')
  @HttpCode(200)
  @Roles('SALES', 'MANAGER')
  @ApiOperation({ summary: 'Cancel an unshipped order and release active reservations atomically' })
  @ApiData(SalesOrderCancelResponseModel)
  cancel(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() dto: ReasonDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.orders.cancel(id, dto.reason, request.user.id);
  }

  @Post(':id/complete')
  @HttpCode(200)
  @Roles('SALES', 'MANAGER')
  @ApiOperation({ summary: 'Complete a fully delivered, invoiced and paid order' })
  @ApiData(SalesOrderDetailResponseModel)
  complete(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() _dto: EmptyActionDto,
  ) {
    return this.orders.complete(id);
  }

  @Get(':id/payment-summary')
  @Roles('SALES', 'ACCOUNTANT', 'MANAGER', 'ADMIN')
  @ApiOperation({ summary: 'Get issued invoice balances and the unbilled order amount separately' })
  @ApiData(OrderPaymentSummaryResponseModel)
  paymentSummary(@Param('id', new ParseUUIDPipe({ version: '4' })) id: string) {
    return this.orders.paymentSummary(id);
  }
}
