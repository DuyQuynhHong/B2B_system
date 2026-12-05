import { Module } from '@nestjs/common';
import { RetailSharedModule } from '../../retail/retail-shared.module.js';
import { LedgerReportsService } from './ledger-reports.service.js';
import { ReportsController } from './reports.controller.js';
import { ReportsService } from './reports.service.js';

@Module({
  imports: [RetailSharedModule],
  controllers: [ReportsController],
  providers: [ReportsService, LedgerReportsService],
  exports: [ReportsService, LedgerReportsService],
})
export class ReportsModule {}
