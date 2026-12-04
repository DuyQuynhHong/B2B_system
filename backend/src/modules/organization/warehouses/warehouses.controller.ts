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
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiProperty, ApiTags } from '@nestjs/swagger';
import { ApiData, ApiErrors } from '../../../common/api-response.decorators.js';
import { CurrentPrincipal, RequirePermissions } from '../../../common/auth.decorators.js';
import { PageQueryDto } from '../../../common/request-validation.js';
import { DeletedResponse } from '../../../common/responses/operations.response.js';
import type { AuthPrincipal } from '../../identity/auth.types.js';
import * as Dto from './warehouses.dto.js';
import * as Queries from './warehouses.query.dto.js';
import * as Response from './warehouses.response.js';
import { WarehousesService } from './warehouses.service.js';

class WarehouseEmployeeResponse {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  fullName!: string;

  @ApiProperty()
  username!: string;
}

@ApiTags('Warehouse')
@ApiBearerAuth()
@ApiErrors()
@Controller()
export class WarehousesController {
  constructor(private readonly service: WarehousesService) {}

  @Delete('warehouses/:id')
  @RequirePermissions('warehouses.write', 'warehouses.status')
  @ApiData(DeletedResponse)
  deleteWarehouse(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.deleteWarehouse(principal, id);
  }

  @Get('warehouses/:id/users')
  @RequirePermissions('warehouses.read', 'users.read')
  @ApiData(WarehouseEmployeeResponse, { list: true })
  listWarehouseUsers(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: PageQueryDto,
  ) {
    return this.service.listWarehouseUsers(principal, id, query);
  }

  @ApiData(Response.ListWarehousesResponse, { status: 200, list: true })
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

  @ApiData(Response.CreateWarehouseResponse, { status: 201 })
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

  @ApiData(Response.ListBranchWarehousesResponse, { status: 200, list: true })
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

  @ApiData(Response.ListWarehouseInventoryResponse, { status: 200, list: true })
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

  @ApiData(Response.GetWarehouseSummaryResponse, { status: 200 })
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

  @ApiData(Response.UpdateWarehouseStatusResponse, { status: 200 })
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

  @ApiData(Response.MoveWarehouseToBranchResponse, { status: 200 })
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

  @ApiData(Response.GetWarehouseResponse, { status: 200 })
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

  @ApiData(Response.UpdateWarehouseResponse, { status: 200 })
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
