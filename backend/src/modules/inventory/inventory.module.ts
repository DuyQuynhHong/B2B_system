import { Module } from '@nestjs/common';
import { PrismaModule } from '../../database/prisma.module.js';
import { WarehouseController } from './warehouse/warehouse.controller.js';
import { WarehouseService } from './warehouse/warehouse.service.js';
import { InventoryController, InventoryTransactionsController, ProductInventoryController } from './stock/inventory.controller.js';
import { InventoryService } from './stock/inventory.service.js';

@Module({
  imports: [PrismaModule],
  controllers: [WarehouseController, InventoryController, InventoryTransactionsController, ProductInventoryController],
  providers: [WarehouseService, InventoryService],
  exports: [WarehouseService],
})
export class InventoryModule {}
