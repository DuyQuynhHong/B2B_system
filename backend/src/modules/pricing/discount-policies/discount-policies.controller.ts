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
import {
  CreateDiscountPolicyDto,
  DiscountPolicyStatusDto,
  ListDiscountPoliciesQueryDto,
  UpdateDiscountPolicyDto,
} from './discount-policy.dto.js';
import { DiscountPoliciesService } from './discount-policies.service.js';

@ApiTags('Discount policies')
@ApiBearerAuth()
@UseGuards(AuthGuard, RolesGuard)
@Roles('SALES', 'MANAGER', 'ADMIN')
@Controller('discount-policies')
export class DiscountPoliciesController {
  constructor(private readonly service: DiscountPoliciesService) {}

  @Get()
  @ApiOperation({ summary: 'List discount policies' })
  list(@Query() query: ListDiscountPoliciesQueryDto) {
    return this.service.list(query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get discount policy details' })
  get(@Param('id', new ParseUUIDPipe({ version: '4' })) id: string) {
    return this.service.get(id);
  }

  @Post()
  @ApiOperation({ summary: 'Create a discount policy' })
  create(@Body() dto: CreateDiscountPolicyDto) {
    return this.service.create(dto);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update a discount policy' })
  update(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() dto: UpdateDiscountPolicyDto,
  ) {
    return this.service.update(id, dto);
  }

  @Patch(':id/status')
  @Roles('MANAGER', 'ADMIN')
  @ApiOperation({ summary: 'Change discount policy status' })
  setStatus(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() dto: DiscountPolicyStatusDto,
  ) {
    return this.service.setStatus(id, dto.status);
  }
}
