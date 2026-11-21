import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { ApiData, ApiErrors } from '../../../common/api-response.decorators.js';
import { CurrentPrincipal, RequirePermissions } from '../../../common/auth.decorators.js';
import type { AuthPrincipal } from '../../identity/auth.types.js';
import * as Dto from './payments.dto.js';
import * as Queries from './payments.query.dto.js';
import * as Response from './payments.response.js';
import { PaymentsService } from './payments.service.js';

@ApiTags('Payment')
@ApiBearerAuth()
@ApiErrors()
@Controller()
export class PaymentsController {
  constructor(private readonly service: PaymentsService) {}

  @ApiData(Response.GetPaymentSummaryResponse, { status: 200 })
  @Get('payments/summary')
  @HttpCode(200)
  @RequirePermissions('payments.read')
  @ApiOperation({
    summary: 'Tổng hợp thanh toán',
    operationId: 'PaymentsController_getPaymentSummary',
  })
  getPaymentSummary(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Query() query: Queries.PaymentQueryDto,
  ) {
    return this.service.getPaymentSummary(principal, query);
  }

  @ApiData(Response.ListPaymentsResponse, { status: 200, list: true })
  @Get('payments')
  @HttpCode(200)
  @RequirePermissions('payments.read')
  @ApiOperation({ summary: 'Danh sách thanh toán', operationId: 'PaymentsController_listPayments' })
  listPayments(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Query() query: Queries.PaymentQueryDto,
  ) {
    return this.service.listPayments(principal, query);
  }

  @ApiData(Response.AddOrderPaymentResponse, { status: 201 })
  @Post('orders/:id/payments')
  @HttpCode(201)
  @RequirePermissions('payments.write')
  @ApiOperation({
    summary: 'Thêm thanh toán vào đơn',
    operationId: 'PaymentsController_addOrderPayment',
  })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  addOrderPayment(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Dto.AddOrderPaymentDto,
  ) {
    return this.service.addOrderPayment(principal, id, body);
  }

  @ApiData(Response.CancelPaymentResponse, { status: 200 })
  @Post('payments/:id/cancel')
  @HttpCode(200)
  @RequirePermissions('payments.cancel')
  @ApiOperation({
    summary: 'Hủy giao dịch thanh toán',
    operationId: 'PaymentsController_cancelPayment',
  })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  cancelPayment(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Dto.CancelPaymentDto,
  ) {
    return this.service.cancelPayment(principal, id, body);
  }

  @ApiData(Response.GetPaymentResponse, { status: 200 })
  @Get('payments/:id')
  @HttpCode(200)
  @RequirePermissions('payments.read')
  @ApiOperation({ summary: 'Chi tiết thanh toán', operationId: 'PaymentsController_getPayment' })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  getPayment(@CurrentPrincipal() principal: AuthPrincipal, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.getPayment(principal, id);
  }
}
