import { StockAdjustmentsController } from './stock-adjustments/stock-adjustments.controller.js';
import { StockAdjustmentsService } from './stock-adjustments/stock-adjustments.service.js';
import { Module } from '@nestjs/common';
import { PrismaModule } from '../../database/prisma.module.js';
import { WarehouseController } from './warehouse/warehouse.controller.js';
import { WarehouseService } from './warehouse/warehouse.service.js';
import {
  InventoryController,
  InventoryTransactionsController,
  ProductInventoryController,
} from './stock/inventory.controller.js';
import { InventoryService } from './stock/inventory.service.js';
import { StockReservationsController } from './stock-reservations/stock-reservations.controller.js';
import { StockReservationsService } from './stock-reservations/stock-reservations.service.js';
import { OrderStockService } from './stock-reservations/order-stock.service.js';

@Module({
  imports: [PrismaModule],
  controllers: [
    StockAdjustmentsController,
    WarehouseController,
    InventoryController,
    InventoryTransactionsController,
    ProductInventoryController,
    StockReservationsController,
  ],
  providers: [
    StockAdjustmentsService,
    WarehouseService,
    InventoryService,
    StockReservationsService,
    OrderStockService,
  ],
  exports: [WarehouseService, OrderStockService],
})
export class InventoryModule {}
