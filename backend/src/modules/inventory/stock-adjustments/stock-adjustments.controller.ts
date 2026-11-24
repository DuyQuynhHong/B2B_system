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
import * as Dto from './stock-adjustments.dto.js';
import * as Queries from './stock-adjustments.query.dto.js';
import * as Response from './stock-adjustments.response.js';
import { StockAdjustmentsService } from './stock-adjustments.service.js';

@ApiTags('Stock Adjustment')
@ApiBearerAuth()
@ApiErrors()
@Controller()
export class StockAdjustmentsController {
  constructor(private readonly service: StockAdjustmentsService) {}

  @ApiFile('text/csv', 'CSV download')
  @Get('stock-adjustments/export')
  @HttpCode(200)
  @RequirePermissions('stock-adjustments.export')
  @ApiOperation({
    summary: 'Xuất điều chỉnh tồn',
    operationId: 'StockAdjustmentsController_exportStockAdjustments',
  })
  exportStockAdjustments(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Query() query: Queries.StockAdjustmentQueryDto,
  ) {
    return this.service.exportStockAdjustments(principal, query);
  }

  @ApiData(Response.ListStockAdjustmentsResponse, { status: 200, list: true })
  @Get('stock-adjustments')
  @HttpCode(200)
  @RequirePermissions('stock-adjustments.read')
  @ApiOperation({
    summary: 'Danh sách điều chỉnh tồn',
    operationId: 'StockAdjustmentsController_listStockAdjustments',
  })
  listStockAdjustments(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Query() query: Queries.StockAdjustmentQueryDto,
  ) {
    return this.service.listStockAdjustments(principal, query);
  }

  @ApiData(Response.StockAdjustmentLocationResponse, { array: true })
  @Get('stock-adjustments/locations')
  @RequirePermissions('stock-adjustments.read')
  @ApiOperation({
    summary: 'Địa điểm có phiếu chờ duyệt hoặc đã điều chỉnh tồn kho',
    operationId: 'StockAdjustmentsController_listStockAdjustmentLocations',
  })
  listStockAdjustmentLocations(@CurrentPrincipal() principal: AuthPrincipal) {
    return this.service.listStockAdjustmentLocations(principal);
  }

  @ApiData(Response.CreateStockAdjustmentResponse, { status: 201 })
  @Post('stock-adjustments')
  @HttpCode(201)
  @RequirePermissions('stock-adjustments.write')
  @ApiOperation({
    summary: 'Tạo phiếu điều chỉnh',
    operationId: 'StockAdjustmentsController_createStockAdjustment',
  })
  createStockAdjustment(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Body() body: Dto.CreateStockAdjustmentDto,
  ) {
    return this.service.createStockAdjustment(principal, body);
  }

  @ApiData(Response.ListStockAdjustmentInventoryTransactionsResponse, { status: 200, list: true })
  @Get('stock-adjustments/:id/inventory-transactions')
  @HttpCode(200)
  @RequirePermissions('stock-adjustments.read')
  @ApiOperation({
    summary: 'Biến động tồn từ điều chỉnh',
    operationId: 'StockAdjustmentsController_listStockAdjustmentInventoryTransactions',
  })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  listStockAdjustmentInventoryTransactions(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: Queries.InventoryTransactionQueryDto,
  ) {
    return this.service.listStockAdjustmentInventoryTransactions(principal, id, query);
  }

  @ApiData(Response.ConfirmStockAdjustmentResponse, { status: 200 })
  @Post('stock-adjustments/:id/confirm')
  @HttpCode(200)
  @RequirePermissions('stock-adjustments.confirm')
  @ApiOperation({
    summary: 'Xác nhận phiếu',
    operationId: 'StockAdjustmentsController_confirmStockAdjustment',
  })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  confirmStockAdjustment(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Dto.ConfirmStockAdjustmentDto,
  ) {
    return this.service.confirmStockAdjustment(principal, id, body);
  }

  @ApiData(Response.CancelStockAdjustmentResponse, { status: 200 })
  @Post('stock-adjustments/:id/cancel')
  @HttpCode(200)
  @RequirePermissions('stock-adjustments.cancel')
  @ApiOperation({
    summary: 'Hủy phiếu',
    operationId: 'StockAdjustmentsController_cancelStockAdjustment',
  })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  cancelStockAdjustment(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Dto.CancelStockAdjustmentDto,
  ) {
    return this.service.cancelStockAdjustment(principal, id, body);
  }

  @ApiData(Response.AddStockAdjustmentItemResponse, { status: 201 })
  @Post('stock-adjustments/:id/items')
  @HttpCode(201)
  @RequirePermissions('stock-adjustments.write')
  @ApiOperation({
    summary: 'Thêm dòng điều chỉnh',
    operationId: 'StockAdjustmentsController_addStockAdjustmentItem',
  })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  addStockAdjustmentItem(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Dto.AddStockAdjustmentItemDto,
  ) {
    return this.service.addStockAdjustmentItem(principal, id, body);
  }

  @ApiData(Response.PostStockAdjustmentResponse, { status: 200 })
  @Post('stock-adjustments/:id/post')
  @HttpCode(200)
  @RequirePermissions('stock-adjustments.post')
  @ApiOperation({
    summary: 'Ghi nhận điều chỉnh vào tồn',
    operationId: 'StockAdjustmentsController_postStockAdjustment',
  })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  postStockAdjustment(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Dto.PostStockAdjustmentDto,
  ) {
    return this.service.postStockAdjustment(principal, id, body);
  }

  @ApiData(Response.PostStockAdjustmentResponse, { status: 200 })
  @Post('stock-adjustments/:id/approve')
  @HttpCode(200)
  @RequirePermissions('stock-adjustments.confirm', 'stock-adjustments.post')
  @ApiOperation({
    summary: 'Duyệt phiếu và cập nhật tồn kho',
    operationId: 'StockAdjustmentsController_approveStockAdjustment',
  })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  approveStockAdjustment(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Dto.ApproveStockAdjustmentDto,
  ) {
    return this.service.postStockAdjustment(principal, id, body, true);
  }

  @ApiData(Response.GetStockAdjustmentResponse, { status: 200 })
  @Get('stock-adjustments/:id')
  @HttpCode(200)
  @RequirePermissions('stock-adjustments.read')
  @ApiOperation({
    summary: 'Chi tiết điều chỉnh tồn',
    operationId: 'StockAdjustmentsController_getStockAdjustment',
  })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  getStockAdjustment(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.getStockAdjustment(principal, id);
  }

  @ApiData(Response.UpdateStockAdjustmentResponse, { status: 200 })
  @Patch('stock-adjustments/:id')
  @HttpCode(200)
  @RequirePermissions('stock-adjustments.write')
  @ApiOperation({
    summary: 'Cập nhật phiếu điều chỉnh',
    operationId: 'StockAdjustmentsController_updateStockAdjustment',
  })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  updateStockAdjustment(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Dto.UpdateStockAdjustmentDto,
  ) {
    return this.service.updateStockAdjustment(principal, id, body);
  }

  @ApiData(Response.UpdateStockAdjustmentItemResponse, { status: 200 })
  @Patch('stock-adjustments/:id/items/:itemId')
  @HttpCode(200)
  @RequirePermissions('stock-adjustments.write')
  @ApiOperation({
    summary: 'Cập nhật dòng điều chỉnh',
    operationId: 'StockAdjustmentsController_updateStockAdjustmentItem',
  })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  @ApiParam({ name: 'itemId', type: String, format: 'uuid' })
  updateStockAdjustmentItem(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('itemId', ParseUUIDPipe) itemId: string,
    @Body() body: Dto.UpdateStockAdjustmentItemDto,
  ) {
    return this.service.updateStockAdjustmentItem(principal, id, itemId, body);
  }

  @ApiData(Response.RemoveStockAdjustmentItemResponse, { status: 200 })
  @Delete('stock-adjustments/:id/items/:itemId')
  @HttpCode(200)
  @RequirePermissions('stock-adjustments.write')
  @ApiOperation({
    summary: 'Xóa dòng điều chỉnh',
    operationId: 'StockAdjustmentsController_removeStockAdjustmentItem',
  })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  @ApiParam({ name: 'itemId', type: String, format: 'uuid' })
  removeStockAdjustmentItem(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('itemId', ParseUUIDPipe) itemId: string,
    @Body() body: Dto.RemoveStockAdjustmentItemDto,
  ) {
    return this.service.removeStockAdjustmentItem(principal, id, itemId, body);
  }
}
