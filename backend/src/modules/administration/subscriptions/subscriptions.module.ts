import { Module } from '@nestjs/common';
import { RetailSharedModule } from '../../retail/retail-shared.module.js';
import { SubscriptionsController } from './subscriptions.controller.js';
import { SubscriptionsService } from './subscriptions.service.js';
import { SubscriptionCheckoutService } from './subscription-checkout.service.js';

@Module({
  imports: [RetailSharedModule],
  controllers: [SubscriptionsController],
  providers: [SubscriptionsService, SubscriptionCheckoutService],
  exports: [SubscriptionsService],
})
export class SubscriptionsModule {}
