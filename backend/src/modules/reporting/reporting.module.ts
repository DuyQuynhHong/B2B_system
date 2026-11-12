import { Module } from '@nestjs/common';
import { PrismaModule } from '../../database/prisma.module.js';
import { InventoryModule } from '../inventory/inventory.module.js';
import { ReportsController, DashboardController } from './reports.controller.js';
import { ReportsService } from './reports.service.js';

@Module({
  imports: [PrismaModule, InventoryModule],
  controllers: [ReportsController, DashboardController],
  providers: [ReportsService],
})
export class ReportingModule {}
