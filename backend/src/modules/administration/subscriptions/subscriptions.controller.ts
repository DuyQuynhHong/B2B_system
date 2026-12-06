import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { ApiData, ApiErrors } from '../../../common/api-response.decorators.js';
import { CurrentPrincipal, Public, RequirePermissions } from '../../../common/auth.decorators.js';
import type { AuthPrincipal } from '../../identity/auth.types.js';
import * as Dto from './subscriptions.dto.js';
import * as Queries from './subscriptions.query.dto.js';
import * as Response from './subscriptions.response.js';
import { SubscriptionsService } from './subscriptions.service.js';
import { SubscriptionCheckoutService } from './subscription-checkout.service.js';

@ApiTags('Subscription')
@ApiBearerAuth()
@ApiErrors()
@Controller()
export class SubscriptionsController {
  constructor(
    private readonly service: SubscriptionsService,
    private readonly checkout: SubscriptionCheckoutService,
  ) {}

  @Post('subscription-checkouts')
  @HttpCode(201)
  @RequirePermissions('subscriptions.write')
  async createCheckout(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Body() body: Dto.SubscribeDto,
  ) {
    this.checkout.ensureAvailable();
    await this.checkout.reconcileExpired(principal);
    const purchase = await this.service.subscribe(
      principal,
      { ...body, method: 'BANK_TRANSFER' },
      true,
    );

    if (!purchase.payment) {
      return { paymentId: null, status: 'COMPLETED', checkoutUrl: null, expiresAt: null };
    }

    const paymentId = String(purchase.payment.id);
    const checkout = await this.checkout.start(principal, paymentId);

    return { paymentId, ...checkout };
  }

  @Post('subscription-payments/:id/checkout')
  @HttpCode(200)
  @RequirePermissions('subscriptions.write')
  startCheckout(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.checkout.start(principal, id);
  }

  @Public()
  @Post('subscriptions/payos/webhook')
  @HttpCode(200)
  receivePayment(@Body() body: unknown) {
    return this.checkout.webhook(body);
  }

  @ApiData(Response.GetCurrentSubscriptionResponse, { status: 200, nullable: true })
  @Get('subscriptions/current')
  @HttpCode(200)
  @RequirePermissions('subscriptions.read')
  @ApiOperation({
    summary: 'Gói hiện tại của doanh nghiệp',
    operationId: 'SubscriptionsController_getCurrentSubscription',
  })
  getCurrentSubscription(@CurrentPrincipal() principal: AuthPrincipal) {
    return this.service.getCurrentSubscription(principal);
  }

  @ApiData(Response.ListSubscriptionPlansResponse, { status: 200, list: true })
  @Get('subscription-plans')
  @HttpCode(200)
  @RequirePermissions('subscriptions.read')
  @ApiOperation({
    summary: 'Danh sách gói dịch vụ',
    operationId: 'SubscriptionsController_listSubscriptionPlans',
  })
  listSubscriptionPlans(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Query() query: Queries.SubscriptionPlanQueryDto,
  ) {
    return this.service.listSubscriptionPlans(principal, query);
  }

  @ApiData(Response.ListSubscriptionsResponse, { status: 200, list: true })
  @Get('subscriptions')
  @HttpCode(200)
  @RequirePermissions('subscriptions.read')
  @ApiOperation({
    summary: 'Lịch sử đăng ký gói',
    operationId: 'SubscriptionsController_listSubscriptions',
  })
  listSubscriptions(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Query() query: Queries.SubscriptionQueryDto,
  ) {
    return this.service.listSubscriptions(principal, query);
  }

  @ApiData(Response.SubscribeResponse, { status: 201 })
  @Post('subscriptions')
  @HttpCode(201)
  @RequirePermissions('subscriptions.write')
  @ApiOperation({
    summary: 'Đăng ký / nâng cấp gói',
    operationId: 'SubscriptionsController_subscribe',
  })
  subscribe(@CurrentPrincipal() principal: AuthPrincipal, @Body() body: Dto.SubscribeDto) {
    return this.service.subscribe(principal, body);
  }

  @ApiData(Response.ListSubscriptionPaymentsResponse, { status: 200, list: true })
  @Get('subscriptions/:id/payments')
  @HttpCode(200)
  @RequirePermissions('subscriptions.read')
  @ApiOperation({
    summary: 'Danh sách thanh toán gói',
    operationId: 'SubscriptionsController_listSubscriptionPayments',
  })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  listSubscriptionPayments(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: Queries.SubscriptionPaymentQueryDto,
  ) {
    return this.service.listSubscriptionPayments(principal, id, query);
  }

  @ApiData(Response.GetSubscriptionPaymentResponse, { status: 200 })
  @Get('subscription-payments/:id')
  @HttpCode(200)
  @RequirePermissions('subscriptions.read')
  @ApiOperation({
    summary: 'Chi tiết thanh toán gói',
    operationId: 'SubscriptionsController_getSubscriptionPayment',
  })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  getSubscriptionPayment(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.getSubscriptionPayment(principal, id);
  }

  @ApiData(Response.CancelSubscriptionResponse, { status: 200 })
  @Post('subscriptions/:id/cancel')
  @HttpCode(200)
  @RequirePermissions('subscriptions.cancel')
  @ApiOperation({ summary: 'Hủy gói', operationId: 'SubscriptionsController_cancelSubscription' })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  cancelSubscription(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Dto.CancelSubscriptionDto,
  ) {
    return this.service.cancelSubscription(principal, id, body);
  }

  @ApiData(Response.RenewSubscriptionResponse, { status: 200 })
  @Post('subscriptions/:id/renew')
  @HttpCode(200)
  @RequirePermissions('subscriptions.renew')
  @ApiOperation({
    summary: 'Gia hạn gói',
    operationId: 'SubscriptionsController_renewSubscription',
  })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  renewSubscription(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Dto.RenewSubscriptionDto,
  ) {
    return this.service.renewSubscription(principal, id, body);
  }

  @ApiData(Response.GetSubscriptionPlanResponse, { status: 200 })
  @Get('subscription-plans/:id')
  @HttpCode(200)
  @RequirePermissions('subscriptions.read')
  @ApiOperation({
    summary: 'Chi tiết gói dịch vụ',
    operationId: 'SubscriptionsController_getSubscriptionPlan',
  })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  getSubscriptionPlan(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.getSubscriptionPlan(principal, id);
  }

  @ApiData(Response.GetSubscriptionResponse, { status: 200 })
  @Get('subscriptions/:id')
  @HttpCode(200)
  @RequirePermissions('subscriptions.read')
  @ApiOperation({
    summary: 'Chi tiết đăng ký gói',
    operationId: 'SubscriptionsController_getSubscription',
  })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  getSubscription(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.getSubscription(principal, id);
  }
}
