import { Module } from '@nestjs/common';
import { PrismaModule } from '../../database/prisma.module.js';
import { SuppliersController } from './suppliers/suppliers.controller.js';
import { SuppliersService } from './suppliers/suppliers.service.js';
import { ImportOrdersController } from './import-orders/import-orders.controller.js';
import { ImportOrdersService } from './import-orders/import-orders.service.js';
import { InventoryModule } from '../inventory/inventory.module.js';
import { ProductReceiptsController } from './product-receipts/product-receipts.controller.js';
import { ProductReceiptsService } from './product-receipts/product-receipts.service.js';

@Module({
  imports: [PrismaModule, InventoryModule],
  controllers: [SuppliersController, ImportOrdersController, ProductReceiptsController],
  providers: [SuppliersService, ImportOrdersService, ProductReceiptsService],
})
export class ProcurementModule {}
