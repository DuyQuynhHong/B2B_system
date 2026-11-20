import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { CurrentPrincipal, RequirePermissions } from '../../../common/auth.decorators.js';
import type { AuthPrincipal } from '../../identity/auth.types.js';
import * as Dto from './subscriptions.dto.js';
import * as Queries from './subscriptions.query.dto.js';
import { SubscriptionsService } from './subscriptions.service.js';

@ApiTags('Subscription')
@ApiBearerAuth()
@Controller()
export class SubscriptionsController {
  constructor(private readonly service: SubscriptionsService) {}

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
