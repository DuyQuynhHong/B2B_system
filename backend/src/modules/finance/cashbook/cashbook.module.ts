import { Module } from '@nestjs/common';
import { RetailSharedModule } from '../../retail/retail-shared.module.js';
import { CashbookController } from './cashbook.controller.js';
import { CashbookService } from './cashbook.service.js';

@Module({
  imports: [RetailSharedModule],
  controllers: [CashbookController],
  providers: [CashbookService],
  exports: [CashbookService],
})
export class CashbookModule {}
