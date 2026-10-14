import { Module } from '@nestjs/common';
import { PrismaModule } from '../../database/prisma.module.js';
import { ProductCategoriesController } from './categories/categories.controller.js';
import { ProductCategoriesService } from './categories/categories.service.js';
import { ProductsController } from './products/products.controller.js';
import { ProductsService } from './products/products.service.js';
import { CatalogAccessGuard } from './shared/guards/catalog-access.guard.js';

@Module({
  imports: [PrismaModule],
  controllers: [ProductCategoriesController, ProductsController],
  providers: [CatalogAccessGuard, ProductCategoriesService, ProductsService],
})
export class CatalogModule {}
