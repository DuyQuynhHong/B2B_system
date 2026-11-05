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
import { Roles } from '../../identity/auth/auth.decorators.js';
import { RolesGuard } from '../../identity/common/roles.guard.js';
import {
  ApproveSaleRequestDto,
  CreateSaleRequestDto,
  SaleRequestReasonDto,
  SaleRequestsQueryDto,
  UpdateSaleRequestDto,
} from './sale-request.dto.js';
import {
  SaleRequestDetailResponseModel,
  SaleRequestResponseModel,
} from './sale-request.response.js';
import { SaleRequestsService } from './sale-requests.service.js';

@ApiTags('Sale requests')
@ApiBearerAuth()
@UseGuards(AuthGuard, RolesGuard)
@Roles('SALES', 'MANAGER', 'ADMIN')
@Controller('sale-requests')
export class SaleRequestsController {
  constructor(private readonly requests: SaleRequestsService) {}

  @Get()
  @ApiOperation({ summary: 'List customer purchase requests' })
  @ApiData(SaleRequestResponseModel, { list: true })
  list(@Query() query: SaleRequestsQueryDto) {
    return this.requests.list(query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a sale request with contact, customer and items' })
  @ApiData(SaleRequestDetailResponseModel)
  get(@Param('id', new ParseUUIDPipe({ version: '4' })) id: string) {
    return this.requests.get(id);
  }

  @Post()
  @ApiOperation({ summary: 'Create a draft customer purchase request' })
  @ApiData(SaleRequestDetailResponseModel, { status: 201 })
  create(@Body() dto: CreateSaleRequestDto) {
    return this.requests.create(dto);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Edit a draft sale request; provided items replace draft lines' })
  @ApiData(SaleRequestDetailResponseModel)
  update(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() dto: UpdateSaleRequestDto,
  ) {
    return this.requests.update(id, dto);
  }

  @Post(':id/submit')
  @HttpCode(200)
  @Roles('SALES')
  @ApiOperation({ summary: 'Submit a draft sale request' })
  @ApiData(SaleRequestDetailResponseModel)
  submit(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() _dto: EmptyActionDto,
  ) {
    return this.requests.submit(id);
  }

  @Post(':id/approve')
  @HttpCode(200)
  @Roles('SALES', 'MANAGER')
  @ApiOperation({ summary: 'Approve a submitted or quoted sale request' })
  @ApiData(SaleRequestDetailResponseModel)
  approve(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() dto: ApproveSaleRequestDto,
  ) {
    return this.requests.approve(id, dto);
  }

  @Post(':id/reject')
  @HttpCode(200)
  @Roles('SALES', 'MANAGER')
  @ApiOperation({
    summary: 'Reject a submitted or quoted request without active downstream documents',
  })
  @ApiData(SaleRequestDetailResponseModel)
  reject(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() dto: SaleRequestReasonDto,
  ) {
    return this.requests.reject(id, dto);
  }

  @Post(':id/cancel')
  @HttpCode(200)
  @Roles('SALES', 'MANAGER')
  @ApiOperation({ summary: 'Cancel a request without active downstream documents' })
  @ApiData(SaleRequestDetailResponseModel)
  cancel(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() dto: SaleRequestReasonDto,
  ) {
    return this.requests.cancel(id, dto);
  }
}
