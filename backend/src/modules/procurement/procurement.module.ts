import { Module } from '@nestjs/common';
import { PrismaModule } from '../../database/prisma.module.js';
import { SuppliersController } from './suppliers/suppliers.controller.js';
import { SuppliersService } from './suppliers/suppliers.service.js';
import { ImportOrdersController } from './import-orders/import-orders.controller.js';
import { ImportOrdersService } from './import-orders/import-orders.service.js';

@Module({
  imports: [PrismaModule],
  controllers: [SuppliersController, ImportOrdersController],
  providers: [SuppliersService, ImportOrdersService],
})
export class ProcurementModule {}
