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
import { ApiData, ApiErrors, ApiFile } from '../../../common/api-response.decorators.js';
import { CurrentPrincipal, RequirePermissions } from '../../../common/auth.decorators.js';
import type { AuthPrincipal } from '../../identity/auth.types.js';
import * as Dto from './suppliers.dto.js';
import * as Queries from './suppliers.query.dto.js';
import * as Response from './suppliers.response.js';
import { SuppliersService } from './suppliers.service.js';

@ApiTags('Supplier')
@ApiBearerAuth()
@ApiErrors()
@Controller()
export class SuppliersController {
  constructor(private readonly service: SuppliersService) {}

  @ApiFile('text/csv', 'CSV download')
  @Get('suppliers/export')
  @HttpCode(200)
  @RequirePermissions('suppliers.export')
  @ApiOperation({
    summary: 'Xuất nhà cung cấp',
    operationId: 'SuppliersController_exportSuppliers',
  })
  exportSuppliers(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Query() query: Queries.SupplierQueryDto,
  ) {
    return this.service.exportSuppliers(principal, query);
  }

  @ApiData(Response.ListSuppliersResponse, { status: 200, list: true })
  @Get('suppliers')
  @HttpCode(200)
  @RequirePermissions('suppliers.read')
  @ApiOperation({
    summary: 'Danh sách nhà cung cấp',
    operationId: 'SuppliersController_listSuppliers',
  })
  listSuppliers(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Query() query: Queries.SupplierQueryDto,
  ) {
    return this.service.listSuppliers(principal, query);
  }

  @ApiData(Response.CreateSupplierResponse, { status: 201 })
  @Post('suppliers')
  @HttpCode(201)
  @RequirePermissions('suppliers.write')
  @ApiOperation({ summary: 'Tạo nhà cung cấp', operationId: 'SuppliersController_createSupplier' })
  createSupplier(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Body() body: Dto.CreateSupplierDto,
  ) {
    return this.service.createSupplier(principal, body);
  }

  @ApiData(Response.ListSupplierPurchasesResponse, { status: 200, list: true })
  @Get('suppliers/:id/ledger')
  @HttpCode(200)
  @RequirePermissions('suppliers.read')
  @ApiOperation({
    summary: 'Sổ công nợ nhà cung cấp',
    operationId: 'SuppliersController_getSupplierLedger',
  })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  getSupplierLedger(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: Queries.SupplierLedgerQueryDto,
  ) {
    return this.service.getSupplierLedger(principal, id, query);
  }

  @ApiData(Response.GetSupplierResponse, { status: 201 })
  @Post('suppliers/:id/payments')
  @HttpCode(201)
  @RequirePermissions('payments.write')
  @ApiOperation({
    summary: 'Thanh toán công nợ nhà cung cấp',
    operationId: 'SuppliersController_paySupplierDebt',
  })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  paySupplierDebt(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Dto.PaySupplierDebtDto,
  ) {
    return this.service.paySupplierDebt(principal, id, body);
  }

  @ApiData(Response.ListSupplierPurchasesResponse, { status: 200, list: true })
  @Get('suppliers/:id/purchases')
  @HttpCode(200)
  @RequirePermissions('suppliers.read')
  @ApiOperation({
    summary: 'Lịch sử nhập hàng',
    operationId: 'SuppliersController_listSupplierPurchases',
  })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  listSupplierPurchases(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: Queries.PurchaseQueryDto,
  ) {
    return this.service.listSupplierPurchases(principal, id, query);
  }

  @ApiData(Response.GetSupplierSummaryResponse, { status: 200 })
  @Get('suppliers/:id/summary')
  @HttpCode(200)
  @RequirePermissions('suppliers.read')
  @ApiOperation({
    summary: 'Tổng quan nhà cung cấp',
    operationId: 'SuppliersController_getSupplierSummary',
  })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  getSupplierSummary(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.getSupplierSummary(principal, id);
  }

  @ApiData(Response.UpdateSupplierStatusResponse, { status: 200 })
  @Patch('suppliers/:id/status')
  @HttpCode(200)
  @RequirePermissions('suppliers.status')
  @ApiOperation({
    summary: 'Đổi trạng thái nhà cung cấp',
    operationId: 'SuppliersController_updateSupplierStatus',
  })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  updateSupplierStatus(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Dto.UpdateSupplierStatusDto,
  ) {
    return this.service.updateSupplierStatus(principal, id, body);
  }

  @ApiData(Response.GetSupplierResponse, { status: 200 })
  @Get('suppliers/:id')
  @HttpCode(200)
  @RequirePermissions('suppliers.read')
  @ApiOperation({
    summary: 'Chi tiết nhà cung cấp',
    operationId: 'SuppliersController_getSupplier',
  })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  getSupplier(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.getSupplier(principal, id);
  }

  @ApiData(Response.UpdateSupplierResponse, { status: 200 })
  @Patch('suppliers/:id')
  @HttpCode(200)
  @RequirePermissions('suppliers.write')
  @ApiOperation({
    summary: 'Cập nhật nhà cung cấp',
    operationId: 'SuppliersController_updateSupplier',
  })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  updateSupplier(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Dto.UpdateSupplierDto,
  ) {
    return this.service.updateSupplier(principal, id, body);
  }
}
