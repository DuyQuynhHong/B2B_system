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
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiData } from '../../../common/api-response.decorators.js';
import { AuthGuard } from '../../../common/auth.guard.js';
import { EmptyActionDto } from '../../../common/request-validation.js';
import { DocumentReasonDto } from '../../../common/document-query.js';
import { Roles } from '../../identity/auth/auth.decorators.js';
import { RolesGuard } from '../../identity/common/roles.guard.js';
import { InvoicesService } from './invoices.service.js';
import { InvoicesQueryDto, UpdateInvoiceDto, CreateInvoiceDto } from './invoice.dto.js';
import { InvoiceResponseModel, InvoiceDetailModel } from './invoice.response.js';

@ApiTags('invoices')
@ApiBearerAuth()
@UseGuards(AuthGuard, RolesGuard)
@Roles('ACCOUNTANT', 'SALES', 'MANAGER', 'ADMIN')
@Controller('invoices')
export class InvoicesController {
  constructor(private readonly service: InvoicesService) {}

  @Get()
  @ApiOperation({ summary: 'List delivery invoices' })
  @ApiData(InvoiceResponseModel, { list: true })
  list(@Query() query: InvoicesQueryDto) {
    return this.service.list(query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get invoice and traced delivery lines' })
  @ApiData(InvoiceDetailModel)
  get(@Param('id', new ParseUUIDPipe({ version: '4' })) id: string) {
    return this.service.get(id);
  }

  @Patch(':id')
  @Roles('ACCOUNTANT', 'MANAGER')
  @ApiOperation({ summary: 'Edit draft invoice dates only' })
  @ApiData(InvoiceDetailModel)
  update(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() dto: UpdateInvoiceDto,
  ) {
    return this.service.update(id, dto);
  }

  @Post(':id/issue')
  @HttpCode(200)
  @Roles('ACCOUNTANT', 'MANAGER')
  @ApiOperation({ summary: 'Issue a draft invoice after reconciling totals' })
  @ApiData(InvoiceDetailModel)
  issue(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() _dto: EmptyActionDto,
  ) {
    return this.service.issue(id);
  }

  @Post(':id/void')
  @HttpCode(200)
  @Roles('ACCOUNTANT', 'MANAGER')
  @ApiOperation({ summary: 'Void an invoice without payments and retain its audit history' })
  @ApiData(InvoiceDetailModel)
  void(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() dto: DocumentReasonDto,
  ) {
    return this.service.void(id, dto.reason);
  }
}

@ApiTags('invoices')
@ApiBearerAuth()
@UseGuards(AuthGuard, RolesGuard)
@Roles('ACCOUNTANT', 'MANAGER')
@Controller('deliveries')
export class DeliveryInvoicesController {
  constructor(private readonly service: InvoicesService) {}

  @Post(':deliveryId/invoices')
  @ApiOperation({ summary: 'Create an invoice from a delivered batch with server-derived prices' })
  @ApiData(InvoiceDetailModel, { status: 201 })
  create(
    @Param('deliveryId', new ParseUUIDPipe({ version: '4' })) deliveryId: string,
    @Body() dto: CreateInvoiceDto,
  ) {
    return this.service.create(deliveryId, dto);
  }
}
