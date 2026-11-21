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
import * as Dto from './brands.dto.js';
import * as Queries from './brands.query.dto.js';
import * as Response from './brands.response.js';
import { BrandsService } from './brands.service.js';

@ApiTags('Brand')
@ApiBearerAuth()
@ApiErrors()
@Controller()
export class BrandsController {
  constructor(private readonly service: BrandsService) {}

  @ApiFile('text/csv', 'CSV download')
  @Get('brands/export')
  @HttpCode(200)
  @RequirePermissions('brands.export')
  @ApiOperation({ summary: 'Xuất thương hiệu', operationId: 'BrandsController_exportBrands' })
  exportBrands(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Query() query: Queries.BrandQueryDto,
  ) {
    return this.service.exportBrands(principal, query);
  }

  @ApiData(Response.ListBrandsResponse, { status: 200, list: true })
  @Get('brands')
  @HttpCode(200)
  @RequirePermissions('brands.read')
  @ApiOperation({ summary: 'Danh sách thương hiệu', operationId: 'BrandsController_listBrands' })
  listBrands(@CurrentPrincipal() principal: AuthPrincipal, @Query() query: Queries.BrandQueryDto) {
    return this.service.listBrands(principal, query);
  }

  @ApiData(Response.CreateBrandResponse, { status: 201 })
  @Post('brands')
  @HttpCode(201)
  @RequirePermissions('brands.write')
  @ApiOperation({ summary: 'Tạo thương hiệu', operationId: 'BrandsController_createBrand' })
  createBrand(@CurrentPrincipal() principal: AuthPrincipal, @Body() body: Dto.CreateBrandDto) {
    return this.service.createBrand(principal, body);
  }

  @ApiData(Response.UpdateBrandStatusResponse, { status: 200 })
  @Patch('brands/:id/status')
  @HttpCode(200)
  @RequirePermissions('brands.status')
  @ApiOperation({
    summary: 'Đổi trạng thái thương hiệu',
    operationId: 'BrandsController_updateBrandStatus',
  })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  updateBrandStatus(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Dto.UpdateBrandStatusDto,
  ) {
    return this.service.updateBrandStatus(principal, id, body);
  }

  @ApiData(Response.GetBrandResponse, { status: 200 })
  @Get('brands/:id')
  @HttpCode(200)
  @RequirePermissions('brands.read')
  @ApiOperation({ summary: 'Chi tiết thương hiệu', operationId: 'BrandsController_getBrand' })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  getBrand(@CurrentPrincipal() principal: AuthPrincipal, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.getBrand(principal, id);
  }

  @ApiData(Response.UpdateBrandResponse, { status: 200 })
  @Patch('brands/:id')
  @HttpCode(200)
  @RequirePermissions('brands.write')
  @ApiOperation({ summary: 'Cập nhật thương hiệu', operationId: 'BrandsController_updateBrand' })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  updateBrand(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Dto.UpdateBrandDto,
  ) {
    return this.service.updateBrand(principal, id, body);
  }
}
