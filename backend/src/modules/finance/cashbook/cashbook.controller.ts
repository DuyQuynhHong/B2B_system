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
import * as Dto from './cashbook.dto.js';
import * as Queries from './cashbook.query.dto.js';
import * as Response from './cashbook.response.js';
import { CashbookService } from './cashbook.service.js';

@ApiTags('Cashbook')
@ApiBearerAuth()
@ApiErrors()
@Controller()
export class CashbookController {
  constructor(private readonly service: CashbookService) {}

  @ApiData(Response.GetCashbookSummaryResponse, { status: 200 })
  @Get('cashbook/summary')
  @HttpCode(200)
  @RequirePermissions('cashbook.read')
  @ApiOperation({
    summary: 'Tổng hợp thu chi',
    operationId: 'CashbookController_getCashbookSummary',
  })
  getCashbookSummary(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Query() query: Queries.CashbookEntryQueryDto,
  ) {
    return this.service.getCashbookSummary(principal, query);
  }

  @ApiData(Response.CreateCashExpenseResponse, { status: 201 })
  @Post('cashbook/expense')
  @HttpCode(201)
  @RequirePermissions('cashbook.write')
  @ApiOperation({ summary: 'Tạo phiếu chi', operationId: 'CashbookController_createCashExpense' })
  createCashExpense(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Body() body: Dto.CreateCashExpenseDto,
  ) {
    return this.service.createCashExpense(principal, body);
  }

  @ApiData(Response.CreateCashIncomeResponse, { status: 201 })
  @Post('cashbook/income')
  @HttpCode(201)
  @RequirePermissions('cashbook.write')
  @ApiOperation({ summary: 'Tạo phiếu thu', operationId: 'CashbookController_createCashIncome' })
  createCashIncome(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Body() body: Dto.CreateCashIncomeDto,
  ) {
    return this.service.createCashIncome(principal, body);
  }

  @ApiFile('text/csv', 'CSV download')
  @Get('cashbook/export')
  @HttpCode(200)
  @RequirePermissions('cashbook.export')
  @ApiOperation({ summary: 'Xuất sổ thu chi', operationId: 'CashbookController_exportCashbook' })
  exportCashbook(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Query() query: Queries.CashbookEntryQueryDto,
  ) {
    return this.service.exportCashbook(principal, query);
  }

  @ApiData(Response.ListCashbookResponse, { status: 200, list: true })
  @Get('cashbook')
  @HttpCode(200)
  @RequirePermissions('cashbook.read')
  @ApiOperation({ summary: 'Sổ thu chi', operationId: 'CashbookController_listCashbook' })
  listCashbook(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Query() query: Queries.CashbookEntryQueryDto,
  ) {
    return this.service.listCashbook(principal, query);
  }

  @ApiData(Response.CancelCashbookEntryResponse, { status: 200 })
  @Post('cashbook/:id/cancel')
  @HttpCode(200)
  @RequirePermissions('cashbook.cancel')
  @ApiOperation({
    summary: 'Hủy phiếu thu/chi',
    operationId: 'CashbookController_cancelCashbookEntry',
  })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  cancelCashbookEntry(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Dto.CancelCashbookEntryDto,
  ) {
    return this.service.cancelCashbookEntry(principal, id, body);
  }

  @ApiData(Response.GetCashbookEntryResponse, { status: 200 })
  @Get('cashbook/:id')
  @HttpCode(200)
  @RequirePermissions('cashbook.read')
  @ApiOperation({
    summary: 'Chi tiết phiếu thu/chi',
    operationId: 'CashbookController_getCashbookEntry',
  })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  getCashbookEntry(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.getCashbookEntry(principal, id);
  }

  @ApiData(Response.UpdateCashbookEntryResponse, { status: 200 })
  @Patch('cashbook/:id')
  @HttpCode(200)
  @RequirePermissions('cashbook.write')
  @ApiOperation({
    summary: 'Cập nhật phiếu thu/chi',
    operationId: 'CashbookController_updateCashbookEntry',
  })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  updateCashbookEntry(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Dto.UpdateCashbookEntryDto,
  ) {
    return this.service.updateCashbookEntry(principal, id, body);
  }
}
