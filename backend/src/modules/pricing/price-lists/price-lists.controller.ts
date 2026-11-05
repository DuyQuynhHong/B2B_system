import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthGuard } from '../../../common/auth.guard.js';
import { Roles } from '../../identity/auth/auth.decorators.js';
import { RolesGuard } from '../../identity/common/roles.guard.js';
import {
  CreatePriceListDto,
  ListPriceListsQueryDto,
  PriceListStatusDto,
  ReplacePriceListItemsDto,
  UpdatePriceListDto,
} from './price-list.dto.js';
import { PriceListsService } from './price-lists.service.js';

@ApiTags('Price lists')
@ApiBearerAuth()
@UseGuards(AuthGuard, RolesGuard)
@Roles('SALES', 'MANAGER', 'ADMIN')
@Controller('price-lists')
export class PriceListsController {
  constructor(private readonly service: PriceListsService) {}

  @Get()
  @ApiOperation({ summary: 'List price lists' })
  list(@Query() query: ListPriceListsQueryDto) {
    return this.service.list(query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get price list details' })
  get(@Param('id', new ParseUUIDPipe({ version: '4' })) id: string) {
    return this.service.get(id);
  }

  @Post()
  @ApiOperation({ summary: 'Create a price list' })
  create(@Body() dto: CreatePriceListDto) {
    return this.service.create(dto);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update a price list' })
  update(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() dto: UpdatePriceListDto,
  ) {
    return this.service.update(id, dto);
  }

  @Put(':id/items')
  @ApiOperation({ summary: 'Replace all price list items' })
  replaceItems(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() dto: ReplacePriceListItemsDto,
  ) {
    return this.service.replaceItems(id, dto);
  }

  @Patch(':id/status')
  @Roles('MANAGER', 'ADMIN')
  @ApiOperation({ summary: 'Change price list status' })
  setStatus(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() dto: PriceListStatusDto,
  ) {
    return this.service.setStatus(id, dto.status);
  }
}
