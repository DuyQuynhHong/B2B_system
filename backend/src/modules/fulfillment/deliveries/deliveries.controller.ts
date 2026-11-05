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
import { ReasonDto } from '../../sales/shared/sales.dto.js';
import {
  CreateDeliveryDto,
  DeliverDeliveryDto,
  DeliveriesQueryDto,
  UpdateDeliveryDto,
} from './delivery.dto.js';
import {
  DeliveryDetailResponseModel,
  DeliveryResponseModel,
  ShipDeliveryResponseModel,
} from './delivery.response.js';
import { DeliveriesService } from './deliveries.service.js';

@ApiTags('Deliveries')
@ApiBearerAuth()
@UseGuards(AuthGuard, RolesGuard)
@Roles('SALES', 'WAREHOUSE', 'DELIVERY', 'MANAGER', 'ADMIN')
@Controller('deliveries')
export class DeliveriesController {
  constructor(private readonly deliveries: DeliveriesService) {}

  @Get()
  @ApiOperation({ summary: 'List delivery batches' })
  @ApiData(DeliveryResponseModel, { list: true })
  list(@Query() query: DeliveriesQueryDto) {
    return this.deliveries.list(query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a delivery batch with its items' })
  @ApiData(DeliveryDetailResponseModel)
  get(@Param('id', new ParseUUIDPipe({ version: '4' })) id: string) {
    return this.deliveries.get(id);
  }

  @Patch(':id')
  @Roles('WAREHOUSE', 'SALES', 'MANAGER')
  @ApiOperation({ summary: 'Update a pending delivery batch' })
  @ApiData(DeliveryDetailResponseModel)
  update(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() dto: UpdateDeliveryDto,
  ) {
    return this.deliveries.update(id, dto);
  }

  @Post(':id/prepare')
  @HttpCode(200)
  @Roles('WAREHOUSE')
  @ApiOperation({ summary: 'Prepare a pending delivery batch' })
  @ApiData(DeliveryDetailResponseModel)
  prepare(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() _dto: EmptyActionDto,
  ) {
    return this.deliveries.prepare(id);
  }

  @Post(':id/ship')
  @HttpCode(200)
  @Roles('WAREHOUSE')
  @ApiOperation({ summary: 'Ship fully reserved items and consume stock atomically' })
  @ApiData(ShipDeliveryResponseModel)
  ship(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Req() request: AuthenticatedRequest,
    @Body() _dto: EmptyActionDto,
  ) {
    return this.deliveries.ship(id, request.user.id);
  }

  @Post(':id/deliver')
  @HttpCode(200)
  @Roles('DELIVERY', 'WAREHOUSE')
  @ApiOperation({ summary: 'Record successful handover of a shipped delivery' })
  @ApiData(DeliveryDetailResponseModel)
  deliver(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() dto: DeliverDeliveryDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.deliveries.deliver(id, dto, request.user);
  }

  @Post(':id/fail')
  @HttpCode(200)
  @Roles('DELIVERY', 'WAREHOUSE')
  @ApiOperation({ summary: 'Record failed handover without restoring shipped stock' })
  @ApiData(DeliveryDetailResponseModel)
  fail(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() dto: ReasonDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.deliveries.fail(id, dto.reason, request.user);
  }

  @Post(':id/cancel')
  @HttpCode(200)
  @Roles('WAREHOUSE', 'SALES', 'MANAGER')
  @ApiOperation({ summary: 'Cancel an unshipped delivery and release its reserved stock' })
  @ApiData(DeliveryDetailResponseModel)
  cancel(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() dto: ReasonDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.deliveries.cancel(id, dto.reason, request.user.id);
  }
}

@ApiTags('Deliveries')
@ApiBearerAuth()
@UseGuards(AuthGuard, RolesGuard)
@Roles('WAREHOUSE', 'SALES', 'MANAGER')
@Controller('sales-orders')
export class OrderDeliveriesController {
  constructor(private readonly deliveries: DeliveriesService) {}

  @Post(':salesOrderId/deliveries')
  @ApiOperation({
    summary: 'Create an automatically numbered delivery batch for a confirmed order',
  })
  @ApiData(DeliveryDetailResponseModel, { status: 201 })
  create(
    @Param('salesOrderId', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() dto: CreateDeliveryDto,
  ) {
    return this.deliveries.create(id, dto);
  }
}
