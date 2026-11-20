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
import { CurrentPrincipal, RequirePermissions } from '../../../common/auth.decorators.js';
import type { AuthPrincipal } from '../../identity/auth.types.js';
import * as Dto from './pos.dto.js';
import * as Queries from './pos.query.dto.js';
import { PosService } from './pos.service.js';

@ApiTags('POS')
@ApiBearerAuth()
@Controller()
export class PosController {
  constructor(private readonly service: PosService) {}

  @Get('pos/products/search')
  @HttpCode(200)
  @RequirePermissions('pos.read')
  @ApiOperation({ summary: 'Tìm hàng hóa POS', operationId: 'PosController_searchPosProducts' })
  searchPosProducts(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Query() query: Queries.ProductQueryDto,
  ) {
    return this.service.searchPosProducts(principal, query);
  }

  @Get('pos/orders/drafts')
  @HttpCode(200)
  @RequirePermissions('pos.read')
  @ApiOperation({
    summary: 'Danh sách đơn nháp đang mở',
    operationId: 'PosController_listPosDrafts',
  })
  listPosDrafts(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Query() query: Queries.OrderQueryDto,
  ) {
    return this.service.listPosDrafts(principal, query);
  }

  @Get('pos/context')
  @HttpCode(200)
  @RequirePermissions('pos.read')
  @ApiOperation({
    summary: 'Lấy ngữ cảnh bán tại quầy',
    operationId: 'PosController_getPosContext',
  })
  getPosContext(@CurrentPrincipal() principal: AuthPrincipal) {
    return this.service.getPosContext(principal);
  }

  @Post('pos/orders')
  @HttpCode(201)
  @RequirePermissions('pos.write')
  @ApiOperation({
    summary: 'Mở đơn nháp / tab bán hàng',
    operationId: 'PosController_createPosOrder',
  })
  createPosOrder(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Body() body: Dto.CreatePosOrderDto,
  ) {
    return this.service.createPosOrder(principal, body);
  }

  @Post('pos/orders/:id/promotion')
  @HttpCode(200)
  @RequirePermissions('pos.promotion')
  @ApiOperation({ summary: 'Gắn khuyến mãi', operationId: 'PosController_applyPosPromotion' })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  applyPosPromotion(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Dto.ApplyPosPromotionDto,
  ) {
    return this.service.applyPosPromotion(principal, id, body);
  }

  @Delete('pos/orders/:id/promotion')
  @HttpCode(200)
  @RequirePermissions('pos.promotion')
  @ApiOperation({ summary: 'Bỏ khuyến mãi', operationId: 'PosController_removePosPromotion' })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  removePosPromotion(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Dto.RemovePosPromotionDto,
  ) {
    return this.service.removePosPromotion(principal, id, body);
  }

  @Post('pos/orders/:id/calculate')
  @HttpCode(200)
  @RequirePermissions('pos.calculate')
  @ApiOperation({ summary: 'Tính lại đơn POS', operationId: 'PosController_calculatePosOrder' })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  calculatePosOrder(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Dto.CalculatePosOrderDto,
  ) {
    return this.service.calculatePosOrder(principal, id, body);
  }

  @Patch('pos/orders/:id/location')
  @HttpCode(200)
  @RequirePermissions('pos.write')
  @ApiOperation({
    summary: 'Chọn nơi bán / kho xuất',
    operationId: 'PosController_changePosLocation',
  })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  changePosLocation(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Dto.ChangePosLocationDto,
  ) {
    return this.service.changePosLocation(principal, id, body);
  }

  @Patch('pos/orders/:id/customer')
  @HttpCode(200)
  @RequirePermissions('pos.write')
  @ApiOperation({ summary: 'Chọn khách hàng', operationId: 'PosController_setPosCustomer' })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  setPosCustomer(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Dto.SetPosCustomerDto,
  ) {
    return this.service.setPosCustomer(principal, id, body);
  }

  @Patch('pos/orders/:id/discount')
  @HttpCode(200)
  @RequirePermissions('pos.discount')
  @ApiOperation({ summary: 'Giảm giá toàn đơn', operationId: 'PosController_setPosDiscount' })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  setPosDiscount(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Dto.SetPosDiscountDto,
  ) {
    return this.service.setPosDiscount(principal, id, body);
  }

  @Post('pos/orders/:id/cancel')
  @HttpCode(200)
  @RequirePermissions('pos.cancel')
  @ApiOperation({ summary: 'Hủy đơn nháp', operationId: 'PosController_cancelPosOrder' })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  cancelPosOrder(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Dto.CancelPosOrderDto,
  ) {
    return this.service.cancelPosOrder(principal, id, body);
  }

  @Post('pos/orders/:id/items')
  @HttpCode(201)
  @RequirePermissions('pos.write')
  @ApiOperation({ summary: 'Thêm hàng vào giỏ', operationId: 'PosController_addPosItem' })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  addPosItem(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Dto.AddPosItemDto,
  ) {
    return this.service.addPosItem(principal, id, body);
  }

  @Post('pos/orders/:id/pay')
  @HttpCode(200)
  @RequirePermissions('pos.pay')
  @ApiOperation({ summary: 'Thanh toán POS', operationId: 'PosController_payPosOrder' })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  payPosOrder(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Dto.PayPosOrderDto,
  ) {
    return this.service.payPosOrder(principal, id, body);
  }

  @Get('pos/orders/:id')
  @HttpCode(200)
  @RequirePermissions('pos.read')
  @ApiOperation({ summary: 'Chi tiết đơn POS', operationId: 'PosController_getPosOrder' })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  getPosOrder(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.getPosOrder(principal, id);
  }

  @Patch('pos/orders/:id/items/:itemId')
  @HttpCode(200)
  @RequirePermissions('pos.write')
  @ApiOperation({
    summary: 'Cập nhật số lượng/giảm giá dòng',
    operationId: 'PosController_updatePosItem',
  })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  @ApiParam({ name: 'itemId', type: String, format: 'uuid' })
  updatePosItem(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('itemId', ParseUUIDPipe) itemId: string,
    @Body() body: Dto.UpdatePosItemDto,
  ) {
    return this.service.updatePosItem(principal, id, itemId, body);
  }

  @Delete('pos/orders/:id/items/:itemId')
  @HttpCode(200)
  @RequirePermissions('pos.write')
  @ApiOperation({ summary: 'Xóa hàng khỏi giỏ', operationId: 'PosController_removePosItem' })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  @ApiParam({ name: 'itemId', type: String, format: 'uuid' })
  removePosItem(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('itemId', ParseUUIDPipe) itemId: string,
    @Body() body: Dto.RemovePosItemDto,
  ) {
    return this.service.removePosItem(principal, id, itemId, body);
  }
}
