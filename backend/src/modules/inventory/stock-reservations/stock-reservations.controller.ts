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
import { Roles } from '../../identity/auth/auth.decorators.js';
import { RolesGuard } from '../../identity/common/roles.guard.js';
import type { AuthenticatedRequest } from '../../identity/common/identity.types.js';
import { ReasonDto } from '../../sales/shared/sales.dto.js';
import { ReservationsQueryDto } from './stock-reservation.dto.js';
import { StockReservationResponseModel } from './stock-reservation.response.js';
import { StockReservationsService } from './stock-reservations.service.js';

@ApiTags('Stock reservations')
@ApiBearerAuth()
@UseGuards(AuthGuard, RolesGuard)
@Roles('SALES', 'WAREHOUSE', 'MANAGER', 'ADMIN')
@Controller('stock-reservations')
export class StockReservationsController {
  constructor(private readonly reservations: StockReservationsService) {}

  @Get()
  @ApiOperation({ summary: 'List stock reservations' })
  @ApiData(StockReservationResponseModel, { list: true })
  list(@Query() query: ReservationsQueryDto) {
    return this.reservations.list(query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a stock reservation' })
  @ApiData(StockReservationResponseModel)
  get(@Param('id', new ParseUUIDPipe({ version: '4' })) id: string) {
    return this.reservations.get(id);
  }

  @Post(':id/release')
  @HttpCode(200)
  @Roles('SALES', 'WAREHOUSE', 'MANAGER')
  @ApiOperation({ summary: 'Release an entire active reservation atomically' })
  @ApiData(StockReservationResponseModel)
  release(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() dto: ReasonDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.reservations.release(id, dto.reason, request.user.id);
  }
}
