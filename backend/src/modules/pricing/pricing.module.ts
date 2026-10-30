import { Module } from '@nestjs/common';
import { PrismaModule } from '../../database/prisma.module.js';
import { PriceListsController } from './price-lists/price-lists.controller.js';
import { PriceListsService } from './price-lists/price-lists.service.js';

@Module({
  imports: [PrismaModule],
  controllers: [PriceListsController],
  providers: [PriceListsService],
})
export class PricingModule {}
