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
import { CurrentPrincipal, RequirePermissions } from '../../../common/auth.decorators.js';
import type { AuthPrincipal } from '../../identity/auth.types.js';
import * as Dto from './categories.dto.js';
import * as Queries from './categories.query.dto.js';
import { CategoriesService } from './categories.service.js';

@ApiTags('Category')
@ApiBearerAuth()
@Controller()
export class CategoriesController {
  constructor(private readonly service: CategoriesService) {}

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
