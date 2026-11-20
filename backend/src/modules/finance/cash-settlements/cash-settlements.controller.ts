import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { CurrentPrincipal, RequirePermissions } from '../../../common/auth.decorators.js';
import type { AuthPrincipal } from '../../identity/auth.types.js';
import * as Dto from './cash-settlements.dto.js';
import * as Queries from './cash-settlements.query.dto.js';
import { CashSettlementsService } from './cash-settlements.service.js';

@ApiTags('Cash Settlement')
@ApiBearerAuth()
@Controller()
export class CashSettlementsController {
  constructor(private readonly service: CashSettlementsService) {}

  @Get('cash-settlements/preview')
  @HttpCode(200)
  @RequirePermissions('cash-settlements.read')
  @ApiOperation({
    summary: 'Xem trước số liệu kết tiền',
    operationId: 'CashSettlementsController_previewSettlement',
  })
  previewSettlement(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Query() query: Queries.SettlementPreviewQueryDto,
  ) {
    return this.service.previewSettlement(principal, query);
  }

  @Get('cash-settlements/export')
  @HttpCode(200)
  @RequirePermissions('cash-settlements.export')
  @ApiOperation({
    summary: 'Xuất lịch sử kết tiền',
    operationId: 'CashSettlementsController_exportSettlements',
  })
  exportSettlements(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Query() query: Queries.CashSettlementQueryDto,
  ) {
    return this.service.exportSettlements(principal, query);
  }

  @Get('cash-settlements/today')
  @HttpCode(200)
  @RequirePermissions('cash-settlements.read')
  @ApiOperation({
    summary: 'Kết tiền hôm nay',
    operationId: 'CashSettlementsController_getTodaySettlements',
  })
  getTodaySettlements(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Query() query: Queries.TodaySettlementsQueryDto,
  ) {
    return this.service.getTodaySettlements(principal, query);
  }

  @Get('cash-settlements')
  @HttpCode(200)
  @RequirePermissions('cash-settlements.read')
  @ApiOperation({
    summary: 'Lịch sử kết tiền',
    operationId: 'CashSettlementsController_listSettlements',
  })
  listSettlements(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Query() query: Queries.CashSettlementQueryDto,
  ) {
    return this.service.listSettlements(principal, query);
  }

  @Post('cash-settlements')
  @HttpCode(201)
  @RequirePermissions('cash-settlements.write')
  @ApiOperation({
    summary: 'Tạo phiên kết tiền',
    operationId: 'CashSettlementsController_createSettlement',
  })
  createSettlement(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Body() body: Dto.CreateSettlementDto,
  ) {
    return this.service.createSettlement(principal, body);
  }

  @Post('cash-settlements/:id/close')
  @HttpCode(200)
  @RequirePermissions('cash-settlements.close')
  @ApiOperation({
    summary: 'Chốt kết tiền',
    operationId: 'CashSettlementsController_closeSettlement',
  })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  closeSettlement(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Dto.CloseSettlementDto,
  ) {
    return this.service.closeSettlement(principal, id, body);
  }

  @Get('cash-settlements/:id')
  @HttpCode(200)
  @RequirePermissions('cash-settlements.read')
  @ApiOperation({
    summary: 'Chi tiết kết tiền',
    operationId: 'CashSettlementsController_getSettlement',
  })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  getSettlement(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.getSettlement(principal, id);
  }
}
