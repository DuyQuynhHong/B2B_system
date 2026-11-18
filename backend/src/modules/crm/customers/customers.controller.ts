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
import { ApiData } from '../../../common/api-response.decorators.js';
import { CustomerReceivableResponseModel } from '../../billing/invoices/invoice.response.js';
import { AuthGuard } from '../../../common/auth.guard.js';
import { Roles } from '../../identity/auth/auth.decorators.js';
import { RolesGuard } from '../../identity/common/roles.guard.js';
import { CreateCustomerDto, CustomerStatusDto, UpdateCustomerDto } from '../shared/crm-base.dto.js';
import { CustomerListQueryDto } from './customer-list-query.dto.js';
import { CustomersService } from './customers.service.js';

@ApiTags('Customers')
@ApiBearerAuth()
@UseGuards(AuthGuard, RolesGuard)
@Controller('customers')
export class CustomersController {
  constructor(private readonly service: CustomersService) {}

  @Get()
  @Roles('SALES', 'MANAGER', 'ACCOUNTANT', 'ADMIN')
  @ApiOperation({ summary: 'List customers' })
  list(@Query() query: CustomerListQueryDto) {
    return this.service.list(query);
  }

  @Get(':id')
  @Roles('SALES', 'MANAGER', 'ACCOUNTANT', 'ADMIN')
  @ApiOperation({ summary: 'Get customer details' })
  detail(@Param('id', new ParseUUIDPipe({ version: '4' })) id: string) {
    return this.service.detail(id);
  }

  @Post()
  @Roles('SALES', 'MANAGER', 'ADMIN')
  @ApiOperation({ summary: 'Create a customer' })
  create(@Body() dto: CreateCustomerDto) {
    return this.service.create(dto);
  }

  @Patch(':id')
  @Roles('SALES', 'MANAGER', 'ADMIN')
  @ApiOperation({ summary: 'Update a customer' })
  update(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() dto: UpdateCustomerDto,
  ) {
    return this.service.update(id, dto);
  }

  @Patch(':id/status')
  @Roles('MANAGER', 'ADMIN')
  @ApiOperation({ summary: 'Change customer status' })
  status(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() dto: CustomerStatusDto,
  ) {
    return this.service.setStatus(id, dto.status);
  }

  @Get(':id/receivables')
  @ApiData(CustomerReceivableResponseModel)
  @Roles('SALES', 'ACCOUNTANT', 'MANAGER', 'ADMIN')
  @ApiOperation({ summary: 'Get customer receivables' })
  receivables(@Param('id', new ParseUUIDPipe({ version: '4' })) id: string) {
    return this.service.receivables(id);
  }
}
