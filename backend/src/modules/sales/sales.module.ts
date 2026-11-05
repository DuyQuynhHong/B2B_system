import { Module } from '@nestjs/common';
import { PrismaModule } from '../../database/prisma.module.js';
import { SaleRequestsController } from './sale-requests/sale-requests.controller.js';
import { SaleRequestsService } from './sale-requests/sale-requests.service.js';

// Sale requests, Quotations, Sales orders. Owner: Developer A.
@Module({ imports: [PrismaModule], controllers: [SaleRequestsController], providers: [SaleRequestsService] })
export class SalesModule {}
