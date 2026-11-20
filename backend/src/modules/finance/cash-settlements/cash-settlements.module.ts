import { Module } from '@nestjs/common';
import { RetailSharedModule } from '../../retail/retail-shared.module.js';
import { CashSettlementsController } from './cash-settlements.controller.js';
import { CashSettlementsService } from './cash-settlements.service.js';

@Module({
  imports: [RetailSharedModule],
  controllers: [CashSettlementsController],
  providers: [CashSettlementsService],
  exports: [CashSettlementsService],
})
export class CashSettlementsModule {}
