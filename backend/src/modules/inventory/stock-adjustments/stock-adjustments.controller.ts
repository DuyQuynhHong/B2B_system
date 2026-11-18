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
import { DocumentReasonDto, OptionalDocumentReasonDto } from '../../../common/document-query.js';
import { Roles } from '../../identity/auth/auth.decorators.js';
import { RolesGuard } from '../../identity/common/roles.guard.js';
import type { AuthenticatedRequest } from '../../identity/common/identity.types.js';
import { StockAdjustmentsService } from './stock-adjustments.service.js';
import {
  CreateStockAdjustmentDto,
  UpdateStockAdjustmentDto,
  StockAdjustmentsQueryDto,
} from './stock-adjustment.dto.js';
import {
  StockAdjustmentResponseModel,
  StockAdjustmentDetailModel,
  SubmitStockAdjustmentModel,
  PostStockAdjustmentModel,
} from './stock-adjustment.response.js';

@ApiTags('stock-adjustments')
@ApiBearerAuth()
@UseGuards(AuthGuard, RolesGuard)
@Roles('WAREHOUSE', 'MANAGER', 'ADMIN')
@Controller('stock-adjustments')
export class StockAdjustmentsController {
  constructor(private readonly service: StockAdjustmentsService) {}

  @Get()
  @ApiOperation({ summary: 'List stock adjustments' })
  @ApiData(StockAdjustmentResponseModel, { list: true })
  list(@Query() query: StockAdjustmentsQueryDto) {
    return this.service.list(query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get counted stock and differences' })
  @ApiData(StockAdjustmentDetailModel)
  get(@Param('id', new ParseUUIDPipe({ version: '4' })) id: string) {
    return this.service.get(id);
  }

  @Post()
  @Roles('WAREHOUSE')
  @ApiOperation({ summary: 'Create a counted stock snapshot' })
  @ApiData(StockAdjustmentDetailModel, { status: 201 })
  create(@Body() dto: CreateStockAdjustmentDto, @Req() request: AuthenticatedRequest) {
    return this.service.create(dto, request.user.id);
  }

  @Patch(':id')
  @Roles('WAREHOUSE')
  @ApiOperation({ summary: 'Edit a draft stock count' })
  @ApiData(StockAdjustmentDetailModel)
  update(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() dto: UpdateStockAdjustmentDto,
  ) {
    return this.service.update(id, dto);
  }

  @Post(':id/submit-approval')
  @HttpCode(200)
  @Roles('WAREHOUSE')
  @ApiOperation({ summary: 'Submit a stock count for approval' })
  @ApiData(SubmitStockAdjustmentModel)
  submit(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() dto: OptionalDocumentReasonDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.service.submit(id, dto.reason, request.user.id);
  }

  @Post(':id/post')
  @HttpCode(200)
  @Roles('WAREHOUSE', 'MANAGER')
  @ApiOperation({ summary: 'Post an approved count and stock ledger atomically' })
  @ApiData(PostStockAdjustmentModel)
  post(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() _dto: EmptyActionDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.service.post(id, request.user.id);
  }

  @Post(':id/cancel')
  @HttpCode(200)
  @Roles('WAREHOUSE', 'MANAGER')
  @ApiOperation({ summary: 'Cancel an unposted stock count' })
  @ApiData(StockAdjustmentDetailModel)
  cancel(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() dto: DocumentReasonDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.service.cancel(id, dto.reason, request.user.id);
  }
}
