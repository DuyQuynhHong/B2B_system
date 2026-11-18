import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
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
import { SaleReturnsService } from './sale-returns.service.js';
import { CreateSaleReturnDto, SaleReturnsQueryDto } from './sale-return.dto.js';
import {
  SaleReturnResponseModel,
  SaleReturnDetailModel,
  SubmitSaleReturnModel,
  ReceiveSaleReturnModel,
} from './sale-return.response.js';

@ApiTags('sale-returns')
@ApiBearerAuth()
@UseGuards(AuthGuard, RolesGuard)
@Roles('SALES', 'WAREHOUSE', 'MANAGER', 'ADMIN')
@Controller('sale-returns')
export class SaleReturnsController {
  constructor(private readonly service: SaleReturnsService) {}

  @Get()
  @ApiOperation({ summary: 'List sale returns' })
  @ApiData(SaleReturnResponseModel, { list: true })
  list(@Query() query: SaleReturnsQueryDto) {
    return this.service.list(query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get return details' })
  @ApiData(SaleReturnDetailModel)
  get(@Param('id', new ParseUUIDPipe({ version: '4' })) id: string) {
    return this.service.get(id);
  }

  @Post()
  @Roles('SALES', 'MANAGER')
  @ApiOperation({ summary: 'Request return of successfully delivered goods' })
  @ApiData(SaleReturnDetailModel, { status: 201 })
  create(@Body() dto: CreateSaleReturnDto, @Req() request: AuthenticatedRequest) {
    return this.service.create(dto, request.user.id);
  }

  @Post(':id/submit-approval')
  @HttpCode(200)
  @Roles('SALES')
  @ApiOperation({ summary: 'Submit a return for approval' })
  @ApiData(SubmitSaleReturnModel)
  submit(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() dto: OptionalDocumentReasonDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.service.submit(id, dto.reason, request.user.id);
  }

  @Post(':id/receive')
  @HttpCode(200)
  @Roles('WAREHOUSE')
  @ApiOperation({ summary: 'Receive every approved item and restock resalable goods only' })
  @ApiData(ReceiveSaleReturnModel)
  receive(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() _dto: EmptyActionDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.service.receive(id, request.user.id);
  }

  @Post(':id/complete')
  @HttpCode(200)
  @Roles('SALES', 'MANAGER')
  @ApiOperation({ summary: 'Complete a received return' })
  @ApiData(SaleReturnDetailModel)
  complete(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() _dto: EmptyActionDto,
  ) {
    return this.service.complete(id);
  }

  @Post(':id/cancel')
  @HttpCode(200)
  @Roles('SALES', 'MANAGER')
  @ApiOperation({ summary: 'Cancel a return before goods are received' })
  @ApiData(SaleReturnDetailModel)
  cancel(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() dto: DocumentReasonDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.service.cancel(id, dto.reason, request.user.id);
  }
}
