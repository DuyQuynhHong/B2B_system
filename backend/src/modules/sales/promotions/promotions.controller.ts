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
import * as Dto from './promotions.dto.js';
import * as Queries from './promotions.query.dto.js';
import * as Response from './promotions.response.js';
import { PromotionsService } from './promotions.service.js';

@ApiTags('Promotion')
@ApiBearerAuth()
@ApiErrors()
@Controller()
export class PromotionsController {
  constructor(private readonly service: PromotionsService) {}

  @ApiData(Response.ListAvailablePromotionsResponse, { status: 200, list: true })
  @Get('promotions/available')
  @HttpCode(200)
  @RequirePermissions('promotions.read')
  @ApiOperation({
    summary: 'Khuyến mãi có thể áp dụng',
    operationId: 'PromotionsController_listAvailablePromotions',
  })
  listAvailablePromotions(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Query() query: Queries.PromotionQueryDto,
  ) {
    return this.service.listAvailablePromotions(principal, query);
  }

  @ApiData(Response.CalculatePromotionResponse, { status: 200 })
  @Post('promotions/calculate')
  @HttpCode(200)
  @RequirePermissions('promotions.calculate')
  @ApiOperation({
    summary: 'Tính khuyến mãi',
    operationId: 'PromotionsController_calculatePromotion',
  })
  calculatePromotion(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Body() body: Dto.CalculatePromotionDto,
  ) {
    return this.service.calculatePromotion(principal, body);
  }

  @ApiFile('text/csv', 'CSV download')
  @Get('promotions/export')
  @HttpCode(200)
  @RequirePermissions('promotions.export')
  @ApiOperation({
    summary: 'Xuất khuyến mãi',
    operationId: 'PromotionsController_exportPromotions',
  })
  exportPromotions(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Query() query: Queries.PromotionQueryDto,
  ) {
    return this.service.exportPromotions(principal, query);
  }

  @ApiData(Response.ListPromotionsResponse, { status: 200, list: true })
  @Get('promotions')
  @HttpCode(200)
  @RequirePermissions('promotions.read')
  @ApiOperation({
    summary: 'Danh sách khuyến mãi',
    operationId: 'PromotionsController_listPromotions',
  })
  listPromotions(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Query() query: Queries.PromotionQueryDto,
  ) {
    return this.service.listPromotions(principal, query);
  }

  @ApiData(Response.CreatePromotionResponse, { status: 201 })
  @Post('promotions')
  @HttpCode(201)
  @RequirePermissions('promotions.write')
  @ApiOperation({ summary: 'Tạo khuyến mãi', operationId: 'PromotionsController_createPromotion' })
  createPromotion(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Body() body: Dto.CreatePromotionDto,
    @Query() query: Queries.PromotionBranchQueryDto,
  ) {
    return this.service.createPromotion(principal, body, query.branchId);
  }

  @ApiData(Response.DeactivatePromotionResponse, { status: 200 })
  @Post('promotions/:id/deactivate')
  @HttpCode(200)
  @RequirePermissions('promotions.deactivate')
  @ApiOperation({
    summary: 'Ngừng khuyến mãi',
    operationId: 'PromotionsController_deactivatePromotion',
  })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  deactivatePromotion(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Dto.DeactivatePromotionDto,
    @Query() query: Queries.PromotionBranchQueryDto,
  ) {
    return this.service.deactivatePromotion(principal, id, body, query.branchId);
  }

  @ApiData(Response.ActivatePromotionResponse, { status: 200 })
  @Post('promotions/:id/activate')
  @HttpCode(200)
  @RequirePermissions('promotions.activate')
  @ApiOperation({
    summary: 'Kích hoạt khuyến mãi',
    operationId: 'PromotionsController_activatePromotion',
  })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  activatePromotion(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Dto.ActivatePromotionDto,
    @Query() query: Queries.PromotionBranchQueryDto,
  ) {
    return this.service.activatePromotion(principal, id, body, query.branchId);
  }

  @ApiData(Response.GetPromotionResponse, { status: 200 })
  @Get('promotions/:id')
  @HttpCode(200)
  @RequirePermissions('promotions.read')
  @ApiOperation({
    summary: 'Chi tiết khuyến mãi',
    operationId: 'PromotionsController_getPromotion',
  })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  getPromotion(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: Queries.PromotionBranchQueryDto,
  ) {
    return this.service.getPromotion(principal, id, query.branchId);
  }

  @ApiData(Response.PromotionUsageResponse, { status: 200, list: true })
  @Get('promotions/:id/usage')
  @RequirePermissions('promotions.read')
  @ApiOperation({
    summary: 'Lịch sử sử dụng khuyến mãi',
    operationId: 'PromotionsController_listUsage',
  })
  listUsage(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: Queries.PromotionUsageQueryDto,
  ) {
    return this.service.listUsage(principal, id, query);
  }

  @ApiData(Response.UpdatePromotionResponse, { status: 200 })
  @Patch('promotions/:id')
  @HttpCode(200)
  @RequirePermissions('promotions.write')
  @ApiOperation({
    summary: 'Cập nhật khuyến mãi',
    operationId: 'PromotionsController_updatePromotion',
  })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  updatePromotion(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Dto.UpdatePromotionDto,
    @Query() query: Queries.PromotionBranchQueryDto,
  ) {
    return this.service.updatePromotion(principal, id, body, query.branchId);
  }
}
