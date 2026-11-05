import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiData } from '../../../common/api-response.decorators.js';
import { AuthGuard } from '../../../common/auth.guard.js';
import { Roles } from '../../identity/auth/auth.decorators.js';
import { RolesGuard } from '../../identity/common/roles.guard.js';
import {
  AvailabilityDto,
  InventoryQueryDto,
  InventoryTransactionsQueryDto,
} from './inventory.dto.js';
import {
  AvailabilityResponseModel,
  InventoryResponseModel,
  InventoryTransactionResponseModel,
} from './inventory.response.js';
import { InventoryService } from './inventory.service.js';

@ApiTags('Inventory')
@ApiBearerAuth()
@UseGuards(AuthGuard, RolesGuard)
@Roles('SALES', 'WAREHOUSE', 'PURCHASING', 'MANAGER', 'ADMIN')
@Controller('inventory')
export class InventoryController {
  constructor(private readonly inventory: InventoryService) {}

  @Get()
  @ApiOperation({ summary: 'List stock for the default warehouse, including zero-stock products' })
  @ApiData(InventoryResponseModel, { list: true })
  list(@Query() query: InventoryQueryDto) {
    return this.inventory.list(query);
  }

  @Get(':productId')
  @ApiOperation({ summary: 'Get product stock in the default warehouse' })
  @ApiData(InventoryResponseModel)
  get(@Param('productId', new ParseUUIDPipe({ version: '4' })) id: string) {
    return this.inventory.get(id);
  }

  @Post('check-availability')
  @HttpCode(200)
  @Roles('SALES', 'MANAGER', 'ADMIN')
  @ApiOperation({ summary: 'Check available quantities without reserving stock' })
  @ApiData(AvailabilityResponseModel, { array: true })
  check(@Body() dto: AvailabilityDto) {
    return this.inventory.checkAvailability(dto);
  }
}

@ApiTags('Inventory')
@ApiBearerAuth()
@UseGuards(AuthGuard, RolesGuard)
@Roles('WAREHOUSE', 'MANAGER', 'ADMIN')
@Controller('inventory-transactions')
export class InventoryTransactionsController {
  constructor(private readonly inventory: InventoryService) {}

  @Get()
  @ApiOperation({ summary: 'List inventory transactions in the default warehouse' })
  @ApiData(InventoryTransactionResponseModel, { list: true })
  list(@Query() query: InventoryTransactionsQueryDto) {
    return this.inventory.transactions(query);
  }
}

@ApiTags('Products')
@ApiBearerAuth()
@UseGuards(AuthGuard, RolesGuard)
@Roles('SALES', 'WAREHOUSE', 'PURCHASING', 'MANAGER', 'ADMIN')
@Controller('products')
export class ProductInventoryController {
  constructor(private readonly inventory: InventoryService) {}

  @Get(':id/inventory')
  @ApiOperation({ summary: 'Get product stock in the default warehouse' })
  @ApiData(InventoryResponseModel)
  get(@Param('id', new ParseUUIDPipe({ version: '4' })) id: string) {
    return this.inventory.get(id);
  }
}
