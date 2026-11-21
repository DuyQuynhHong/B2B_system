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
import * as Dto from './purchases.dto.js';
import * as Queries from './purchases.query.dto.js';
import * as Response from './purchases.response.js';
import { PurchasesService } from './purchases.service.js';

@ApiTags('Purchase')
@ApiBearerAuth()
@ApiErrors()
@Controller()
export class PurchasesController {
  constructor(private readonly service: PurchasesService) {}

  @ApiFile('text/csv', 'CSV download')
  @Get('purchases/export')
  @HttpCode(200)
  @RequirePermissions('purchases.export')
  @ApiOperation({ summary: 'Xuất phiếu nhập', operationId: 'PurchasesController_exportPurchases' })
  exportPurchases(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Query() query: Queries.PurchaseQueryDto,
  ) {
    return this.service.exportPurchases(principal, query);
  }

  @ApiData(Response.ListPurchasesResponse, { status: 200, list: true })
  @Get('purchases')
  @HttpCode(200)
  @RequirePermissions('purchases.read')
  @ApiOperation({
    summary: 'Danh sách phiếu nhập',
    operationId: 'PurchasesController_listPurchases',
  })
  listPurchases(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Query() query: Queries.PurchaseQueryDto,
  ) {
    return this.service.listPurchases(principal, query);
  }

  @ApiData(Response.CreatePurchaseResponse, { status: 201 })
  @Post('purchases')
  @HttpCode(201)
  @RequirePermissions('purchases.write')
  @ApiOperation({
    summary: 'Tạo phiếu nhập DRAFT',
    operationId: 'PurchasesController_createPurchase',
  })
  createPurchase(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Body() body: Dto.CreatePurchaseDto,
  ) {
    return this.service.createPurchase(principal, body);
  }

  @ApiData(Response.ListPurchaseInventoryTransactionsResponse, { status: 200, list: true })
  @Get('purchases/:id/inventory-transactions')
  @HttpCode(200)
  @RequirePermissions('purchases.read')
  @ApiOperation({
    summary: 'Biến động tồn từ phiếu nhập',
    operationId: 'PurchasesController_listPurchaseInventoryTransactions',
  })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  listPurchaseInventoryTransactions(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: Queries.InventoryTransactionQueryDto,
  ) {
    return this.service.listPurchaseInventoryTransactions(principal, id, query);
  }

  @ApiData(Response.CalculatePurchaseResponse, { status: 200 })
  @Post('purchases/:id/calculate')
  @HttpCode(200)
  @RequirePermissions('purchases.calculate')
  @ApiOperation({
    summary: 'Tính lại phiếu nhập',
    operationId: 'PurchasesController_calculatePurchase',
  })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  calculatePurchase(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Dto.CalculatePurchaseDto,
  ) {
    return this.service.calculatePurchase(principal, id, body);
  }

  @ApiData(Response.CompletePurchaseResponse, { status: 200 })
  @Post('purchases/:id/complete')
  @HttpCode(200)
  @RequirePermissions('purchases.complete')
  @ApiOperation({
    summary: 'Hoàn thành nhập hàng',
    operationId: 'PurchasesController_completePurchase',
  })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  completePurchase(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Dto.CompletePurchaseDto,
  ) {
    return this.service.completePurchase(principal, id, body);
  }

  @ApiData(Response.ConfirmPurchaseResponse, { status: 200 })
  @Post('purchases/:id/confirm')
  @HttpCode(200)
  @RequirePermissions('purchases.confirm')
  @ApiOperation({
    summary: 'Xác nhận phiếu nhập',
    operationId: 'PurchasesController_confirmPurchase',
  })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  confirmPurchase(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Dto.ConfirmPurchaseDto,
  ) {
    return this.service.confirmPurchase(principal, id, body);
  }

  @ApiData(Response.CancelPurchaseResponse, { status: 200 })
  @Post('purchases/:id/cancel')
  @HttpCode(200)
  @RequirePermissions('purchases.cancel')
  @ApiOperation({ summary: 'Hủy phiếu nhập', operationId: 'PurchasesController_cancelPurchase' })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  cancelPurchase(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Dto.CancelPurchaseDto,
  ) {
    return this.service.cancelPurchase(principal, id, body);
  }

  @ApiData(Response.AddPurchaseItemResponse, { status: 201 })
  @Post('purchases/:id/items')
  @HttpCode(201)
  @RequirePermissions('purchases.write')
  @ApiOperation({ summary: 'Thêm dòng hàng', operationId: 'PurchasesController_addPurchaseItem' })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  addPurchaseItem(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Dto.AddPurchaseItemDto,
  ) {
    return this.service.addPurchaseItem(principal, id, body);
  }

  @ApiData(Response.GetPurchaseResponse, { status: 200 })
  @Get('purchases/:id')
  @HttpCode(200)
  @RequirePermissions('purchases.read')
  @ApiOperation({ summary: 'Chi tiết phiếu nhập', operationId: 'PurchasesController_getPurchase' })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  getPurchase(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.getPurchase(principal, id);
  }

  @ApiData(Response.UpdatePurchaseResponse, { status: 200 })
  @Patch('purchases/:id')
  @HttpCode(200)
  @RequirePermissions('purchases.write')
  @ApiOperation({
    summary: 'Cập nhật phiếu nhập',
    operationId: 'PurchasesController_updatePurchase',
  })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  updatePurchase(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Dto.UpdatePurchaseDto,
  ) {
    return this.service.updatePurchase(principal, id, body);
  }

  @ApiData(Response.UpdatePurchaseItemResponse, { status: 200 })
  @Patch('purchases/:id/items/:itemId')
  @HttpCode(200)
  @RequirePermissions('purchases.write')
  @ApiOperation({
    summary: 'Cập nhật dòng hàng',
    operationId: 'PurchasesController_updatePurchaseItem',
  })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  @ApiParam({ name: 'itemId', type: String, format: 'uuid' })
  updatePurchaseItem(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('itemId', ParseUUIDPipe) itemId: string,
    @Body() body: Dto.UpdatePurchaseItemDto,
  ) {
    return this.service.updatePurchaseItem(principal, id, itemId, body);
  }

  @ApiData(Response.RemovePurchaseItemResponse, { status: 200 })
  @Delete('purchases/:id/items/:itemId')
  @HttpCode(200)
  @RequirePermissions('purchases.write')
  @ApiOperation({ summary: 'Xóa dòng hàng', operationId: 'PurchasesController_removePurchaseItem' })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  @ApiParam({ name: 'itemId', type: String, format: 'uuid' })
  removePurchaseItem(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('itemId', ParseUUIDPipe) itemId: string,
    @Body() body: Dto.RemovePurchaseItemDto,
  ) {
    return this.service.removePurchaseItem(principal, id, itemId, body);
  }
}
