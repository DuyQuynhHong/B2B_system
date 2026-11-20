# API và cấu trúc backend

Backend dùng NestJS + Prisma. Excel là danh sách yêu cầu để đối chiếu chức năng; STT Excel không tham gia định tuyến hoặc xử lý nghiệp vụ.

Luồng xử lý: controller nhận DTO và kiểm tra quyền → service chức năng → RetailTransactions mở transaction và kiểm tra subscription → Prisma. Controller không mở transaction hoặc xử lý nghiệp vụ. Service không nhận STT Excel hay HTTP method để chọn nhánh xử lý.

Mỗi chức năng có module, controller, service và DTO riêng trong `backend/src/modules/<nhóm>/<chức-năng>/`. DTO dùng class-validator và class-transformer; Swagger đọc trực tiếp metadata từ DTO, kể cả các dòng hàng lồng nhau. Bộ lọc báo cáo không khai báo phân trang nếu chức năng không phân trang.

Dependency được inject qua constructor bằng class cụ thể. Module khai báo rõ `imports`, `providers`, `exports`; không dùng service locator hoặc tự tạo service bằng `new`. `RetailSharedModule` cung cấp transaction, repository và các cộng tác viên nghiệp vụ dùng chung. PasswordService được export từ IdentityModule và được UsersModule import trực tiếp.

Các phần dùng lại gồm DTO phân trang/bộ lọc, DTO dòng chứng từ, action/status DTO, decimal validator, CSV parser, tính tiền/hoàn tiền, luồng đơn hàng, xử lý chứng từ kho và tính báo cáo. `PartialType`/`PickType` tái sử dụng contract tạo mới cho cập nhật khi các trường tương ứng có cùng ý nghĩa.

Có 291 API trong blueprint, thêm hai API platform duyệt/từ chối thanh toán subscription và health endpoint. URL có tiền tố `/api/v1`; Swagger ở `/api/docs` ngoài production. Auth/Business được mô tả riêng trong [api-auth-business.md](api-auth-business.md).

Các nhóm nghiệp vụ gồm subscription/platform, phân quyền/nhân viên/lịch làm việc, chi nhánh/kho, danh mục/sản phẩm/combo, nhà cung cấp/khách hàng/khuyến mãi, tồn kho/nhập/chuyển/kiểm kho, POS/đơn hàng/thanh toán, trả hàng/giao hàng/hóa đơn, sổ quỹ/chốt ca và báo cáo.

Phạm vi hiện tại: reset mật khẩu dùng hộp thư file local, chưa gửi email thật; thanh toán subscription được duyệt thủ công bởi tài khoản platform được cấu hình; export dùng CSV và bản in hóa đơn dùng HTML, chưa tích hợp cổng thanh toán hay hóa đơn điện tử bên ngoài.

## Subscription

| Method | URL | Service operation |
| --- | --- | --- |
| GET | `/subscription-plans` | `SubscriptionsService.listSubscriptionPlans` |
| GET | `/subscription-plans/:id` | `SubscriptionsService.getSubscriptionPlan` |
| GET | `/subscriptions/current` | `SubscriptionsService.getCurrentSubscription` |
| GET | `/subscriptions` | `SubscriptionsService.listSubscriptions` |
| GET | `/subscriptions/:id` | `SubscriptionsService.getSubscription` |
| POST | `/subscriptions` | `SubscriptionsService.subscribe` |
| POST | `/subscriptions/:id/cancel` | `SubscriptionsService.cancelSubscription` |
| POST | `/subscriptions/:id/renew` | `SubscriptionsService.renewSubscription` |
| GET | `/subscriptions/:id/payments` | `SubscriptionsService.listSubscriptionPayments` |
| GET | `/subscription-payments/:id` | `SubscriptionsService.getSubscriptionPayment` |

## Platform Admin

| Method | URL | Service operation |
| --- | --- | --- |
| GET | `/platform/businesses` | `PlatformService.listPlatformBusinesses` |
| GET | `/platform/businesses/:id` | `PlatformService.getPlatformBusiness` |
| PATCH | `/platform/businesses/:id/status` | `PlatformService.updatePlatformBusinessStatus` |
| GET | `/platform/subscription-plans` | `PlatformService.listPlatformSubscriptionPlans` |
| POST | `/platform/subscription-plans` | `PlatformService.createPlatformSubscriptionPlan` |
| PATCH | `/platform/subscription-plans/:id` | `PlatformService.updatePlatformSubscriptionPlan` |
| PATCH | `/platform/subscription-plans/:id/status` | `PlatformService.updatePlatformSubscriptionPlanStatus` |
| POST | `/platform/subscription-payments/:id/confirm` | `PlatformService.confirmSubscriptionPayment` |
| POST | `/platform/subscription-payments/:id/reject` | `PlatformService.rejectSubscriptionPayment` |

## Role & Permission

| Method | URL | Service operation |
| --- | --- | --- |
| GET | `/roles` | `RolesService.listRoles` |
| GET | `/roles/:id` | `RolesService.getRole` |
| POST | `/roles` | `RolesService.createRole` |
| PATCH | `/roles/:id` | `RolesService.updateRole` |
| PATCH | `/roles/:id/status` | `RolesService.updateRoleStatus` |
| GET | `/permissions` | `RolesService.listPermissions` |
| GET | `/roles/:id/permissions` | `RolesService.listRolePermissions` |
| PUT | `/roles/:id/permissions` | `RolesService.setRolePermissions` |

## User

| Method | URL | Service operation |
| --- | --- | --- |
| GET | `/users` | `UsersService.listUsers` |
| GET | `/users/:id` | `UsersService.getUser` |
| POST | `/users` | `UsersService.createUser` |
| PATCH | `/users/:id` | `UsersService.updateUser` |
| PATCH | `/users/:id/status` | `UsersService.updateUserStatus` |
| PATCH | `/users/:id/role` | `UsersService.changeUserRole` |
| PATCH | `/users/:id/branch` | `UsersService.moveUserToBranch` |
| POST | `/users/:id/reset-password` | `UsersService.resetUserPassword` |

## Employee Schedule

| Method | URL | Service operation |
| --- | --- | --- |
| GET | `/employee-schedules` | `EmployeeSchedulesService.listEmployeeSchedules` |
| GET | `/employee-schedules/:id` | `EmployeeSchedulesService.getEmployeeSchedule` |
| POST | `/employee-schedules` | `EmployeeSchedulesService.createEmployeeSchedule` |
| PATCH | `/employee-schedules/:id` | `EmployeeSchedulesService.updateEmployeeSchedule` |
| DELETE | `/employee-schedules/:id` | `EmployeeSchedulesService.deleteEmployeeSchedule` |

## Holiday

| Method | URL | Service operation |
| --- | --- | --- |
| GET | `/holidays` | `HolidaysService.listHolidays` |
| GET | `/holidays/:id` | `HolidaysService.getHoliday` |
| POST | `/holidays` | `HolidaysService.createHoliday` |
| PATCH | `/holidays/:id` | `HolidaysService.updateHoliday` |
| DELETE | `/holidays/:id` | `HolidaysService.deleteHoliday` |

## Branch

| Method | URL | Service operation |
| --- | --- | --- |
| GET | `/branches` | `BranchesService.listBranches` |
| GET | `/branches/:id` | `BranchesService.getBranch` |
| POST | `/branches` | `BranchesService.createBranch` |
| PATCH | `/branches/:id` | `BranchesService.updateBranch` |
| PATCH | `/branches/:id/status` | `BranchesService.updateBranchStatus` |
| GET | `/branches/:id/summary` | `BranchesService.getBranchSummary` |
| GET | `/branches/:id/users` | `BranchesService.listBranchUsers` |

## Warehouse

| Method | URL | Service operation |
| --- | --- | --- |
| GET | `/warehouses` | `WarehousesService.listWarehouses` |
| GET | `/warehouses/:id` | `WarehousesService.getWarehouse` |
| POST | `/warehouses` | `WarehousesService.createWarehouse` |
| PATCH | `/warehouses/:id` | `WarehousesService.updateWarehouse` |
| PATCH | `/warehouses/:id/status` | `WarehousesService.updateWarehouseStatus` |
| GET | `/warehouses/:id/summary` | `WarehousesService.getWarehouseSummary` |
| GET | `/warehouses/:id/inventory` | `WarehousesService.listWarehouseInventory` |
| PATCH | `/warehouses/:id/branch` | `WarehousesService.moveWarehouseToBranch` |
| GET | `/branches/:branchId/warehouses` | `WarehousesService.listBranchWarehouses` |

## Category

| Method | URL | Service operation |
| --- | --- | --- |
| GET | `/categories` | `CategoriesService.listCategories` |
| GET | `/categories/:id` | `CategoriesService.getCategory` |
| POST | `/categories` | `CategoriesService.createCategory` |
| PATCH | `/categories/:id` | `CategoriesService.updateCategory` |
| PATCH | `/categories/:id/status` | `CategoriesService.updateCategoryStatus` |
| GET | `/categories/export` | `CategoriesService.exportCategories` |

## Brand

| Method | URL | Service operation |
| --- | --- | --- |
| GET | `/brands` | `BrandsService.listBrands` |
| GET | `/brands/:id` | `BrandsService.getBrand` |
| POST | `/brands` | `BrandsService.createBrand` |
| PATCH | `/brands/:id` | `BrandsService.updateBrand` |
| PATCH | `/brands/:id/status` | `BrandsService.updateBrandStatus` |
| GET | `/brands/export` | `BrandsService.exportBrands` |

## Product

| Method | URL | Service operation |
| --- | --- | --- |
| GET | `/products` | `ProductsService.listProducts` |
| GET | `/products/lookup` | `ProductsService.lookupProduct` |
| POST | `/products` | `ProductsService.createProduct` |
| POST | `/products/import` | `ProductsService.importProducts` |
| GET | `/products/export` | `ProductsService.exportProducts` |
| GET | `/products/:id` | `ProductsService.getProduct` |
| PATCH | `/products/:id` | `ProductsService.updateProduct` |
| PATCH | `/products/:id/status` | `ProductsService.updateProductStatus` |
| GET | `/products/:id/stock` | `ProductsService.getProductStock` |
| GET | `/products/:id/stock-by-warehouse` | `ProductsService.listProductStockByWarehouse` |
| GET | `/products/:id/stock-by-branch` | `ProductsService.listProductStockByBranch` |
| GET | `/products/:id/stock-history` | `ProductsService.listProductStockHistory` |
| POST | `/products/:id/images` | `ProductsService.uploadProductImage` |
| DELETE | `/products/:id/images/:imageId` | `ProductsService.deleteProductImage` |

## Combo

| Method | URL | Service operation |
| --- | --- | --- |
| GET | `/combos` | `CombosService.listCombos` |
| GET | `/combos/:id` | `CombosService.getCombo` |
| POST | `/combos` | `CombosService.createCombo` |
| PATCH | `/combos/:id` | `CombosService.updateCombo` |
| PATCH | `/combos/:id/status` | `CombosService.updateComboStatus` |
| PUT | `/combos/:id/items` | `CombosService.replaceComboItems` |
| POST | `/combos/:id/items` | `CombosService.addComboItem` |
| PATCH | `/combos/:id/items/:itemId` | `CombosService.updateComboItem` |
| DELETE | `/combos/:id/items/:itemId` | `CombosService.removeComboItem` |
| GET | `/combos/:id/availability` | `CombosService.getComboAvailability` |
| GET | `/combos/export` | `CombosService.exportCombos` |

## Supplier

| Method | URL | Service operation |
| --- | --- | --- |
| GET | `/suppliers` | `SuppliersService.listSuppliers` |
| GET | `/suppliers/:id` | `SuppliersService.getSupplier` |
| POST | `/suppliers` | `SuppliersService.createSupplier` |
| PATCH | `/suppliers/:id` | `SuppliersService.updateSupplier` |
| PATCH | `/suppliers/:id/status` | `SuppliersService.updateSupplierStatus` |
| GET | `/suppliers/:id/purchases` | `SuppliersService.listSupplierPurchases` |
| GET | `/suppliers/:id/summary` | `SuppliersService.getSupplierSummary` |
| GET | `/suppliers/export` | `SuppliersService.exportSuppliers` |

## Inventory

| Method | URL | Service operation |
| --- | --- | --- |
| GET | `/inventory` | `InventoryService.listInventory` |
| GET | `/inventory/low-stock` | `InventoryService.listLowStock` |
| GET | `/inventory/out-of-stock` | `InventoryService.listOutOfStock` |
| POST | `/inventory/check-availability` | `InventoryService.checkAvailability` |
| GET | `/inventory/transactions` | `InventoryService.listInventoryTransactions` |
| GET | `/inventory/transactions/:id` | `InventoryService.getInventoryTransaction` |
| GET | `/inventory/products/:productId/card` | `InventoryService.getProductStockCard` |
| GET | `/inventory/warehouses/:warehouseId/products/:productId` | `InventoryService.getWarehouseProductStock` |
| GET | `/inventory/export` | `InventoryService.exportInventory` |

## Purchase

| Method | URL | Service operation |
| --- | --- | --- |
| GET | `/purchases` | `PurchasesService.listPurchases` |
| GET | `/purchases/:id` | `PurchasesService.getPurchase` |
| POST | `/purchases` | `PurchasesService.createPurchase` |
| PATCH | `/purchases/:id` | `PurchasesService.updatePurchase` |
| POST | `/purchases/:id/items` | `PurchasesService.addPurchaseItem` |
| PATCH | `/purchases/:id/items/:itemId` | `PurchasesService.updatePurchaseItem` |
| DELETE | `/purchases/:id/items/:itemId` | `PurchasesService.removePurchaseItem` |
| POST | `/purchases/:id/calculate` | `PurchasesService.calculatePurchase` |
| POST | `/purchases/:id/confirm` | `PurchasesService.confirmPurchase` |
| POST | `/purchases/:id/complete` | `PurchasesService.completePurchase` |
| POST | `/purchases/:id/cancel` | `PurchasesService.cancelPurchase` |
| GET | `/purchases/:id/inventory-transactions` | `PurchasesService.listPurchaseInventoryTransactions` |
| GET | `/purchases/export` | `PurchasesService.exportPurchases` |

## Stock Transfer

| Method | URL | Service operation |
| --- | --- | --- |
| GET | `/stock-transfers` | `StockTransfersService.listStockTransfers` |
| GET | `/stock-transfers/:id` | `StockTransfersService.getStockTransfer` |
| POST | `/stock-transfers` | `StockTransfersService.createStockTransfer` |
| PATCH | `/stock-transfers/:id` | `StockTransfersService.updateStockTransfer` |
| POST | `/stock-transfers/:id/items` | `StockTransfersService.addStockTransferItem` |
| PATCH | `/stock-transfers/:id/items/:itemId` | `StockTransfersService.updateStockTransferItem` |
| DELETE | `/stock-transfers/:id/items/:itemId` | `StockTransfersService.removeStockTransferItem` |
| POST | `/stock-transfers/:id/check` | `StockTransfersService.checkStockTransfer` |
| POST | `/stock-transfers/:id/send` | `StockTransfersService.sendStockTransfer` |
| POST | `/stock-transfers/:id/receive` | `StockTransfersService.receiveStockTransfer` |
| POST | `/stock-transfers/:id/cancel` | `StockTransfersService.cancelStockTransfer` |
| GET | `/stock-transfers/:id/inventory-transactions` | `StockTransfersService.listStockTransferInventoryTransactions` |
| GET | `/stock-transfers/export` | `StockTransfersService.exportStockTransfers` |

## Stock Adjustment

| Method | URL | Service operation |
| --- | --- | --- |
| GET | `/stock-adjustments` | `StockAdjustmentsService.listStockAdjustments` |
| GET | `/stock-adjustments/:id` | `StockAdjustmentsService.getStockAdjustment` |
| POST | `/stock-adjustments` | `StockAdjustmentsService.createStockAdjustment` |
| PATCH | `/stock-adjustments/:id` | `StockAdjustmentsService.updateStockAdjustment` |
| POST | `/stock-adjustments/:id/items` | `StockAdjustmentsService.addStockAdjustmentItem` |
| PATCH | `/stock-adjustments/:id/items/:itemId` | `StockAdjustmentsService.updateStockAdjustmentItem` |
| DELETE | `/stock-adjustments/:id/items/:itemId` | `StockAdjustmentsService.removeStockAdjustmentItem` |
| POST | `/stock-adjustments/:id/confirm` | `StockAdjustmentsService.confirmStockAdjustment` |
| POST | `/stock-adjustments/:id/post` | `StockAdjustmentsService.postStockAdjustment` |
| POST | `/stock-adjustments/:id/cancel` | `StockAdjustmentsService.cancelStockAdjustment` |
| GET | `/stock-adjustments/:id/inventory-transactions` | `StockAdjustmentsService.listStockAdjustmentInventoryTransactions` |
| GET | `/stock-adjustments/export` | `StockAdjustmentsService.exportStockAdjustments` |

## Customer

| Method | URL | Service operation |
| --- | --- | --- |
| GET | `/customers` | `CustomersService.listCustomers` |
| GET | `/customers/:id` | `CustomersService.getCustomer` |
| POST | `/customers` | `CustomersService.createCustomer` |
| PATCH | `/customers/:id` | `CustomersService.updateCustomer` |
| PATCH | `/customers/:id/status` | `CustomersService.updateCustomerStatus` |
| GET | `/customers/:id/orders` | `CustomersService.listCustomerOrders` |
| GET | `/customers/:id/returns` | `CustomersService.listCustomerReturns` |
| GET | `/customers/:id/summary` | `CustomersService.getCustomerSummary` |
| POST | `/customers/import` | `CustomersService.importCustomers` |
| GET | `/customers/export` | `CustomersService.exportCustomers` |

## Promotion

| Method | URL | Service operation |
| --- | --- | --- |
| GET | `/promotions` | `PromotionsService.listPromotions` |
| GET | `/promotions/available` | `PromotionsService.listAvailablePromotions` |
| POST | `/promotions/calculate` | `PromotionsService.calculatePromotion` |
| GET | `/promotions/:id` | `PromotionsService.getPromotion` |
| POST | `/promotions` | `PromotionsService.createPromotion` |
| PATCH | `/promotions/:id` | `PromotionsService.updatePromotion` |
| POST | `/promotions/:id/activate` | `PromotionsService.activatePromotion` |
| POST | `/promotions/:id/deactivate` | `PromotionsService.deactivatePromotion` |
| GET | `/promotions/export` | `PromotionsService.exportPromotions` |

## POS

| Method | URL | Service operation |
| --- | --- | --- |
| GET | `/pos/context` | `PosService.getPosContext` |
| GET | `/pos/products/search` | `PosService.searchPosProducts` |
| POST | `/pos/orders` | `PosService.createPosOrder` |
| GET | `/pos/orders/drafts` | `PosService.listPosDrafts` |
| GET | `/pos/orders/:id` | `PosService.getPosOrder` |
| PATCH | `/pos/orders/:id/location` | `PosService.changePosLocation` |
| POST | `/pos/orders/:id/items` | `PosService.addPosItem` |
| PATCH | `/pos/orders/:id/items/:itemId` | `PosService.updatePosItem` |
| DELETE | `/pos/orders/:id/items/:itemId` | `PosService.removePosItem` |
| PATCH | `/pos/orders/:id/customer` | `PosService.setPosCustomer` |
| PATCH | `/pos/orders/:id/discount` | `PosService.setPosDiscount` |
| POST | `/pos/orders/:id/promotion` | `PosService.applyPosPromotion` |
| DELETE | `/pos/orders/:id/promotion` | `PosService.removePosPromotion` |
| POST | `/pos/orders/:id/calculate` | `PosService.calculatePosOrder` |
| POST | `/pos/orders/:id/pay` | `PosService.payPosOrder` |
| POST | `/pos/orders/:id/cancel` | `PosService.cancelPosOrder` |

## Order

| Method | URL | Service operation |
| --- | --- | --- |
| GET | `/orders` | `OrdersService.listOrders` |
| GET | `/orders/:id` | `OrdersService.getOrder` |
| POST | `/orders` | `OrdersService.createOrder` |
| PATCH | `/orders/:id` | `OrdersService.updateOrder` |
| POST | `/orders/:id/confirm` | `OrdersService.confirmOrder` |
| POST | `/orders/:id/start-packing` | `OrdersService.startPacking` |
| POST | `/orders/:id/ready-to-deliver` | `OrdersService.markReadyToDeliver` |
| POST | `/orders/:id/complete` | `OrdersService.completeOrder` |
| POST | `/orders/:id/cancel` | `OrdersService.cancelOrder` |
| GET | `/orders/:id/payments` | `OrdersService.listOrderPayments` |
| GET | `/orders/:id/inventory-transactions` | `OrdersService.listOrderInventoryTransactions` |
| GET | `/orders/:id/returns` | `OrdersService.listOrderReturns` |
| GET | `/orders/:id/delivery` | `OrdersService.getOrderDelivery` |
| GET | `/orders/:id/invoice` | `OrdersService.getOrderInvoice` |
| GET | `/orders/export` | `OrdersService.exportOrders` |

## Payment

| Method | URL | Service operation |
| --- | --- | --- |
| GET | `/payments` | `PaymentsService.listPayments` |
| GET | `/payments/summary` | `PaymentsService.getPaymentSummary` |
| GET | `/payments/:id` | `PaymentsService.getPayment` |
| POST | `/orders/:id/payments` | `PaymentsService.addOrderPayment` |
| POST | `/payments/:id/cancel` | `PaymentsService.cancelPayment` |

## Return

| Method | URL | Service operation |
| --- | --- | --- |
| GET | `/returns` | `ReturnsService.listReturns` |
| GET | `/returns/:id` | `ReturnsService.getReturn` |
| POST | `/returns` | `ReturnsService.createReturn` |
| PATCH | `/returns/:id` | `ReturnsService.updateReturn` |
| POST | `/returns/:id/items` | `ReturnsService.addReturnItem` |
| PATCH | `/returns/:id/items/:itemId` | `ReturnsService.updateReturnItem` |
| DELETE | `/returns/:id/items/:itemId` | `ReturnsService.removeReturnItem` |
| POST | `/returns/:id/confirm` | `ReturnsService.confirmReturn` |
| POST | `/returns/:id/receive` | `ReturnsService.receiveReturn` |
| POST | `/returns/:id/refund` | `ReturnsService.refundReturn` |
| POST | `/returns/:id/complete` | `ReturnsService.completeReturn` |
| POST | `/returns/:id/cancel` | `ReturnsService.cancelReturn` |
| GET | `/returns/:id/inventory-transactions` | `ReturnsService.listReturnInventoryTransactions` |
| GET | `/returns/export` | `ReturnsService.exportReturns` |

## Invoice

| Method | URL | Service operation |
| --- | --- | --- |
| GET | `/invoices` | `InvoicesService.listInvoices` |
| GET | `/invoices/:id` | `InvoicesService.getInvoice` |
| POST | `/orders/:orderId/invoice` | `InvoicesService.createOrderInvoice` |
| POST | `/invoices/:id/issue` | `InvoicesService.issueInvoice` |
| POST | `/invoices/:id/cancel` | `InvoicesService.cancelInvoice` |
| GET | `/invoices/:id/print` | `InvoicesService.printInvoice` |
| GET | `/invoices/export` | `InvoicesService.exportInvoices` |

## Delivery

| Method | URL | Service operation |
| --- | --- | --- |
| GET | `/deliveries` | `DeliveriesService.listDeliveries` |
| GET | `/deliveries/my` | `DeliveriesService.listMyDeliveries` |
| GET | `/deliveries/:id` | `DeliveriesService.getDelivery` |
| POST | `/deliveries` | `DeliveriesService.createDelivery` |
| PATCH | `/deliveries/:id` | `DeliveriesService.updateDelivery` |
| POST | `/deliveries/:id/assign` | `DeliveriesService.assignDelivery` |
| POST | `/deliveries/:id/unassign` | `DeliveriesService.unassignDelivery` |
| POST | `/deliveries/:id/start` | `DeliveriesService.startDelivery` |
| POST | `/deliveries/:id/complete` | `DeliveriesService.completeDelivery` |
| POST | `/deliveries/:id/fail` | `DeliveriesService.failDelivery` |
| POST | `/deliveries/:id/cancel` | `DeliveriesService.cancelDelivery` |
| GET | `/deliveries/export` | `DeliveriesService.exportDeliveries` |

## Cashbook

| Method | URL | Service operation |
| --- | --- | --- |
| GET | `/cashbook` | `CashbookService.listCashbook` |
| GET | `/cashbook/summary` | `CashbookService.getCashbookSummary` |
| GET | `/cashbook/:id` | `CashbookService.getCashbookEntry` |
| POST | `/cashbook/income` | `CashbookService.createCashIncome` |
| POST | `/cashbook/expense` | `CashbookService.createCashExpense` |
| PATCH | `/cashbook/:id` | `CashbookService.updateCashbookEntry` |
| POST | `/cashbook/:id/cancel` | `CashbookService.cancelCashbookEntry` |
| GET | `/cashbook/export` | `CashbookService.exportCashbook` |

## Cash Settlement

| Method | URL | Service operation |
| --- | --- | --- |
| GET | `/cash-settlements/preview` | `CashSettlementsService.previewSettlement` |
| GET | `/cash-settlements/today` | `CashSettlementsService.getTodaySettlements` |
| GET | `/cash-settlements` | `CashSettlementsService.listSettlements` |
| POST | `/cash-settlements` | `CashSettlementsService.createSettlement` |
| GET | `/cash-settlements/:id` | `CashSettlementsService.getSettlement` |
| POST | `/cash-settlements/:id/close` | `CashSettlementsService.closeSettlement` |
| GET | `/cash-settlements/export` | `CashSettlementsService.exportSettlements` |

## Settings

| Method | URL | Service operation |
| --- | --- | --- |
| GET | `/settings/business` | `SettingsService.getBusinessSettings` |
| PATCH | `/settings/business` | `SettingsService.updateBusinessSettings` |
| GET | `/settings/tax` | `SettingsService.getTaxSettings` |
| PATCH | `/settings/tax` | `SettingsService.updateTaxSettings` |
| GET | `/settings/order` | `SettingsService.getOrderSettings` |
| PATCH | `/settings/order` | `SettingsService.updateOrderSettings` |
| GET | `/settings/inventory` | `SettingsService.getInventorySettings` |
| PATCH | `/settings/inventory` | `SettingsService.updateInventorySettings` |

## Dashboard

| Method | URL | Service operation |
| --- | --- | --- |
| GET | `/dashboard/overview` | `DashboardService.getDashboardOverview` |
| GET | `/dashboard/revenue` | `DashboardService.getRevenueChart` |
| GET | `/dashboard/order-status` | `DashboardService.getOrderStatusChart` |
| GET | `/dashboard/products` | `DashboardService.getProductPerformance` |
| GET | `/dashboard/inventory-alerts` | `DashboardService.getInventoryAlerts` |
| GET | `/dashboard/branch-performance` | `DashboardService.getBranchPerformance` |
| GET | `/dashboard/recent-orders` | `DashboardService.listRecentOrders` |

## Reports

| Method | URL | Service operation |
| --- | --- | --- |
| GET | `/reports/sales` | `ReportsService.getSalesReport` |
| GET | `/reports/profit` | `ReportsService.getProfitReport` |
| GET | `/reports/products` | `ReportsService.getProductsReport` |
| GET | `/reports/inventory` | `ReportsService.getInventoryReport` |
| GET | `/reports/inventory-movements` | `ReportsService.getInventoryMovementsReport` |
| GET | `/reports/purchases` | `ReportsService.getPurchasesReport` |
| GET | `/reports/customers` | `ReportsService.getCustomersReport` |
| GET | `/reports/employees` | `ReportsService.getEmployeesReport` |
| GET | `/reports/cashflow` | `ReportsService.getCashflowReport` |
| GET | `/reports/branches` | `ReportsService.getBranchesReport` |
