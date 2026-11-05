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
import { CreateCustomerGroupDto, UpdateCustomerGroupDto } from '../shared/crm-base.dto.js';
import { CrmListQueryDto } from '../shared/crm-list-query.dto.js';
import { CustomerGroupsService } from './customer-groups.service.js';

@ApiTags('Customer groups')
@ApiBearerAuth()
@UseGuards(AuthGuard, RolesGuard)
@Roles('SALES', 'MANAGER', 'ADMIN')
@Controller('customer-groups')
export class CustomerGroupsController {
  constructor(private readonly service: CustomerGroupsService) {}

  @Get()
  @ApiOperation({ summary: 'List customer groups' })
  list(@Query() query: CrmListQueryDto) {
    return this.service.list(query);
  }

  @Post()
  @ApiOperation({ summary: 'Create a customer group' })
  create(@Body() dto: CreateCustomerGroupDto) {
    return this.service.create(dto);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update a customer group' })
  update(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() dto: UpdateCustomerGroupDto,
  ) {
    return this.service.update(id, dto);
  }
}
