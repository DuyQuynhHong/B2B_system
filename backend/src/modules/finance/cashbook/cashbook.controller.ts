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
import { CurrentPrincipal, RequirePermissions } from '../../../common/auth.decorators.js';
import type { AuthPrincipal } from '../../identity/auth.types.js';
import * as Dto from './cashbook.dto.js';
import * as Queries from './cashbook.query.dto.js';
import { CashbookService } from './cashbook.service.js';

@ApiTags('Cashbook')
@ApiBearerAuth()
@Controller()
export class CashbookController {
  constructor(private readonly service: CashbookService) {}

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
