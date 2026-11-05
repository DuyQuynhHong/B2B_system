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
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiData } from '../../../common/api-response.decorators.js';
import { AuthGuard } from '../../../common/auth.guard.js';
import { EmptyActionDto } from '../../../common/request-validation.js';
import { Roles } from '../../identity/auth/auth.decorators.js';
import { RolesGuard } from '../../identity/common/roles.guard.js';
import type { AuthenticatedRequest } from '../../identity/common/identity.types.js';
import { ReasonDto } from '../shared/sales.dto.js';
import { CreateQuotationDto, QuotationsQueryDto, UpdateQuotationDto } from './quotation.dto.js';
import { QuotationDetailResponseModel, QuotationResponseModel } from './quotation.response.js';
import { QuotationsService } from './quotations.service.js';

@ApiTags('Quotations')
@ApiBearerAuth()
@UseGuards(AuthGuard, RolesGuard)
@Roles('SALES', 'MANAGER', 'ADMIN')
@Controller('quotations')
export class QuotationsController {
  constructor(private readonly quotations: QuotationsService) {}

  @Get()
  @ApiOperation({ summary: 'List quotations by customer, request, status and validity' })
  @ApiData(QuotationResponseModel, { list: true })
  list(@Query() query: QuotationsQueryDto) {
    return this.quotations.list(query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a quotation and its priced item snapshot' })
  @ApiData(QuotationDetailResponseModel)
  get(@Param('id', new ParseUUIDPipe({ version: '4' })) id: string) {
    return this.quotations.get(id);
  }

  @Post()
  @Roles('SALES', 'MANAGER')
  @ApiOperation({ summary: 'Create a draft quotation with server-resolved prices' })
  @ApiData(QuotationDetailResponseModel, { status: 201 })
  create(@Body() dto: CreateQuotationDto, @Req() request: AuthenticatedRequest) {
    return this.quotations.create(dto, request.user.id);
  }

  @Patch(':id')
  @Roles('SALES', 'MANAGER')
  @ApiOperation({ summary: 'Update a draft quotation' })
  @ApiData(QuotationDetailResponseModel)
  update(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() dto: UpdateQuotationDto,
  ) {
    return this.quotations.update(id, dto);
  }

  @Post(':id/send')
  @HttpCode(200)
  @Roles('SALES', 'MANAGER')
  @ApiOperation({ summary: 'Send a quotation and mark its request QUOTED' })
  @ApiData(QuotationDetailResponseModel)
  send(@Param('id', new ParseUUIDPipe({ version: '4' })) id: string, @Body() _dto: EmptyActionDto) {
    return this.quotations.send(id);
  }

  @Post(':id/accept')
  @HttpCode(200)
  @Roles('SALES', 'MANAGER')
  @ApiOperation({ summary: 'Accept a sent quotation within its validity period' })
  @ApiData(QuotationDetailResponseModel)
  accept(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() _dto: EmptyActionDto,
  ) {
    return this.quotations.accept(id);
  }

  @Post(':id/reject')
  @HttpCode(200)
  @Roles('SALES', 'MANAGER')
  @ApiOperation({ summary: 'Reject a sent quotation with a reason' })
  @ApiData(QuotationDetailResponseModel)
  reject(@Param('id', new ParseUUIDPipe({ version: '4' })) id: string, @Body() dto: ReasonDto) {
    return this.quotations.reject(id, dto.reason);
  }

  @Post(':id/cancel')
  @HttpCode(200)
  @Roles('SALES', 'MANAGER')
  @ApiOperation({ summary: 'Cancel a draft or sent quotation' })
  @ApiData(QuotationDetailResponseModel)
  cancel(@Param('id', new ParseUUIDPipe({ version: '4' })) id: string, @Body() dto: ReasonDto) {
    return this.quotations.cancel(id, dto.reason);
  }
}
