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
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { ApiData, ApiErrors, ApiFile } from '../../../common/api-response.decorators.js';
import { CurrentPrincipal, RequirePermissions } from '../../../common/auth.decorators.js';
import type { AuthPrincipal } from '../../identity/auth.types.js';
import * as Dto from './orders.dto.js';
import * as Queries from './orders.query.dto.js';
import * as Response from './orders.response.js';
import { OrdersService } from './orders.service.js';

@ApiTags('Order')
@ApiBearerAuth()
@ApiErrors()
@Controller()
export class OrdersController {
  constructor(private readonly service: OrdersService) {}

  @Get('orders/staff/:branchId')
  @RequirePermissions('orders.write')
  @ApiOperation({ summary: 'Nhân viên có thể phụ trách hoặc bán tại chi nhánh' })
  listOrderStaff(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('branchId', ParseUUIDPipe) branchId: string,
  ) {
    return this.service.listOrderStaff(principal, branchId);
  }

  @ApiFile('text/csv', 'CSV download')
  @Get('orders/export')
  @HttpCode(200)
  @RequirePermissions('orders.export')
  @ApiOperation({ summary: 'Xuất đơn hàng', operationId: 'OrdersController_exportOrders' })
  exportOrders(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Query() query: Queries.OrderQueryDto,
  ) {
    return this.service.exportOrders(principal, query);
  }

  @ApiData(Response.ListOrdersResponse, { status: 200, list: true })
  @Get('orders')
  @HttpCode(200)
  @RequirePermissions('orders.read')
  @ApiOperation({ summary: 'Danh sách đơn hàng', operationId: 'OrdersController_listOrders' })
  listOrders(@CurrentPrincipal() principal: AuthPrincipal, @Query() query: Queries.OrderQueryDto) {
    return this.service.listOrders(principal, query);
  }

  @ApiData(Response.CreateOrderResponse, { status: 201 })
  @Post('orders')
  @HttpCode(201)
  @RequirePermissions('orders.write')
  @ApiOperation({ summary: 'Tạo đơn hàng', operationId: 'OrdersController_createOrder' })
  createOrder(@CurrentPrincipal() principal: AuthPrincipal, @Body() body: Dto.CreateOrderDto) {
    return this.service.createOrder(principal, body);
  }

  @ApiData(Response.ListOrderInventoryTransactionsResponse, { status: 200, list: true })
  @Get('orders/:id/inventory-transactions')
  @HttpCode(200)
  @RequirePermissions('orders.read')
  @ApiOperation({
    summary: 'Biến động tồn của đơn',
    operationId: 'OrdersController_listOrderInventoryTransactions',
  })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  listOrderInventoryTransactions(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: Queries.InventoryTransactionQueryDto,
  ) {
    return this.service.listOrderInventoryTransactions(principal, id, query);
  }

  @ApiData(Response.MarkReadyToDeliverResponse, { status: 200 })
  @Post('orders/:id/ready-to-deliver')
  @HttpCode(200)
  @RequirePermissions('orders.write')
  @ApiOperation({ summary: 'Sẵn sàng giao', operationId: 'OrdersController_markReadyToDeliver' })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  markReadyToDeliver(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Dto.MarkReadyToDeliverDto,
  ) {
    return this.service.markReadyToDeliver(principal, id, body);
  }

  @ApiData(Response.StartPackingResponse, { status: 200 })
  @Post('orders/:id/pack')
  @HttpCode(200)
  @RequirePermissions('orders.write')
  @ApiOperation({ summary: 'Đóng hàng', operationId: 'OrdersController_pack' })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  pack(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Dto.StartPackingDto,
  ) {
    return this.service.startPacking(principal, id, body);
  }

  @ApiData(Response.StartPackingResponse, { status: 200 })
  @Post('orders/:id/start-packing')
  @HttpCode(200)
  @RequirePermissions('orders.write')
  @ApiOperation({ summary: 'Bắt đầu đóng đơn', operationId: 'OrdersController_startPacking' })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  startPacking(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Dto.StartPackingDto,
  ) {
    return this.service.startPacking(principal, id, body);
  }

  @ApiData(Response.CompleteOrderResponse, { status: 200 })
  @Post('orders/:id/complete')
  @HttpCode(200)
  @RequirePermissions('orders.complete')
  @ApiOperation({ summary: 'Hoàn thành đơn', operationId: 'OrdersController_completeOrder' })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  completeOrder(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Dto.CompleteOrderDto,
  ) {
    return this.service.completeOrder(principal, id, body);
  }

  @ApiData(Response.ListOrderPaymentsResponse, { status: 200, list: true })
  @Get('orders/:id/payments')
  @HttpCode(200)
  @RequirePermissions('orders.read')
  @ApiOperation({
    summary: 'Thanh toán của đơn',
    operationId: 'OrdersController_listOrderPayments',
  })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  listOrderPayments(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: Queries.PaymentQueryDto,
  ) {
    return this.service.listOrderPayments(principal, id, query);
  }

  @ApiData(Response.GetOrderDeliveryResponse, { status: 200, nullable: true })
  @Get('orders/:id/delivery')
  @HttpCode(200)
  @RequirePermissions('orders.read')
  @ApiOperation({ summary: 'Giao hàng của đơn', operationId: 'OrdersController_getOrderDelivery' })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  getOrderDelivery(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.getOrderDelivery(principal, id);
  }

  @ApiData(Response.ConfirmOrderResponse, { status: 200 })
  @Post('orders/:id/confirm')
  @HttpCode(200)
  @RequirePermissions('orders.confirm')
  @ApiOperation({ summary: 'Xác nhận đơn', operationId: 'OrdersController_confirmOrder' })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  confirmOrder(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Dto.ConfirmOrderDto,
  ) {
    return this.service.confirmOrder(principal, id, body);
  }

  @ApiData(Response.ListOrderReturnsResponse, { status: 200, list: true })
  @Get('orders/:id/returns')
  @HttpCode(200)
  @RequirePermissions('orders.read')
  @ApiOperation({ summary: 'Hoàn hàng của đơn', operationId: 'OrdersController_listOrderReturns' })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  listOrderReturns(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: Queries.SaleReturnQueryDto,
  ) {
    return this.service.listOrderReturns(principal, id, query);
  }

  @ApiData(Response.GetOrderInvoiceResponse, { status: 200, nullable: true })
  @Get('orders/:id/invoice')
  @HttpCode(200)
  @RequirePermissions('orders.read')
  @ApiOperation({ summary: 'Hóa đơn của đơn', operationId: 'OrdersController_getOrderInvoice' })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  getOrderInvoice(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.getOrderInvoice(principal, id);
  }

  @ApiData(Response.CancelOrderResponse, { status: 200 })
  @Post('orders/:id/cancel')
  @HttpCode(200)
  @RequirePermissions('orders.cancel')
  @ApiOperation({ summary: 'Hủy đơn', operationId: 'OrdersController_cancelOrder' })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  cancelOrder(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Dto.CancelOrderDto,
  ) {
    return this.service.cancelOrder(principal, id, body);
  }

  @ApiData(Response.GetOrderResponse, { status: 200 })
  @Get('orders/:id')
  @HttpCode(200)
  @RequirePermissions('orders.read')
  @ApiOperation({ summary: 'Chi tiết đơn hàng', operationId: 'OrdersController_getOrder' })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  getOrder(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: Queries.OrderDetailQueryDto,
  ) {
    return this.service.getOrder(principal, id, query);
  }

  @ApiData(Response.UpdateOrderResponse, { status: 200 })
  @Patch('orders/:id')
  @HttpCode(200)
  @RequirePermissions('orders.write')
  @ApiOperation({ summary: 'Cập nhật đơn chưa chốt', operationId: 'OrdersController_updateOrder' })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  updateOrder(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Dto.UpdateOrderDto,
  ) {
    return this.service.updateOrder(principal, id, body);
  }
}
