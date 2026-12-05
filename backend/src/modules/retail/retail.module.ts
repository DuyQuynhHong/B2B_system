import { Module } from '@nestjs/common';
import { RolesModule } from '../access/roles/roles.module.js';
import { UsersModule } from '../access/users/users.module.js';
import { PlatformModule } from '../administration/platform/platform.module.js';
import { SettingsModule } from '../administration/settings/settings.module.js';
import { SubscriptionsModule } from '../administration/subscriptions/subscriptions.module.js';
import { BrandsModule } from '../catalog/brands/brands.module.js';
import { CategoriesModule } from '../catalog/categories/categories.module.js';
import { CombosModule } from '../catalog/combos/combos.module.js';
import { ProductsModule } from '../catalog/products/products.module.js';
import { CashSettlementsModule } from '../finance/cash-settlements/cash-settlements.module.js';
import { CashbookModule } from '../finance/cashbook/cashbook.module.js';
import { PaymentsModule } from '../finance/payments/payments.module.js';
import { DeliveriesModule } from '../fulfillment/deliveries/deliveries.module.js';
import { InvoicesModule } from '../fulfillment/invoices/invoices.module.js';
import { ReturnsModule } from '../fulfillment/returns/returns.module.js';
import { InventoryModule } from '../inventory/inventory/inventory.module.js';
import { PurchasesModule } from '../inventory/purchases/purchases.module.js';
import { StockAdjustmentsModule } from '../inventory/stock-adjustments/stock-adjustments.module.js';
import { StockTransfersModule } from '../inventory/stock-transfers/stock-transfers.module.js';
import { BranchesModule } from '../organization/branches/branches.module.js';
import { EmployeeSchedulesModule } from '../organization/employee-schedules/employee-schedules.module.js';
import { HolidaysModule } from '../organization/holidays/holidays.module.js';
import { WarehousesModule } from '../organization/warehouses/warehouses.module.js';
import { CustomersModule } from '../partners/customers/customers.module.js';
import { CrmCatalogModule } from '../partners/crm-catalog/crm-catalog.module.js';
import { SuppliersModule } from '../partners/suppliers/suppliers.module.js';
import { DashboardModule } from '../reporting/dashboard/dashboard.module.js';
import { ManagementAssistantModule } from '../reporting/management-assistant/management-assistant.module.js';
import { ReportsModule } from '../reporting/reports/reports.module.js';
import { OrdersModule } from '../sales/orders/orders.module.js';
import { PosModule } from '../sales/pos/pos.module.js';
import { PromotionsModule } from '../sales/promotions/promotions.module.js';
import { QuotationsModule } from '../sales/quotations/quotations.module.js';

@Module({
  imports: [
    RolesModule,
    UsersModule,
    EmployeeSchedulesModule,
    HolidaysModule,
    BranchesModule,
    WarehousesModule,
    CategoriesModule,
    BrandsModule,
    ProductsModule,
    CombosModule,
    SuppliersModule,
    CustomersModule,
    CrmCatalogModule,
    PromotionsModule,
    InventoryModule,
    PurchasesModule,
    StockTransfersModule,
    StockAdjustmentsModule,
    PosModule,
    OrdersModule,
    QuotationsModule,
    PaymentsModule,
    ReturnsModule,
    DeliveriesModule,
    InvoicesModule,
    CashbookModule,
    CashSettlementsModule,
    SubscriptionsModule,
    PlatformModule,
    SettingsModule,
    DashboardModule,
    ManagementAssistantModule,
    ReportsModule,
  ],
})
export class RetailModule {}
