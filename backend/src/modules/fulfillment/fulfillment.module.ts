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
  controllers: [DeliveriesController, OrderDeliveriesController],
  providers: [DeliveriesService],
})
export class FulfillmentModule {}
