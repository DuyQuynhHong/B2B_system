import { Module } from '@nestjs/common';
import { PrismaModule } from '../../database/prisma.module.js';
import { InvoicesController, DeliveryInvoicesController } from './invoices/invoices.controller.js';
import { InvoicesService } from './invoices/invoices.service.js';

@Module({
  imports: [PrismaModule],
  controllers: [InvoicesController, DeliveryInvoicesController],
  providers: [InvoicesService],
})
export class BillingModule {}
