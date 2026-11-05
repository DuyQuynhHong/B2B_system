import { Module } from '@nestjs/common';
import { PrismaModule } from '../../database/prisma.module.js';
import { PriceListsController } from './price-lists/price-lists.controller.js';
import { PriceListsService } from './price-lists/price-lists.service.js';
import { DiscountPoliciesController } from './discount-policies/discount-policies.controller.js';
import { DiscountPoliciesService } from './discount-policies/discount-policies.service.js';
import { PricingResolveController } from './resolve/pricing-resolve.controller.js';
import { PricingResolveService } from './resolve/pricing-resolve.service.js';

@Module({
  imports: [PrismaModule],
  controllers: [PriceListsController, DiscountPoliciesController, PricingResolveController],
  providers: [PriceListsService, DiscountPoliciesService, PricingResolveService],
  exports: [PricingResolveService],
})
export class PricingModule {}
