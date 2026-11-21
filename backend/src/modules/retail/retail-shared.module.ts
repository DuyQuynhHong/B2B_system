import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { CsvService } from '../../common/csv/csv.service.js';
import { DataAccessModule } from '../../common/authorization/data-access.module.js';
import { PrismaModule } from '../../database/prisma.module.js';
import { IdentityModule } from '../identity/identity.module.js';
import { CashSettlementCalculator } from './cash-settlement-calculator.service.js';
import { CatalogRules } from './catalog-rules.service.js';
import { FulfillmentWorkflow } from './fulfillment-workflow.service.js';
import { OrderWorkflow } from './order-workflow.service.js';
import { PaymentProcessor } from './payment-processor.service.js';
import { ReportCalculator } from './report-calculator.service.js';
import { RetailCore } from './retail-core.service.js';
import { RetailTransactions } from './retail-transactions.service.js';
import { StockDocuments } from './stock-documents.service.js';
import { SubscriptionPolicy } from './subscription-policy.service.js';

@Module({
  imports: [ConfigModule, PrismaModule, IdentityModule, DataAccessModule],
  providers: [
    CsvService,
    RetailCore,
    RetailTransactions,
    CatalogRules,
    StockDocuments,
    OrderWorkflow,
    PaymentProcessor,
    FulfillmentWorkflow,
    SubscriptionPolicy,
    CashSettlementCalculator,
    ReportCalculator,
  ],
  exports: [
    CsvService,
    RetailCore,
    RetailTransactions,
    CatalogRules,
    StockDocuments,
    OrderWorkflow,
    PaymentProcessor,
    FulfillmentWorkflow,
    SubscriptionPolicy,
    CashSettlementCalculator,
    ReportCalculator,
  ],
})
export class RetailSharedModule {}
