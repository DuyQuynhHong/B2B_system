import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { ApiData, ApiErrors, ApiFile } from '../../../common/api-response.decorators.js';
import { CurrentPrincipal, RequirePermissions } from '../../../common/auth.decorators.js';
import type { AuthPrincipal } from '../../identity/auth.types.js';
import * as Dto from './inventory.dto.js';
import * as Queries from './inventory.query.dto.js';
import * as Response from './inventory.response.js';
import { InventoryService } from './inventory.service.js';

@ApiTags('Inventory')
@ApiBearerAuth()
@ApiErrors()
@Controller()
export class InventoryController {
  constructor(private readonly service: InventoryService) {}

  @ApiData(Response.CheckAvailabilityResponse, { status: 200 })
  @Post('inventory/check-availability')
  @HttpCode(200)
  @RequirePermissions('inventory.write')
  @ApiOperation({
    summary: 'Kiểm tra tồn khả dụng',
    operationId: 'InventoryController_checkAvailability',
  })
  checkAvailability(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Body() body: Dto.CheckAvailabilityDto,
  ) {
    return this.service.checkAvailability(principal, body);
  }

  @ApiData(Response.ListOutOfStockResponse, { status: 200, list: true })
  @Get('inventory/out-of-stock')
  @HttpCode(200)
  @RequirePermissions('inventory.read')
  @ApiOperation({ summary: 'Hàng hết', operationId: 'InventoryController_listOutOfStock' })
  listOutOfStock(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Query() query: Queries.InventoryQueryDto,
  ) {
    return this.service.listOutOfStock(principal, query);
  }

  @ApiData(Response.ListInventoryTransactionsResponse, { status: 200, list: true })
  @Get('inventory/transactions')
  @HttpCode(200)
  @RequirePermissions('inventory.read')
  @ApiOperation({
    summary: 'Danh sách biến động tồn',
    operationId: 'InventoryController_listInventoryTransactions',
  })
  listInventoryTransactions(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Query() query: Queries.InventoryTransactionQueryDto,
  ) {
    return this.service.listInventoryTransactions(principal, query);
  }

  @ApiData(Response.ListLowStockResponse, { status: 200, list: true })
  @Get('inventory/low-stock')
  @HttpCode(200)
  @RequirePermissions('inventory.read')
  @ApiOperation({ summary: 'Hàng sắp hết', operationId: 'InventoryController_listLowStock' })
  listLowStock(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Query() query: Queries.InventoryQueryDto,
  ) {
    return this.service.listLowStock(principal, query);
  }

  @ApiFile('text/csv', 'CSV download')
  @Get('inventory/export')
  @HttpCode(200)
  @RequirePermissions('inventory.export')
  @ApiOperation({ summary: 'Xuất tồn kho', operationId: 'InventoryController_exportInventory' })
  exportInventory(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Query() query: Queries.InventoryQueryDto,
  ) {
    return this.service.exportInventory(principal, query);
  }

  @ApiData(Response.ListInventoryResponse, { status: 200, list: true })
  @Get('inventory')
  @HttpCode(200)
  @RequirePermissions('inventory.read')
  @ApiOperation({ summary: 'Danh sách tồn kho', operationId: 'InventoryController_listInventory' })
  listInventory(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Query() query: Queries.InventoryQueryDto,
  ) {
    return this.service.listInventory(principal, query);
  }

  @ApiData(Response.GetProductStockCardResponse, { status: 200, list: true })
  @Get('inventory/products/:productId/card')
  @HttpCode(200)
  @RequirePermissions('inventory.read')
  @ApiOperation({
    summary: 'Thẻ kho sản phẩm',
    operationId: 'InventoryController_getProductStockCard',
  })
  @ApiParam({ name: 'productId', type: String, format: 'uuid' })
  getProductStockCard(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('productId', ParseUUIDPipe) productId: string,
    @Query() query: Queries.InventoryTransactionQueryDto,
  ) {
    return this.service.getProductStockCard(principal, productId, query);
  }

  @ApiData(Response.GetInventoryTransactionResponse, { status: 200 })
  @Get('inventory/transactions/:id')
  @HttpCode(200)
  @RequirePermissions('inventory.read')
  @ApiOperation({
    summary: 'Chi tiết biến động tồn',
    operationId: 'InventoryController_getInventoryTransaction',
  })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  getInventoryTransaction(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.getInventoryTransaction(principal, id);
  }

  @ApiData(Response.GetWarehouseProductStockResponse, { status: 200 })
  @Get('inventory/warehouses/:warehouseId/products/:productId')
  @HttpCode(200)
  @RequirePermissions('inventory.read')
  @ApiOperation({
    summary: 'Tồn sản phẩm tại kho',
    operationId: 'InventoryController_getWarehouseProductStock',
  })
  @ApiParam({ name: 'warehouseId', type: String, format: 'uuid' })
  @ApiParam({ name: 'productId', type: String, format: 'uuid' })
  getWarehouseProductStock(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('warehouseId', ParseUUIDPipe) warehouseId: string,
    @Param('productId', ParseUUIDPipe) productId: string,
  ) {
    return this.service.getWarehouseProductStock(principal, warehouseId, productId);
  }
}
