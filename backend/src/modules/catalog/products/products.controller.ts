import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { ApiData, ApiErrors, ApiFile } from '../../../common/api-response.decorators.js';
import { CurrentPrincipal, RequirePermissions } from '../../../common/auth.decorators.js';
import type { AuthPrincipal } from '../../identity/auth.types.js';
import type { UploadedAsset } from '../../retail/retail.types.js';
import * as Dto from './products.dto.js';
import * as Queries from './products.query.dto.js';
import * as Response from './products.response.js';
import { CatalogStockLocationsResponse } from '../catalog-stock.response.js';
import { ProductsService } from './products.service.js';

@ApiTags('Product')
@ApiBearerAuth()
@ApiErrors()
@Controller()
export class ProductsController {
  constructor(private readonly service: ProductsService) {}

  @ApiData(Response.LookupProductResponse, { status: 200, list: true })
  @Get('products/lookup')
  @HttpCode(200)
  @RequirePermissions('products.read')
  @ApiOperation({
    summary: 'Tìm theo code / SKU / barcode',
    operationId: 'ProductsController_lookupProduct',
  })
  lookupProduct(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Query() query: Queries.ProductQueryDto,
  ) {
    return this.service.lookupProduct(principal, query);
  }

  @ApiData(Response.ImportProductsResponse, { status: 200 })
  @Post('products/import')
  @HttpCode(200)
  @RequirePermissions('products.import')
  @ApiOperation({
    summary: 'Nhập hàng hóa từ file',
    operationId: 'ProductsController_importProducts',
  })
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 5 * 1024 * 1024, files: 1 } }))
  @ApiConsumes('application/json', 'multipart/form-data')
  importProducts(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Body() body: Dto.ImportProductsDto,
    @UploadedFile() file?: UploadedAsset,
  ) {
    return this.service.importProducts(principal, body, file);
  }

  @ApiFile('text/csv', 'CSV download')
  @Get('products/export')
  @HttpCode(200)
  @RequirePermissions('products.export')
  @ApiOperation({ summary: 'Xuất hàng hóa', operationId: 'ProductsController_exportProducts' })
  exportProducts(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Query() query: Queries.ProductQueryDto,
  ) {
    return this.service.exportProducts(principal, query);
  }

  @ApiData(Response.ListProductsResponse, { status: 200, list: true })
  @Get('products')
  @HttpCode(200)
  @RequirePermissions('products.read')
  @ApiOperation({ summary: 'Danh sách hàng hóa', operationId: 'ProductsController_listProducts' })
  listProducts(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Query() query: Queries.ListProductsQueryDto,
  ) {
    return this.service.listProducts(principal, query);
  }

  @ApiData(Response.CreateProductResponse, { status: 201 })
  @Post('products')
  @HttpCode(201)
  @RequirePermissions('products.write')
  @ApiOperation({ summary: 'Tạo hàng hóa', operationId: 'ProductsController_createProduct' })
  createProduct(@CurrentPrincipal() principal: AuthPrincipal, @Body() body: Dto.CreateProductDto) {
    return this.service.createProduct(principal, body);
  }

  @Get('products/:id/stock-locations')
  @RequirePermissions('products.read')
  @ApiData(CatalogStockLocationsResponse, { status: 200 })
  @ApiOperation({ summary: 'Tồn sản phẩm theo chi nhánh và kho' })
  getProductStockLocations(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.getProductStockLocations(principal, id);
  }

  @ApiData(Response.ListProductStockByWarehouseResponse, { status: 200, list: true })
  @Get('products/:id/stock-by-warehouse')
  @HttpCode(200)
  @RequirePermissions('products.read')
  @ApiOperation({
    summary: 'Tồn theo kho',
    operationId: 'ProductsController_listProductStockByWarehouse',
  })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  listProductStockByWarehouse(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: Queries.InventoryQueryDto,
  ) {
    return this.service.listProductStockByWarehouse(principal, id, query);
  }

  @ApiData(Response.ListProductStockByBranchResponse, { status: 200, array: true })
  @Get('products/:id/stock-by-branch')
  @HttpCode(200)
  @RequirePermissions('products.read')
  @ApiOperation({
    summary: 'Tồn theo chi nhánh',
    operationId: 'ProductsController_listProductStockByBranch',
  })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  listProductStockByBranch(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.listProductStockByBranch(principal, id);
  }

  @ApiData(Response.ListProductStockHistoryResponse, { status: 200, list: true })
  @Get('products/:id/stock-history')
  @HttpCode(200)
  @RequirePermissions('products.read')
  @ApiOperation({
    summary: 'Lịch sử biến động tồn',
    operationId: 'ProductsController_listProductStockHistory',
  })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  listProductStockHistory(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: Queries.InventoryTransactionQueryDto,
  ) {
    return this.service.listProductStockHistory(principal, id, query);
  }

  @ApiData(Response.UpdateProductStatusResponse, { status: 200 })
  @Patch('products/:id/status')
  @HttpCode(200)
  @RequirePermissions('products.status')
  @ApiOperation({
    summary: 'Đổi trạng thái hàng hóa',
    operationId: 'ProductsController_updateProductStatus',
  })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  updateProductStatus(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Dto.UpdateProductStatusDto,
  ) {
    return this.service.updateProductStatus(principal, id, body);
  }

  @ApiData(Response.UploadProductImageResponse, { status: 201 })
  @Post('products/:id/images')
  @HttpCode(201)
  @RequirePermissions('products.write')
  @ApiOperation({
    summary: 'Tải ảnh sản phẩm',
    operationId: 'ProductsController_uploadProductImage',
  })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 5 * 1024 * 1024, files: 1 } }))
  @ApiConsumes('application/json', 'multipart/form-data')
  uploadProductImage(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Dto.UploadProductImageDto,
    @UploadedFile() file?: UploadedAsset,
  ) {
    return this.service.uploadProductImage(principal, id, body, file);
  }

  @ApiData(Response.GetProductStockResponse, { status: 200 })
  @Get('products/:id/stock')
  @HttpCode(200)
  @RequirePermissions('products.read')
  @ApiOperation({
    summary: 'Tồn tổng của hàng hóa',
    operationId: 'ProductsController_getProductStock',
  })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  getProductStock(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.getProductStock(principal, id);
  }

  @ApiData(Response.GetProductResponse, { status: 200 })
  @Get('products/:id')
  @HttpCode(200)
  @RequirePermissions('products.read')
  @ApiOperation({ summary: 'Chi tiết hàng hóa', operationId: 'ProductsController_getProduct' })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  getProduct(@CurrentPrincipal() principal: AuthPrincipal, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.getProduct(principal, id);
  }

  @ApiData(Response.UpdateProductResponse, { status: 200 })
  @Patch('products/:id')
  @HttpCode(200)
  @RequirePermissions('products.write')
  @ApiOperation({ summary: 'Cập nhật hàng hóa', operationId: 'ProductsController_updateProduct' })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  updateProduct(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Dto.UpdateProductDto,
  ) {
    return this.service.updateProduct(principal, id, body);
  }

  @ApiData(Response.DeleteProductImageResponse, { status: 200 })
  @Delete('products/:id/images/:imageId')
  @HttpCode(200)
  @RequirePermissions('products.write')
  @ApiOperation({
    summary: 'Xóa ảnh sản phẩm',
    operationId: 'ProductsController_deleteProductImage',
  })
  @ApiParam({ name: 'id', type: String, format: 'uuid' })
  @ApiParam({ name: 'imageId', type: String, format: 'uuid' })
  deleteProductImage(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('imageId', ParseUUIDPipe) imageId: string,
    @Body() body: Dto.DeleteProductImageDto,
  ) {
    return this.service.deleteProductImage(principal, id, imageId, body);
  }
}
