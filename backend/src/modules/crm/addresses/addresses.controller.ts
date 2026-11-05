import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthGuard } from '../../../common/auth.guard.js';
import { Roles } from '../../identity/auth/auth.decorators.js';
import { RolesGuard } from '../../identity/common/roles.guard.js';
import { CreateAddressDto, UpdateAddressDto } from '../shared/crm-base.dto.js';
import { AddressesService } from './addresses.service.js';

@ApiTags('Customer addresses')
@ApiBearerAuth()
@UseGuards(AuthGuard, RolesGuard)
@Roles('SALES', 'MANAGER', 'ADMIN')
@Controller('customers/:customerId/addresses')
export class AddressesController {
  constructor(private readonly service: AddressesService) {}

  @Get()
  @ApiOperation({ summary: 'List customer addresses' })
  list(@Param('customerId', new ParseUUIDPipe({ version: '4' })) customerId: string) {
    return this.service.list(customerId);
  }

  @Post()
  @ApiOperation({ summary: 'Create a customer address' })
  create(
    @Param('customerId', new ParseUUIDPipe({ version: '4' })) customerId: string,
    @Body() dto: CreateAddressDto,
  ) {
    return this.service.create(customerId, dto);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update a customer address' })
  update(
    @Param('customerId', new ParseUUIDPipe({ version: '4' })) customerId: string,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() dto: UpdateAddressDto,
  ) {
    return this.service.update(customerId, id, dto);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete a customer address' })
  remove(
    @Param('customerId', new ParseUUIDPipe({ version: '4' })) customerId: string,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
  ) {
    return this.service.remove(customerId, id);
  }
}
