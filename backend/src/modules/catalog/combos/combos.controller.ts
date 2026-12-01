import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { ApiData, ApiErrors, ApiFile } from '../../../common/api-response.decorators.js';
import { CurrentPrincipal, RequirePermissions } from '../../../common/auth.decorators.js';
import type { AuthPrincipal } from '../../identity/auth.types.js';
import * as Dto from './combos.dto.js';
import * as Queries from './combos.query.dto.js';
import * as Response from './combos.response.js';
import { CatalogStockLocationsResponse } from '../catalog-stock.response.js';
import { CombosService } from './combos.service.js';

@ApiTags('Combo')
@ApiBearerAuth()
@ApiErrors()
@Controller()
export class CombosController {
  constructor(private readonly service: CombosService) {}

  @ApiFile('text/csv', 'CSV download')
  @Get('combos/export')
  @HttpCode(200)
  @RequirePermissions('combos.export')
  @ApiOperation({ summary: 'Xuất combo', operationId: 'CombosController_exportCombos' })
  exportCombos(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Query() query: Queries.ComboQueryDto,
  ) {
    return this.service.exportCombos(principal, query);
  }

  @ApiData(Response.ListCombosResponse, { status: 200, list: true })
  @Get('combos')
  @HttpCode(200)
  @RequirePermissions('combos.read')
  @ApiOperation({ summary: 'Danh sách combo', operationId: 'CombosController_listCombos' })
  listCombos(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Query() query: Queries.ListCombosQueryDto,
  ) {
    return this.service.listCombos(principal, query);
  }

  @ApiData(Response.CreateComboResponse, { status: 201 })
  @Post('combos')
  @HttpCode(201)
  @RequirePermissions('combos.write')
  @ApiOperation({ summary: 'Tạo combo', operationId: 'CombosController_createCombo' })
  createCombo(@CurrentPrincipal() principal: AuthPrincipal, @Body() body: Dto.CreateComboDto) {
    return this.service.createCombo(principal, body);
  }

  @Get('combos/:id/stock-locations')
  @RequirePermissions('combos.read')
  @ApiData(CatalogStockLocationsResponse, { status: 200 })
  @ApiOperation({ summary: 'Tồn combo khả dụng theo chi nhánh và kho' })
  getComboStockLocations(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.getComboStockLocations(principal, id);
  }

  @ApiData(Response.GetComboAvailabilityResponse, { status: 200 })
  @Get('combos/:id/availability')
  @HttpCode(200)
  @RequirePermissions('combos.read')
  @ApiOperation({
    summary: 'Tính số combo có thể bán',
    operationId: 'CombosController_getComboAvailability',
  })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  getComboAvailability(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: Queries.ComboAvailabilityQueryDto,
  ) {
    return this.service.getComboAvailability(principal, id, query);
  }

  @ApiData(Response.UpdateComboStatusResponse, { status: 200 })
  @Patch('combos/:id/status')
  @HttpCode(200)
  @RequirePermissions('combos.status')
  @ApiOperation({
    summary: 'Đổi trạng thái combo',
    operationId: 'CombosController_updateComboStatus',
  })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  updateComboStatus(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Dto.UpdateComboStatusDto,
  ) {
    return this.service.updateComboStatus(principal, id, body);
  }

  @ApiData(Response.ReplaceComboItemsResponse, { status: 200, array: true })
  @Put('combos/:id/items')
  @HttpCode(200)
  @RequirePermissions('combos.write')
  @ApiOperation({
    summary: 'Thay toàn bộ thành phần combo',
    operationId: 'CombosController_replaceComboItems',
  })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  replaceComboItems(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Dto.ReplaceComboItemsDto,
  ) {
    return this.service.replaceComboItems(principal, id, body);
  }

  @ApiData(Response.AddComboItemResponse, { status: 201 })
  @Post('combos/:id/items')
  @HttpCode(201)
  @RequirePermissions('combos.write')
  @ApiOperation({ summary: 'Thêm thành phần combo', operationId: 'CombosController_addComboItem' })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  addComboItem(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Dto.AddComboItemDto,
  ) {
    return this.service.addComboItem(principal, id, body);
  }

  @ApiData(Response.GetComboResponse, { status: 200 })
  @Get('combos/:id')
  @HttpCode(200)
  @RequirePermissions('combos.read')
  @ApiOperation({ summary: 'Chi tiết combo', operationId: 'CombosController_getCombo' })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  getCombo(@CurrentPrincipal() principal: AuthPrincipal, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.getCombo(principal, id);
  }

  @ApiData(Response.UpdateComboResponse, { status: 200 })
  @Patch('combos/:id')
  @HttpCode(200)
  @RequirePermissions('combos.write')
  @ApiOperation({ summary: 'Cập nhật combo', operationId: 'CombosController_updateCombo' })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  updateCombo(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Dto.UpdateComboDto,
  ) {
    return this.service.updateCombo(principal, id, body);
  }

  @ApiData(Response.UpdateComboItemResponse, { status: 200 })
  @Patch('combos/:id/items/:itemId')
  @HttpCode(200)
  @RequirePermissions('combos.write')
  @ApiOperation({
    summary: 'Cập nhật thành phần combo',
    operationId: 'CombosController_updateComboItem',
  })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  @ApiParam({ name: 'itemId', type: String, format: 'uuid' })
  updateComboItem(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('itemId', ParseUUIDPipe) itemId: string,
    @Body() body: Dto.UpdateComboItemDto,
  ) {
    return this.service.updateComboItem(principal, id, itemId, body);
  }

  @ApiData(Response.RemoveComboItemResponse, { status: 200 })
  @Delete('combos/:id/items/:itemId')
  @HttpCode(200)
  @RequirePermissions('combos.write')
  @ApiOperation({
    summary: 'Xóa thành phần combo',
    operationId: 'CombosController_removeComboItem',
  })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  @ApiParam({ name: 'itemId', type: String, format: 'uuid' })
  removeComboItem(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('itemId', ParseUUIDPipe) itemId: string,
    @Body() body: Dto.RemoveComboItemDto,
  ) {
    return this.service.removeComboItem(principal, id, itemId, body);
  }
}
