import { SaleReturnsController } from './sale-returns/sale-returns.controller.js';
import { SaleReturnsService } from './sale-returns/sale-returns.service.js';
import { Module } from '@nestjs/common';
import { PrismaModule } from '../../database/prisma.module.js';
import { InventoryModule } from '../inventory/inventory.module.js';
import {
  DeliveriesController,
  OrderDeliveriesController,
} from './deliveries/deliveries.controller.js';
import { DeliveriesService } from './deliveries/deliveries.service.js';

// Deliveries, Sale returns. Owner: Developer B.
@Module({
  imports: [PrismaModule, InventoryModule],
  controllers: [SaleReturnsController, DeliveriesController, OrderDeliveriesController],
  providers: [DeliveriesService, SaleReturnsService],
})
export class FulfillmentModule {}
