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
import * as Dto from './returns.dto.js';
import * as Queries from './returns.query.dto.js';
import * as Response from './returns.response.js';
import { ReturnsService } from './returns.service.js';

@ApiTags('Return')
@ApiBearerAuth()
@ApiErrors()
@Controller()
export class ReturnsController {
  constructor(private readonly service: ReturnsService) {}

  @ApiFile('text/csv', 'CSV download')
  @Get('returns/export')
  @HttpCode(200)
  @RequirePermissions('returns.export')
  @ApiOperation({ summary: 'Xuất hoàn hàng', operationId: 'ReturnsController_exportReturns' })
  exportReturns(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Query() query: Queries.SaleReturnQueryDto,
  ) {
    return this.service.exportReturns(principal, query);
  }

  @ApiData(Response.ListReturnsResponse, { status: 200, list: true })
  @Get('returns')
  @HttpCode(200)
  @RequirePermissions('returns.read')
  @ApiOperation({ summary: 'Danh sách hoàn hàng', operationId: 'ReturnsController_listReturns' })
  listReturns(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Query() query: Queries.SaleReturnQueryDto,
  ) {
    return this.service.listReturns(principal, query);
  }

  @ApiData(Response.CreateReturnResponse, { status: 201 })
  @Post('returns')
  @HttpCode(201)
  @RequirePermissions('returns.write')
  @ApiOperation({ summary: 'Tạo phiếu hoàn', operationId: 'ReturnsController_createReturn' })
  createReturn(@CurrentPrincipal() principal: AuthPrincipal, @Body() body: Dto.CreateReturnDto) {
    return this.service.createReturn(principal, body);
  }

  @ApiData(Response.ListReturnInventoryTransactionsResponse, { status: 200, list: true })
  @Get('returns/:id/inventory-transactions')
  @HttpCode(200)
  @RequirePermissions('returns.read')
  @ApiOperation({
    summary: 'Biến động tồn của phiếu hoàn',
    operationId: 'ReturnsController_listReturnInventoryTransactions',
  })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  listReturnInventoryTransactions(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: Queries.InventoryTransactionQueryDto,
  ) {
    return this.service.listReturnInventoryTransactions(principal, id, query);
  }

  @ApiData(Response.CompleteReturnResponse, { status: 200 })
  @Post('returns/:id/complete')
  @HttpCode(200)
  @RequirePermissions('returns.complete')
  @ApiOperation({ summary: 'Hoàn tất phiếu hoàn', operationId: 'ReturnsController_completeReturn' })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  completeReturn(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Dto.CompleteReturnDto,
  ) {
    return this.service.completeReturn(principal, id, body);
  }

  @ApiData(Response.ConfirmReturnResponse, { status: 200 })
  @Post('returns/:id/confirm')
  @HttpCode(200)
  @RequirePermissions('returns.confirm')
  @ApiOperation({ summary: 'Xác nhận hoàn', operationId: 'ReturnsController_confirmReturn' })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  confirmReturn(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Dto.ConfirmReturnDto,
  ) {
    return this.service.confirmReturn(principal, id, body);
  }

  @ApiData(Response.ReceiveReturnResponse, { status: 200 })
  @Post('returns/:id/receive')
  @HttpCode(200)
  @RequirePermissions('returns.receive')
  @ApiOperation({ summary: 'Nhận hàng hoàn', operationId: 'ReturnsController_receiveReturn' })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  receiveReturn(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Dto.ReceiveReturnDto,
  ) {
    return this.service.receiveReturn(principal, id, body);
  }

  @ApiData(Response.RefundReturnResponse, { status: 200 })
  @Post('returns/:id/refund')
  @HttpCode(200)
  @RequirePermissions('returns.refund')
  @ApiOperation({ summary: 'Hoàn tiền', operationId: 'ReturnsController_refundReturn' })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  refundReturn(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Dto.RefundReturnDto,
  ) {
    return this.service.refundReturn(principal, id, body);
  }

  @ApiData(Response.CancelReturnResponse, { status: 200 })
  @Post('returns/:id/cancel')
  @HttpCode(200)
  @RequirePermissions('returns.cancel')
  @ApiOperation({ summary: 'Hủy phiếu hoàn', operationId: 'ReturnsController_cancelReturn' })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  cancelReturn(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Dto.CancelReturnDto,
  ) {
    return this.service.cancelReturn(principal, id, body);
  }

  @ApiData(Response.AddReturnItemResponse, { status: 201 })
  @Post('returns/:id/items')
  @HttpCode(201)
  @RequirePermissions('returns.write')
  @ApiOperation({ summary: 'Thêm dòng hàng hoàn', operationId: 'ReturnsController_addReturnItem' })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  addReturnItem(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Dto.AddReturnItemDto,
  ) {
    return this.service.addReturnItem(principal, id, body);
  }

  @ApiData(Response.GetReturnResponse, { status: 200 })
  @Get('returns/:id')
  @HttpCode(200)
  @RequirePermissions('returns.read')
  @ApiOperation({ summary: 'Chi tiết hoàn hàng', operationId: 'ReturnsController_getReturn' })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  getReturn(@CurrentPrincipal() principal: AuthPrincipal, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.getReturn(principal, id);
  }

  @ApiData(Response.UpdateReturnResponse, { status: 200 })
  @Patch('returns/:id')
  @HttpCode(200)
  @RequirePermissions('returns.write')
  @ApiOperation({ summary: 'Cập nhật phiếu hoàn', operationId: 'ReturnsController_updateReturn' })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  updateReturn(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Dto.UpdateReturnDto,
  ) {
    return this.service.updateReturn(principal, id, body);
  }

  @ApiData(Response.UpdateReturnItemResponse, { status: 200 })
  @Patch('returns/:id/items/:itemId')
  @HttpCode(200)
  @RequirePermissions('returns.write')
  @ApiOperation({
    summary: 'Cập nhật dòng hàng hoàn',
    operationId: 'ReturnsController_updateReturnItem',
  })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  @ApiParam({ name: 'itemId', type: String, format: 'uuid' })
  updateReturnItem(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('itemId', ParseUUIDPipe) itemId: string,
    @Body() body: Dto.UpdateReturnItemDto,
  ) {
    return this.service.updateReturnItem(principal, id, itemId, body);
  }

  @ApiData(Response.RemoveReturnItemResponse, { status: 200 })
  @Delete('returns/:id/items/:itemId')
  @HttpCode(200)
  @RequirePermissions('returns.write')
  @ApiOperation({
    summary: 'Xóa dòng hàng hoàn',
    operationId: 'ReturnsController_removeReturnItem',
  })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  @ApiParam({ name: 'itemId', type: String, format: 'uuid' })
  removeReturnItem(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('itemId', ParseUUIDPipe) itemId: string,
    @Body() body: Dto.RemoveReturnItemDto,
  ) {
    return this.service.removeReturnItem(principal, id, itemId, body);
  }
}
