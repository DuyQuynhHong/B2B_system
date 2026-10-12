import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { validateEnvironment } from './config/validate-env.js';
import { HealthModule } from './health/health.module.js';
import { IdentityModule } from './modules/identity/identity.module.js';
import { CrmModule } from './modules/crm/crm.module.js';
import { PricingModule } from './modules/pricing/pricing.module.js';
import { SalesModule } from './modules/sales/sales.module.js';
import { ApprovalsModule } from './modules/approvals/approvals.module.js';
import { CatalogModule } from './modules/catalog/catalog.module.js';
import { ProcurementModule } from './modules/procurement/procurement.module.js';
import { InventoryModule } from './modules/inventory/inventory.module.js';
import { FulfillmentModule } from './modules/fulfillment/fulfillment.module.js';
import { BillingModule } from './modules/billing/billing.module.js';
import { ReportingModule } from './modules/reporting/reporting.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, cache: true, validate: validateEnvironment }),
    HealthModule,
    IdentityModule,
    CrmModule,
    PricingModule,
    SalesModule,
    ApprovalsModule,
    CatalogModule,
    ProcurementModule,
    InventoryModule,
    FulfillmentModule,
    BillingModule,
    ReportingModule,
  ],
})
export class AppModule {}
