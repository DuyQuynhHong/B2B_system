import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { ApiData, ApiErrors, ApiFile } from '../../../common/api-response.decorators.js';
import { CurrentPrincipal, RequirePermissions } from '../../../common/auth.decorators.js';
import type { AuthPrincipal } from '../../identity/auth.types.js';
import * as Dto from './categories.dto.js';
import * as Queries from './categories.query.dto.js';
import * as Response from './categories.response.js';
import { CategoriesService } from './categories.service.js';

@ApiTags('Category')
@ApiBearerAuth()
@ApiErrors()
@Controller()
export class CategoriesController {
  constructor(private readonly service: CategoriesService) {}

  @ApiFile('text/csv', 'CSV download')
  @Get('categories/export')
  @HttpCode(200)
  @RequirePermissions('categories.export')
  @ApiOperation({ summary: 'Xuất danh mục', operationId: 'CategoriesController_exportCategories' })
  exportCategories(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Query() query: Queries.ProductCategoryQueryDto,
  ) {
    return this.service.exportCategories(principal, query);
  }

  @ApiData(Response.ListCategoriesResponse, { status: 200, list: true })
  @Get('categories')
  @HttpCode(200)
  @RequirePermissions('categories.read')
  @ApiOperation({
    summary: 'Danh sách danh mục',
    operationId: 'CategoriesController_listCategories',
  })
  listCategories(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Query() query: Queries.ProductCategoryQueryDto,
  ) {
    return this.service.listCategories(principal, query);
  }

  @ApiData(Response.CreateCategoryResponse, { status: 201 })
  @Post('categories')
  @HttpCode(201)
  @RequirePermissions('categories.write')
  @ApiOperation({ summary: 'Tạo danh mục', operationId: 'CategoriesController_createCategory' })
  createCategory(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Body() body: Dto.CreateCategoryDto,
  ) {
    return this.service.createCategory(principal, body);
  }

  @ApiData(Response.UpdateCategoryStatusResponse, { status: 200 })
  @Patch('categories/:id/status')
  @HttpCode(200)
  @RequirePermissions('categories.status')
  @ApiOperation({
    summary: 'Đổi trạng thái danh mục',
    operationId: 'CategoriesController_updateCategoryStatus',
  })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  updateCategoryStatus(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Dto.UpdateCategoryStatusDto,
  ) {
    return this.service.updateCategoryStatus(principal, id, body);
  }

  @ApiData(Response.GetCategoryResponse, { status: 200 })
  @Get('categories/:id')
  @HttpCode(200)
  @RequirePermissions('categories.read')
  @ApiOperation({ summary: 'Chi tiết danh mục', operationId: 'CategoriesController_getCategory' })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  getCategory(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.getCategory(principal, id);
  }

  @ApiData(Response.UpdateCategoryResponse, { status: 200 })
  @Patch('categories/:id')
  @HttpCode(200)
  @RequirePermissions('categories.write')
  @ApiOperation({
    summary: 'Cập nhật danh mục',
    operationId: 'CategoriesController_updateCategory',
  })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  updateCategory(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Dto.UpdateCategoryDto,
  ) {
    return this.service.updateCategory(principal, id, body);
  }
}
