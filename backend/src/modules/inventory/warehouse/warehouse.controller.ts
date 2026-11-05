import { Body, Controller, Get, Patch, UseGuards } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiConflictResponse,
  ApiForbiddenResponse,
  ApiOkResponse,
  ApiOperation,
  ApiServiceUnavailableResponse,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { AuthGuard } from '../../../common/auth.guard.js';
import { Roles } from '../../identity/auth/auth.decorators.js';
import { RolesGuard } from '../../identity/common/roles.guard.js';
import { UpdateWarehouseDto } from './dto/update-warehouse.dto.js';
import { WarehouseDataResponseModel } from './warehouse-response.model.js';
import { WarehouseService } from './warehouse.service.js';

@ApiTags('Warehouse')
@ApiBearerAuth()
@Controller('warehouse')
@UseGuards(AuthGuard, RolesGuard)
@ApiUnauthorizedResponse({ description: 'Authentication or session is invalid' })
@ApiForbiddenResponse({ description: 'Account is unavailable or role is not allowed' })
@ApiConflictResponse({
  description: 'Warehouse configuration is ambiguous or conflicts with the update',
})
@ApiServiceUnavailableResponse({ description: 'Default warehouse has not been configured' })
export class WarehouseController {
  constructor(private readonly warehouse: WarehouseService) {}

  @Get()
  @ApiOperation({ summary: 'Get the configured default warehouse' })
  @ApiOkResponse({ type: WarehouseDataResponseModel })
  get() {
    return this.warehouse.get();
  }

  @Patch()
  @Roles('MANAGER', 'ADMIN')
  @ApiOperation({ summary: 'Update the configured default warehouse' })
  @ApiOkResponse({ type: WarehouseDataResponseModel })
  update(@Body() dto: UpdateWarehouseDto) {
    return this.warehouse.update(dto);
  }
}
