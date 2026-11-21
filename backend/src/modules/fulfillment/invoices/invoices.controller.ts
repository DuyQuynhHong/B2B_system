import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { ApiData, ApiErrors, ApiFile } from '../../../common/api-response.decorators.js';
import { CurrentPrincipal, RequirePermissions } from '../../../common/auth.decorators.js';
import type { AuthPrincipal } from '../../identity/auth.types.js';
import * as Dto from './invoices.dto.js';
import * as Queries from './invoices.query.dto.js';
import * as Response from './invoices.response.js';
import { InvoicesService } from './invoices.service.js';

@ApiTags('Invoice')
@ApiBearerAuth()
@ApiErrors()
@Controller()
export class InvoicesController {
  constructor(private readonly service: InvoicesService) {}

  @ApiFile('text/csv', 'CSV download')
  @Get('invoices/export')
  @HttpCode(200)
  @RequirePermissions('invoices.export')
  @ApiOperation({
    summary: 'Xuất danh sách hóa đơn',
    operationId: 'InvoicesController_exportInvoices',
  })
  exportInvoices(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Query() query: Queries.InvoiceQueryDto,
  ) {
    return this.service.exportInvoices(principal, query);
  }

  @ApiData(Response.ListInvoicesResponse, { status: 200, list: true })
  @Get('invoices')
  @HttpCode(200)
  @RequirePermissions('invoices.read')
  @ApiOperation({ summary: 'Danh sách hóa đơn', operationId: 'InvoicesController_listInvoices' })
  listInvoices(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Query() query: Queries.InvoiceQueryDto,
  ) {
    return this.service.listInvoices(principal, query);
  }

  @ApiData(Response.CreateOrderInvoiceResponse, { status: 201 })
  @Post('orders/:orderId/invoice')
  @HttpCode(201)
  @RequirePermissions('invoices.write')
  @ApiOperation({
    summary: 'Tạo hóa đơn từ đơn',
    operationId: 'InvoicesController_createOrderInvoice',
  })
  @ApiParam({ name: 'orderId', type: String, format: 'uuid' })
  createOrderInvoice(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('orderId', ParseUUIDPipe) orderId: string,
    @Body() body: Dto.CreateOrderInvoiceDto,
  ) {
    return this.service.createOrderInvoice(principal, orderId, body);
  }

  @ApiData(Response.CancelInvoiceResponse, { status: 200 })
  @Post('invoices/:id/cancel')
  @HttpCode(200)
  @RequirePermissions('invoices.cancel')
  @ApiOperation({ summary: 'Hủy hóa đơn', operationId: 'InvoicesController_cancelInvoice' })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  cancelInvoice(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Dto.CancelInvoiceDto,
  ) {
    return this.service.cancelInvoice(principal, id, body);
  }

  @ApiData(Response.IssueInvoiceResponse, { status: 200 })
  @Post('invoices/:id/issue')
  @HttpCode(200)
  @RequirePermissions('invoices.issue')
  @ApiOperation({ summary: 'Phát hành hóa đơn', operationId: 'InvoicesController_issueInvoice' })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  issueInvoice(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Dto.IssueInvoiceDto,
  ) {
    return this.service.issueInvoice(principal, id, body);
  }

  @ApiFile('text/html', 'Printable invoice HTML')
  @Get('invoices/:id/print')
  @HttpCode(200)
  @RequirePermissions('invoices.read')
  @ApiOperation({ summary: 'In/xuất hóa đơn', operationId: 'InvoicesController_printInvoice' })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  printInvoice(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.printInvoice(principal, id);
  }

  @ApiData(Response.GetInvoiceResponse, { status: 200 })
  @Get('invoices/:id')
  @HttpCode(200)
  @RequirePermissions('invoices.read')
  @ApiOperation({ summary: 'Chi tiết hóa đơn', operationId: 'InvoicesController_getInvoice' })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  getInvoice(@CurrentPrincipal() principal: AuthPrincipal, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.getInvoice(principal, id);
  }
}
