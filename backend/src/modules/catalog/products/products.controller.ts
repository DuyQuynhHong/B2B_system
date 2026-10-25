import { AuthGuard } from '../../../common/auth.guard.js';
import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiExtraModels, ApiOperation, ApiTags } from '@nestjs/swagger';
import { user_role } from '../../../../generated/prisma/enums.js';
import { CategoryResponseModel } from '../categories/responses/category.response.js';
import { CatalogStatusDto } from '../shared/dto/catalog-status.dto.js';
import { CatalogAccessGuard, CatalogRoles } from '../shared/guards/catalog-access.guard.js';
import { PageMetaResponse } from '../shared/responses/page-meta.response.js';
import { ApiCatalogData } from '../shared/swagger/catalog-data.decorator.js';
import { CreateProductDto } from './dto/create-product.dto.js';
import { ProductListQueryDto } from './dto/product-list-query.dto.js';
import { UpdateProductDto } from './dto/update-product.dto.js';
import { ProductResponseModel } from './responses/product.response.js';
import { ProductsService } from './products.service.js';

@ApiTags('Products')
@ApiBearerAuth()
@ApiExtraModels(ProductResponseModel, CategoryResponseModel, PageMetaResponse)
@UseGuards(AuthGuard, CatalogAccessGuard)
@Controller('products')
export class ProductsController {
  constructor(private readonly products: ProductsService) {}

  @Get()
  @ApiOperation({ summary: 'List products' })
  @ApiCatalogData(ProductResponseModel, { list: true })
  list(@Query() query: ProductListQueryDto) {
    return this.products.list(query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a product' })
  @ApiCatalogData(ProductResponseModel)
  get(@Param('id', new ParseUUIDPipe({ version: '4' })) id: string) {
    return this.products.get(id);
  }

  @Post()
  @CatalogRoles(user_role.MANAGER, user_role.ADMIN)
  @ApiOperation({ summary: 'Create a product' })
  @ApiCatalogData(ProductResponseModel, { status: 201 })
  create(@Body() dto: CreateProductDto) {
    return this.products.create(dto);
  }

  @Patch(':id')
  @CatalogRoles(user_role.MANAGER, user_role.ADMIN)
  @ApiOperation({ summary: 'Update a product' })
  @ApiCatalogData(ProductResponseModel)
  update(@Param('id', new ParseUUIDPipe({ version: '4' })) id: string, @Body() dto: UpdateProductDto) {
    return this.products.update(id, dto);
  }

  @Patch(':id/status')
  @CatalogRoles(user_role.MANAGER, user_role.ADMIN)
  @ApiOperation({ summary: 'Change product status' })
  @ApiCatalogData(ProductResponseModel)
  setStatus(@Param('id', new ParseUUIDPipe({ version: '4' })) id: string, @Body() dto: CatalogStatusDto) {
    return this.products.setStatus(id, dto.status);
  }
}
