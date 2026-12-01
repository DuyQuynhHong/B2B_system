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
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { ApiData, ApiErrors, ApiFile } from '../../../common/api-response.decorators.js';
import { CurrentPrincipal, RequirePermissions } from '../../../common/auth.decorators.js';
import type { AuthPrincipal } from '../../identity/auth.types.js';
import * as Dto from './stock-transfers.dto.js';
import * as Queries from './stock-transfers.query.dto.js';
import * as Response from './stock-transfers.response.js';
import { StockTransfersService } from './stock-transfers.service.js';

@ApiTags('Stock Transfer')
@ApiBearerAuth()
@ApiErrors()
@Controller()
export class StockTransfersController {
  constructor(private readonly service: StockTransfersService) {}

  @ApiFile('text/csv', 'CSV download')
  @Get('stock-transfers/export')
  @HttpCode(200)
  @RequirePermissions('stock-transfers.export')
  @ApiOperation({
    summary: 'Xuất danh sách chuyển kho',
    operationId: 'StockTransfersController_exportStockTransfers',
  })
  exportStockTransfers(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Query() query: Queries.StockTransferQueryDto,
  ) {
    return this.service.exportStockTransfers(principal, query);
  }

  @ApiData(Response.ListTransferLocationsResponse, { status: 200, list: true })
  @Get('stock-transfers/locations')
  @RequirePermissions('stock-transfers.read')
  @ApiOperation({ summary: 'Điểm gửi và nhận hàng' })
  locations(@CurrentPrincipal() principal: AuthPrincipal) {
    return this.service.locations(principal);
  }

  @ApiData(Response.ListTransferSourceStockResponse, { status: 200, list: true })
  @Get('stock-transfers/source-stock')
  @RequirePermissions('stock-transfers.read')
  @ApiOperation({ summary: 'Hàng khả dụng tại nơi gửi' })
  sourceStock(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Query() query: Queries.TransferSourceStockQueryDto,
  ) {
    return this.service.sourceStock(principal, query);
  }

  @ApiData(Response.ListStockTransfersResponse, { status: 200, list: true })
  @Get('stock-transfers')
  @HttpCode(200)
  @RequirePermissions('stock-transfers.read')
  @ApiOperation({
    summary: 'Danh sách phiếu chuyển kho',
    operationId: 'StockTransfersController_listStockTransfers',
  })
  listStockTransfers(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Query() query: Queries.StockTransferQueryDto,
  ) {
    return this.service.listStockTransfers(principal, query);
  }

  @ApiData(Response.CreateStockTransferResponse, { status: 201 })
  @Post('stock-transfers')
  @HttpCode(201)
  @RequirePermissions('stock-transfers.write')
  @ApiOperation({
    summary: 'Tạo phiếu chuyển',
    operationId: 'StockTransfersController_createStockTransfer',
  })
  createStockTransfer(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Body() body: Dto.CreateStockTransferDto,
  ) {
    return this.service.createStockTransfer(principal, body);
  }

  @ApiData(Response.GetStockTransferResponse, { status: 200 })
  @Post('stock-transfers/:id/open')
  @HttpCode(200)
  @RequirePermissions('stock-transfers.write')
  @ApiOperation({ summary: 'Mở phiếu để soạn hàng' })
  openStockTransfer(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Dto.OpenStockTransferDto,
  ) {
    return this.service.openStockTransfer(principal, id, body);
  }

  @ApiData(Response.GetStockTransferResponse, { status: 200 })
  @Post('stock-transfers/:id/return')
  @HttpCode(200)
  @RequirePermissions('stock-transfers.receive', 'stock-transfers.send')
  @ApiOperation({ summary: 'Nhận phiếu gốc và xuất phiếu trả hàng' })
  returnStockTransfer(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Dto.ReturnStockTransferDto,
  ) {
    return this.service.returnStockTransfer(principal, id, body);
  }

  @ApiData(Response.ListStockTransferInventoryTransactionsResponse, { status: 200, list: true })
  @Get('stock-transfers/:id/inventory-transactions')
  @HttpCode(200)
  @RequirePermissions('stock-transfers.read')
  @ApiOperation({
    summary: 'Biến động tồn của phiếu',
    operationId: 'StockTransfersController_listStockTransferInventoryTransactions',
  })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  listStockTransferInventoryTransactions(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: Queries.InventoryTransactionQueryDto,
  ) {
    return this.service.listStockTransferInventoryTransactions(principal, id, query);
  }

  @ApiData(Response.ReceiveStockTransferResponse, { status: 200 })
  @Post('stock-transfers/:id/receive')
  @HttpCode(200)
  @RequirePermissions('stock-transfers.receive')
  @ApiOperation({
    summary: 'Nhận vào kho đích',
    operationId: 'StockTransfersController_receiveStockTransfer',
  })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  receiveStockTransfer(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Dto.ReceiveStockTransferDto,
  ) {
    return this.service.receiveStockTransfer(principal, id, body);
  }

  @ApiData(Response.CancelStockTransferResponse, { status: 200 })
  @Post('stock-transfers/:id/cancel')
  @HttpCode(200)
  @RequirePermissions('stock-transfers.cancel')
  @ApiOperation({
    summary: 'Hủy phiếu chuyển',
    operationId: 'StockTransfersController_cancelStockTransfer',
  })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  cancelStockTransfer(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Dto.CancelStockTransferDto,
  ) {
    return this.service.cancelStockTransfer(principal, id, body);
  }

  @ApiData(Response.AddStockTransferItemResponse, { status: 201 })
  @Post('stock-transfers/:id/items')
  @HttpCode(201)
  @RequirePermissions('stock-transfers.write')
  @ApiOperation({
    summary: 'Thêm dòng hàng',
    operationId: 'StockTransfersController_addStockTransferItem',
  })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  addStockTransferItem(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Dto.AddStockTransferItemDto,
  ) {
    return this.service.addStockTransferItem(principal, id, body);
  }

  @ApiData(Response.CheckStockTransferResponse, { status: 200 })
  @Post('stock-transfers/:id/check')
  @HttpCode(200)
  @RequirePermissions('stock-transfers.check')
  @ApiOperation({
    summary: 'Kiểm tra tồn kho nguồn',
    operationId: 'StockTransfersController_checkStockTransfer',
  })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  checkStockTransfer(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Dto.CheckStockTransferDto,
  ) {
    return this.service.checkStockTransfer(principal, id, body);
  }

  @ApiData(Response.SendStockTransferResponse, { status: 200 })
  @Post('stock-transfers/:id/send')
  @HttpCode(200)
  @RequirePermissions('stock-transfers.send')
  @ApiOperation({
    summary: 'Xuất khỏi kho nguồn',
    operationId: 'StockTransfersController_sendStockTransfer',
  })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  sendStockTransfer(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Dto.SendStockTransferDto,
  ) {
    return this.service.sendStockTransfer(principal, id, body);
  }

  @ApiData(Response.GetStockTransferResponse, { status: 200 })
  @Get('stock-transfers/:id')
  @HttpCode(200)
  @RequirePermissions('stock-transfers.read')
  @ApiOperation({
    summary: 'Chi tiết phiếu chuyển',
    operationId: 'StockTransfersController_getStockTransfer',
  })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  getStockTransfer(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.getStockTransfer(principal, id);
  }

  @ApiData(Response.UpdateStockTransferResponse, { status: 200 })
  @Patch('stock-transfers/:id')
  @HttpCode(200)
  @RequirePermissions('stock-transfers.write')
  @ApiOperation({
    summary: 'Cập nhật phiếu chuyển',
    operationId: 'StockTransfersController_updateStockTransfer',
  })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  updateStockTransfer(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Dto.UpdateStockTransferDto,
  ) {
    return this.service.updateStockTransfer(principal, id, body);
  }

  @ApiData(Response.UpdateStockTransferItemResponse, { status: 200 })
  @Patch('stock-transfers/:id/items/:itemId')
  @HttpCode(200)
  @RequirePermissions('stock-transfers.write')
  @ApiOperation({
    summary: 'Cập nhật dòng hàng',
    operationId: 'StockTransfersController_updateStockTransferItem',
  })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  @ApiParam({ name: 'itemId', type: String, format: 'uuid' })
  updateStockTransferItem(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('itemId', ParseUUIDPipe) itemId: string,
    @Body() body: Dto.UpdateStockTransferItemDto,
  ) {
    return this.service.updateStockTransferItem(principal, id, itemId, body);
  }

  @ApiData(Response.RemoveStockTransferItemResponse, { status: 200 })
  @Delete('stock-transfers/:id/items/:itemId')
  @HttpCode(200)
  @RequirePermissions('stock-transfers.write')
  @ApiOperation({
    summary: 'Xóa dòng hàng',
    operationId: 'StockTransfersController_removeStockTransferItem',
  })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  @ApiParam({ name: 'itemId', type: String, format: 'uuid' })
  removeStockTransferItem(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('itemId', ParseUUIDPipe) itemId: string,
    @Body() body: Dto.RemoveStockTransferItemDto,
  ) {
    return this.service.removeStockTransferItem(principal, id, itemId, body);
  }
}
