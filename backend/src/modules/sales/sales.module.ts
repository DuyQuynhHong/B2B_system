import { Module } from '@nestjs/common';
import { PrismaModule } from '../../database/prisma.module.js';
import { SaleRequestsController } from './sale-requests/sale-requests.controller.js';
import { SaleRequestsService } from './sale-requests/sale-requests.service.js';
import { InventoryModule } from '../inventory/inventory.module.js';
import { PricingModule } from '../pricing/pricing.module.js';
import { QuotationsController } from './quotations/quotations.controller.js';
import { QuotationsService } from './quotations/quotations.service.js';
import { SalesOrdersController } from './sales-orders/sales-orders.controller.js';
import { SalesOrdersService } from './sales-orders/sales-orders.service.js';
import { SalesPricingService } from './shared/sales-pricing.service.js';

// Sale requests, Quotations, Sales orders. Owner: Developer A.
@Module({
  imports: [PrismaModule, InventoryModule, PricingModule],
  controllers: [SaleRequestsController, QuotationsController, SalesOrdersController],
  providers: [SaleRequestsService, QuotationsService, SalesOrdersService, SalesPricingService],
})
export class SalesModule {}
