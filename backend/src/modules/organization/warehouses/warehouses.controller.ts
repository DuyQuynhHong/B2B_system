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
import { CurrentPrincipal, RequirePermissions } from '../../../common/auth.decorators.js';
import type { AuthPrincipal } from '../../identity/auth.types.js';
import * as Dto from './warehouses.dto.js';
import * as Queries from './warehouses.query.dto.js';
import { WarehousesService } from './warehouses.service.js';

@ApiTags('Warehouse')
@ApiBearerAuth()
@Controller()
export class WarehousesController {
  constructor(private readonly service: WarehousesService) {}

  @Get('warehouses')
  @HttpCode(200)
  @RequirePermissions('warehouses.read')
  @ApiOperation({ summary: 'Danh sách kho', operationId: 'WarehousesController_listWarehouses' })
  listWarehouses(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Query() query: Queries.WarehouseQueryDto,
  ) {
    return this.service.listWarehouses(principal, query);
  }

  @Post('warehouses')
  @HttpCode(201)
  @RequirePermissions('warehouses.write')
  @ApiOperation({ summary: 'Tạo kho', operationId: 'WarehousesController_createWarehouse' })
  createWarehouse(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Body() body: Dto.CreateWarehouseDto,
  ) {
    return this.service.createWarehouse(principal, body);
  }

  @Get('branches/:branchId/warehouses')
  @HttpCode(200)
  @RequirePermissions('warehouses.read')
  @ApiOperation({
    summary: 'Danh sách kho của chi nhánh',
    operationId: 'WarehousesController_listBranchWarehouses',
  })
  @ApiParam({ name: 'branchId', type: String, format: 'uuid' })
  listBranchWarehouses(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('branchId', ParseUUIDPipe) branchId: string,
    @Query() query: Queries.WarehouseQueryDto,
  ) {
    return this.service.listBranchWarehouses(principal, branchId, query);
  }

  @Get('warehouses/:id/inventory')
  @HttpCode(200)
  @RequirePermissions('warehouses.read')
  @ApiOperation({
    summary: 'Tồn kho của kho',
    operationId: 'WarehousesController_listWarehouseInventory',
  })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  listWarehouseInventory(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: Queries.InventoryQueryDto,
  ) {
    return this.service.listWarehouseInventory(principal, id, query);
  }

  @Get('warehouses/:id/summary')
  @HttpCode(200)
  @RequirePermissions('warehouses.read')
  @ApiOperation({
    summary: 'Tổng quan kho',
    operationId: 'WarehousesController_getWarehouseSummary',
  })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  getWarehouseSummary(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.getWarehouseSummary(principal, id);
  }

  @Patch('warehouses/:id/status')
  @HttpCode(200)
  @RequirePermissions('warehouses.status')
  @ApiOperation({
    summary: 'Đổi trạng thái kho',
    operationId: 'WarehousesController_updateWarehouseStatus',
  })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  updateWarehouseStatus(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Dto.UpdateWarehouseStatusDto,
  ) {
    return this.service.updateWarehouseStatus(principal, id, body);
  }

  @Patch('warehouses/:id/branch')
  @HttpCode(200)
  @RequirePermissions('warehouses.write')
  @ApiOperation({
    summary: 'Gắn/chuyển kho sang chi nhánh',
    operationId: 'WarehousesController_moveWarehouseToBranch',
  })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  moveWarehouseToBranch(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Dto.MoveWarehouseToBranchDto,
  ) {
    return this.service.moveWarehouseToBranch(principal, id, body);
  }

  @Get('warehouses/:id')
  @HttpCode(200)
  @RequirePermissions('warehouses.read')
  @ApiOperation({ summary: 'Chi tiết kho', operationId: 'WarehousesController_getWarehouse' })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  getWarehouse(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.getWarehouse(principal, id);
  }

  @Patch('warehouses/:id')
  @HttpCode(200)
  @RequirePermissions('warehouses.write')
  @ApiOperation({ summary: 'Cập nhật kho', operationId: 'WarehousesController_updateWarehouse' })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  updateWarehouse(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Dto.UpdateWarehouseDto,
  ) {
    return this.service.updateWarehouse(principal, id, body);
  }
}
