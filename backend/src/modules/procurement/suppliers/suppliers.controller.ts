import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiExtraModels, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthGuard } from '../../../common/auth.guard.js';
import { Roles } from '../../identity/auth/auth.decorators.js';
import { RolesGuard } from '../../identity/common/roles.guard.js';
import { CreateSupplierDto } from './dto/create-supplier.dto.js';
import { ListSuppliersQueryDto } from './dto/list-suppliers-query.dto.js';
import { SupplierStatusDto } from './dto/supplier-status.dto.js';
import { UpdateSupplierDto } from './dto/update-supplier.dto.js';
import { SupplierResponseModel } from './supplier-response.model.js';
import { ApiSupplierData } from './supplier.swagger.js';
import { SuppliersService } from './suppliers.service.js';

@ApiTags('Suppliers')
@ApiBearerAuth()
@ApiExtraModels(SupplierResponseModel)
@Controller('suppliers')
@UseGuards(AuthGuard, RolesGuard)
@Roles('PURCHASING', 'MANAGER', 'ADMIN')
export class SuppliersController {
  constructor(private readonly suppliers: SuppliersService) {}

  @Get()
  @ApiOperation({ summary: 'List suppliers' })
  @ApiSupplierData(SupplierResponseModel, { list: true })
  list(@Query() query: ListSuppliersQueryDto) {
    return this.suppliers.list(query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a supplier' })
  @ApiSupplierData(SupplierResponseModel)
  get(@Param('id', new ParseUUIDPipe({ version: '4' })) id: string) {
    return this.suppliers.get(id);
  }

  @Post()
  @ApiOperation({ summary: 'Create a supplier' })
  @ApiSupplierData(SupplierResponseModel, { status: 201 })
  create(@Body() dto: CreateSupplierDto) {
    return this.suppliers.create(dto);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update a supplier' })
  @ApiSupplierData(SupplierResponseModel)
  update(@Param('id', new ParseUUIDPipe({ version: '4' })) id: string, @Body() dto: UpdateSupplierDto) {
    return this.suppliers.update(id, dto);
  }

  @Patch(':id/status')
  @Roles('MANAGER', 'ADMIN')
  @ApiOperation({ summary: 'Change supplier status' })
  @ApiSupplierData(SupplierResponseModel)
  setStatus(@Param('id', new ParseUUIDPipe({ version: '4' })) id: string, @Body() dto: SupplierStatusDto) {
    return this.suppliers.setStatus(id, dto.status);
  }
}
