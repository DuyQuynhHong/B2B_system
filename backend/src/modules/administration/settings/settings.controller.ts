import { Body, Controller, Get, HttpCode, Patch } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiData, ApiErrors } from '../../../common/api-response.decorators.js';
import { CurrentPrincipal, RequirePermissions } from '../../../common/auth.decorators.js';
import type { AuthPrincipal } from '../../identity/auth.types.js';
import * as Dto from './settings.dto.js';
import * as Response from './settings.response.js';
import { SettingsService } from './settings.service.js';

@ApiTags('Settings')
@ApiBearerAuth()
@ApiErrors()
@Controller()
export class SettingsController {
  constructor(private readonly service: SettingsService) {}

  @ApiData(Response.GetInventorySettingsResponse, { status: 200 })
  @Get('settings/inventory')
  @HttpCode(200)
  @RequirePermissions('settings.read')
  @ApiOperation({
    summary: 'Lấy cấu hình tồn kho',
    operationId: 'SettingsController_getInventorySettings',
  })
  getInventorySettings(@CurrentPrincipal() principal: AuthPrincipal) {
    return this.service.getInventorySettings(principal);
  }

  @ApiData(Response.UpdateInventorySettingsResponse, { status: 200 })
  @Patch('settings/inventory')
  @HttpCode(200)
  @RequirePermissions('settings.write')
  @ApiOperation({
    summary: 'Cập nhật cấu hình tồn kho',
    operationId: 'SettingsController_updateInventorySettings',
  })
  updateInventorySettings(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Body() body: Dto.UpdateInventorySettingsDto,
  ) {
    return this.service.updateInventorySettings(principal, body);
  }

  @ApiData(Response.GetBusinessSettingsResponse, { status: 200 })
  @Get('settings/business')
  @HttpCode(200)
  @RequirePermissions('settings.read')
  @ApiOperation({
    summary: 'Lấy cấu hình doanh nghiệp',
    operationId: 'SettingsController_getBusinessSettings',
  })
  getBusinessSettings(@CurrentPrincipal() principal: AuthPrincipal) {
    return this.service.getBusinessSettings(principal);
  }

  @ApiData(Response.UpdateBusinessSettingsResponse, { status: 200 })
  @Patch('settings/business')
  @HttpCode(200)
  @RequirePermissions('settings.write')
  @ApiOperation({
    summary: 'Cập nhật cấu hình doanh nghiệp',
    operationId: 'SettingsController_updateBusinessSettings',
  })
  updateBusinessSettings(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Body() body: Dto.UpdateBusinessSettingsDto,
  ) {
    return this.service.updateBusinessSettings(principal, body);
  }

  @ApiData(Response.GetOrderSettingsResponse, { status: 200 })
  @Get('settings/order')
  @HttpCode(200)
  @RequirePermissions('settings.read')
  @ApiOperation({
    summary: 'Lấy cấu hình đơn hàng',
    operationId: 'SettingsController_getOrderSettings',
  })
  getOrderSettings(@CurrentPrincipal() principal: AuthPrincipal) {
    return this.service.getOrderSettings(principal);
  }

  @ApiData(Response.UpdateOrderSettingsResponse, { status: 200 })
  @Patch('settings/order')
  @HttpCode(200)
  @RequirePermissions('settings.write')
  @ApiOperation({
    summary: 'Cập nhật cấu hình đơn hàng',
    operationId: 'SettingsController_updateOrderSettings',
  })
  updateOrderSettings(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Body() body: Dto.UpdateOrderSettingsDto,
  ) {
    return this.service.updateOrderSettings(principal, body);
  }

  @ApiData(Response.GetTaxSettingsResponse, { status: 200 })
  @Get('settings/tax')
  @HttpCode(200)
  @RequirePermissions('settings.read')
  @ApiOperation({ summary: 'Lấy cấu hình thuế', operationId: 'SettingsController_getTaxSettings' })
  getTaxSettings(@CurrentPrincipal() principal: AuthPrincipal) {
    return this.service.getTaxSettings(principal);
  }

  @ApiData(Response.UpdateTaxSettingsResponse, { status: 200 })
  @Patch('settings/tax')
  @HttpCode(200)
  @RequirePermissions('settings.write')
  @ApiOperation({
    summary: 'Cập nhật cấu hình thuế',
    operationId: 'SettingsController_updateTaxSettings',
  })
  updateTaxSettings(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Body() body: Dto.UpdateTaxSettingsDto,
  ) {
    return this.service.updateTaxSettings(principal, body);
  }
}
