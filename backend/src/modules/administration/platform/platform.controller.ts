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
import { ApiData, ApiErrors } from '../../../common/api-response.decorators.js';
import { CurrentPrincipal, RequirePlatformAdmin } from '../../../common/auth.decorators.js';
import type { AuthPrincipal } from '../../identity/auth.types.js';
import * as Dto from './platform.dto.js';
import * as Queries from './platform.query.dto.js';
import * as Response from './platform.response.js';
import { PlatformService } from './platform.service.js';

@ApiTags('Platform Admin')
@ApiBearerAuth()
@ApiErrors()
@Controller()
@RequirePlatformAdmin()
export class PlatformController {
  constructor(private readonly service: PlatformService) {}

  @ApiData(Response.ListPlatformSubscriptionPlansResponse, { status: 200, list: true })
  @Get('platform/subscription-plans')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Danh sách gói dịch vụ',
    operationId: 'PlatformController_listPlatformSubscriptionPlans',
  })
  listPlatformSubscriptionPlans(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Query() query: Queries.SubscriptionPlanQueryDto,
  ) {
    return this.service.listPlatformSubscriptionPlans(principal, query);
  }

  @ApiData(Response.CreatePlatformSubscriptionPlanResponse, { status: 201 })
  @Post('platform/subscription-plans')
  @HttpCode(201)
  @ApiOperation({
    summary: 'Tạo gói dịch vụ',
    operationId: 'PlatformController_createPlatformSubscriptionPlan',
  })
  createPlatformSubscriptionPlan(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Body() body: Dto.CreatePlatformSubscriptionPlanDto,
  ) {
    return this.service.createPlatformSubscriptionPlan(principal, body);
  }

  @ApiData(Response.ListPlatformBusinessesResponse, { status: 200, list: true })
  @Get('platform/businesses')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Danh sách doanh nghiệp trên nền tảng',
    operationId: 'PlatformController_listPlatformBusinesses',
  })
  listPlatformBusinesses(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Query() query: Queries.BusinessQueryDto,
  ) {
    return this.service.listPlatformBusinesses(principal, query);
  }

  @ApiData(Response.ConfirmSubscriptionPaymentResponse, { status: 200 })
  @Post('platform/subscription-payments/:id/confirm')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Confirm subscription payment',
    operationId: 'PlatformController_confirmSubscriptionPayment',
  })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  confirmSubscriptionPayment(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Dto.ConfirmSubscriptionPaymentDto,
  ) {
    return this.service.confirmSubscriptionPayment(principal, id, body);
  }

  @ApiData(Response.RejectSubscriptionPaymentResponse, { status: 200 })
  @Post('platform/subscription-payments/:id/reject')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Reject subscription payment',
    operationId: 'PlatformController_rejectSubscriptionPayment',
  })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  rejectSubscriptionPayment(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Dto.RejectSubscriptionPaymentDto,
  ) {
    return this.service.rejectSubscriptionPayment(principal, id, body);
  }

  @ApiData(Response.UpdatePlatformSubscriptionPlanStatusResponse, { status: 200 })
  @Patch('platform/subscription-plans/:id/status')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Đổi trạng thái gói',
    operationId: 'PlatformController_updatePlatformSubscriptionPlanStatus',
  })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  updatePlatformSubscriptionPlanStatus(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Dto.UpdatePlatformSubscriptionPlanStatusDto,
  ) {
    return this.service.updatePlatformSubscriptionPlanStatus(principal, id, body);
  }

  @ApiData(Response.UpdatePlatformSubscriptionPlanResponse, { status: 200 })
  @Patch('platform/subscription-plans/:id')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Cập nhật gói dịch vụ',
    operationId: 'PlatformController_updatePlatformSubscriptionPlan',
  })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  updatePlatformSubscriptionPlan(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Dto.UpdatePlatformSubscriptionPlanDto,
  ) {
    return this.service.updatePlatformSubscriptionPlan(principal, id, body);
  }

  @ApiData(Response.UpdatePlatformBusinessStatusResponse, { status: 200 })
  @Patch('platform/businesses/:id/status')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Đổi trạng thái doanh nghiệp',
    operationId: 'PlatformController_updatePlatformBusinessStatus',
  })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  updatePlatformBusinessStatus(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Dto.UpdatePlatformBusinessStatusDto,
  ) {
    return this.service.updatePlatformBusinessStatus(principal, id, body);
  }

  @ApiData(Response.GetPlatformBusinessResponse, { status: 200 })
  @Get('platform/businesses/:id')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Chi tiết doanh nghiệp',
    operationId: 'PlatformController_getPlatformBusiness',
  })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  getPlatformBusiness(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.getPlatformBusiness(principal, id);
  }
}
