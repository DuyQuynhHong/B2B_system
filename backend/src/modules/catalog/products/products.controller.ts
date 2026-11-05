import { AuthGuard } from '../../../common/auth.guard.js';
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
import { user_role } from '../../../../generated/prisma/enums.js';
import { CatalogStatusDto } from '../shared/dto/catalog-status.dto.js';
import { CatalogAccessGuard, CatalogRoles } from '../shared/guards/catalog-access.guard.js';
import { ApiData } from '../../../common/api-response.decorators.js';
import { CreateProductDto } from './dto/create-product.dto.js';
import { ProductListQueryDto } from './dto/product-list-query.dto.js';
import { UpdateProductDto } from './dto/update-product.dto.js';
import { ProductResponseModel } from './responses/product.response.js';
import { ProductsService } from './products.service.js';

@ApiTags('Products')
@ApiBearerAuth()
@UseGuards(AuthGuard, CatalogAccessGuard)
@Controller('products')
export class ProductsController {
  constructor(private readonly products: ProductsService) {}

  @Get()
  @ApiOperation({ summary: 'List products' })
  @ApiData(ProductResponseModel, { list: true })
  list(@Query() query: ProductListQueryDto) {
    return this.products.list(query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a product' })
  @ApiData(ProductResponseModel)
  get(@Param('id', new ParseUUIDPipe({ version: '4' })) id: string) {
    return this.products.get(id);
  }

  @Post()
  @CatalogRoles(user_role.MANAGER, user_role.ADMIN)
  @ApiOperation({ summary: 'Create a product' })
  @ApiData(ProductResponseModel, { status: 201 })
  create(@Body() dto: CreateProductDto) {
    return this.products.create(dto);
  }

  @Patch(':id')
  @CatalogRoles(user_role.MANAGER, user_role.ADMIN)
  @ApiOperation({ summary: 'Update a product' })
  @ApiData(ProductResponseModel)
  update(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() dto: UpdateProductDto,
  ) {
    return this.products.update(id, dto);
  }

  @Patch(':id/status')
  @CatalogRoles(user_role.MANAGER, user_role.ADMIN)
  @ApiOperation({ summary: 'Change product status' })
  @ApiData(ProductResponseModel)
  setStatus(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() dto: CatalogStatusDto,
  ) {
    return this.products.setStatus(id, dto.status);
  }
}
