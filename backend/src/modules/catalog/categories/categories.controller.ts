import { AuthGuard } from '../../../common/auth.guard.js';
import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiExtraModels, ApiOperation, ApiTags } from '@nestjs/swagger';
import { user_role } from '../../../../generated/prisma/enums.js';
import { CatalogAccessGuard, CatalogRoles } from '../shared/guards/catalog-access.guard.js';
import { ApiCatalogData } from '../shared/swagger/catalog-data.decorator.js';
import { CatalogListQueryDto } from '../shared/dto/catalog-list-query.dto.js';
import { CatalogStatusDto } from '../shared/dto/catalog-status.dto.js';
import { PageMetaResponse } from '../shared/responses/page-meta.response.js';
import { CreateCategoryDto } from './dto/create-category.dto.js';
import { UpdateCategoryDto } from './dto/update-category.dto.js';
import { CategoryResponseModel } from './responses/category.response.js';
import { ProductCategoriesService } from './categories.service.js';

@ApiTags('Product categories')
@ApiBearerAuth()
@ApiExtraModels(CategoryResponseModel, PageMetaResponse)
@UseGuards(AuthGuard, CatalogAccessGuard)
@Controller('product-categories')
export class ProductCategoriesController {
  constructor(private readonly categories: ProductCategoriesService) {}

  @Get()
  @ApiOperation({ summary: 'List product categories' })
  @ApiCatalogData(CategoryResponseModel, { list: true })
  list(@Query() query: CatalogListQueryDto) {
    return this.categories.list(query);
  }

  @Post()
  @CatalogRoles(user_role.MANAGER, user_role.ADMIN)
  @ApiOperation({ summary: 'Create a product category' })
  @ApiCatalogData(CategoryResponseModel, { status: 201 })
  create(@Body() dto: CreateCategoryDto) {
    return this.categories.create(dto);
  }

  @Patch(':id')
  @CatalogRoles(user_role.MANAGER, user_role.ADMIN)
  @ApiOperation({ summary: 'Update a product category' })
  @ApiCatalogData(CategoryResponseModel)
  update(@Param('id', new ParseUUIDPipe({ version: '4' })) id: string, @Body() dto: UpdateCategoryDto) {
    return this.categories.update(id, dto);
  }

  @Patch(':id/status')
  @CatalogRoles(user_role.MANAGER, user_role.ADMIN)
  @ApiOperation({ summary: 'Change product category status' })
  @ApiCatalogData(CategoryResponseModel)
  setStatus(@Param('id', new ParseUUIDPipe({ version: '4' })) id: string, @Body() dto: CatalogStatusDto) {
    return this.categories.setStatus(id, dto.status);
  }
}
