import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthGuard } from '../../../common/auth.guard.js';
import { Roles } from '../../identity/auth/auth.decorators.js';
import { RolesGuard } from '../../identity/common/roles.guard.js';
import { NamedDto, UpdatePositionDto } from '../shared/crm-base.dto.js';
import { CrmListQueryDto } from '../shared/crm-list-query.dto.js';
import { PositionsService } from './positions.service.js';

@ApiTags('Positions')
@ApiBearerAuth()
@UseGuards(AuthGuard, RolesGuard)
@Controller('positions')
export class PositionsController {
  constructor(private readonly service: PositionsService) {}

  @Get()
  @ApiOperation({ summary: 'List positions' })
  list(@Query() query: CrmListQueryDto) {
    return this.service.list(query);
  }

  @Post()
  @Roles('SALES', 'MANAGER', 'ADMIN')
  @ApiOperation({ summary: 'Create a position' })
  create(@Body() dto: NamedDto) {
    return this.service.create(dto);
  }

  @Patch(':id')
  @Roles('SALES', 'MANAGER', 'ADMIN')
  @ApiOperation({ summary: 'Update a position' })
  update(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() dto: UpdatePositionDto,
  ) {
    return this.service.update(id, dto);
  }
}
