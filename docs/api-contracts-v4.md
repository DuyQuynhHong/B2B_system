# Contract API đối chiếu blueprint v4

Nguồn tham khảo: [api_blueprint_v4_291_request_response.xlsx](reference/api_blueprint_v4_291_request_response.xlsx), gồm 291 API. Backend có thêm hai API duyệt/từ chối thanh toán subscription và health endpoint. Excel là tài liệu đối chiếu; không có STT Excel trong định tuyến hoặc dispatch nghiệp vụ.

Mỗi module có `*.dto.ts`, `*.query.dto.ts`, `*.response.ts`. Trong file response, `TênChứcNăngResponse` mô tả phần `data`; `TênChứcNăngOutput` mô tả toàn bộ JSON trả về. Các entity response và cấu trúc dùng lại nằm trong `backend/src/common/responses/`. Swagger tại `/api/docs` lấy input từ DTO và output từ `@ApiData`/`@ApiFile`.

JSON thành công dùng `{ success: true, data }`. Danh sách phân trang có thêm `meta: { page, limit, total, totalPages }`; mảng không phân trang chỉ nằm trong `data`. Decimal được trả dưới dạng chuỗi, UUID là chuỗi UUID thật, thời gian là chuỗi ISO. Lỗi dùng `{ success: false, statusCode, code, message, details? }`. CSV/HTML được trả trực tiếp, không bọc envelope JSON.

Các khác biệt đã giữ rõ so với ví dụ v4:

- Đăng ký/login vẫn yêu cầu `businessCode` để xác định doanh nghiệp; đăng ký dùng DTO phẳng đã triển khai. Ví dụ v4 lồng `business/owner` và login chỉ có username chưa đủ phân biệt tenant.
- Token hiện dùng opaque bearer/refresh token; chuỗi `<jwt>` trong Excel chỉ là ví dụ, không mô tả cơ chế đang chạy.
- Ví dụ ID dạng `usr_01`/`bus_01` được thay bằng UUID thật trong DTO và Swagger.
- Response phản ánh schema và luồng đang triển khai, gồm các trường scalar và snapshot; không tự thêm các quan hệ lồng nhau từ ví dụ nếu service chưa trả chúng.
- Export là CSV, in hóa đơn là HTML; chưa trả URL download, chưa tích hợp email thật hoặc hóa đơn điện tử bên ngoài.
- Cột role Excel là gợi ý. Quyền mặc định đã tách theo trách nhiệm: kho nhận hàng không hoàn tiền, giao hàng chỉ thấy lượt được giao, và các thao tác nền tảng được bảo vệ riêng. Role tùy chỉnh được kiểm tra theo permission.

Chi tiết auth và phạm vi dữ liệu: [auth-permissions.md](auth-permissions.md). Bảng dưới dùng URL có tiền tố `/api/v1` và các kiểu dữ liệu trong code hiện tại.

## Auth, Business và Health

| Method | URL | Input | Output | Access |
| --- | --- | --- | --- | --- |
| POST | `/auth/register-business` | `RegisterBusinessDto` | `RegisterBusinessOutput` | Public, giới hạn tần suất |
| POST | `/auth/login` | `LoginDto` | `LoginOutput` | Public, giới hạn tần suất |
| POST | `/auth/refresh` | `RefreshDto` | `RefreshOutput` | Refresh credential, rotation |
| POST | `/auth/logout` | Không có body | `LogoutOutput` | Authenticated |
| GET | `/auth/me` | Không có body | `GetCurrentUserOutput` | Authenticated |
| POST | `/auth/change-password` | `ChangePasswordDto` | `ChangePasswordOutput` | Authenticated |
| POST | `/auth/forgot-password` | `ForgotPasswordDto` | `ForgotPasswordOutput` | Public, giới hạn tần suất |
| POST | `/auth/reset-password` | `ResetPasswordDto` | `ResetPasswordOutput` | Reset credential, một lần |
| GET | `/business` | Không có body | `GetBusinessOutput` | `business.read` |
| PATCH | `/business` | `UpdateBusinessDto` | `UpdateBusinessOutput` | `business.update` |
| GET | `/business/usage` | Không có body | `GetBusinessUsageOutput` | `business.usage.read` |
| GET | `/business/limits` | Không có body | `GetBusinessLimitsOutput` | `business.limits.read` |
| GET | `/health` | Không có body | `HealthOutput` | Public |

Role OWNER/ADMIN mặc định được cấp bốn quyền Business. Role tùy chỉnh có thể được cấp các quyền tương ứng. Xem [Auth DTO](../backend/src/modules/identity/auth.dto.ts), [Auth response](../backend/src/modules/identity/auth.response.ts), [Business response](../backend/src/modules/business/business.response.ts) và [Health response](../backend/src/health/health.response.ts).


## access\roles\roles

[Input DTO](../backend/src/modules/access\roles\roles.dto.ts) / [Response](../backend/src/modules/access\roles\roles.response.ts)

| Method | URL | Input | Output | Default roles |
| --- | --- | --- | --- | --- |
| GET | `/permissions` | `query: Queries.PermissionQueryDto` | `ListPermissionsOutput` | OWNER, ADMIN |
| GET | `/roles` | `query: Queries.RoleQueryDto` | `ListRolesOutput` | OWNER, ADMIN |
| POST | `/roles` | `body: Dto.CreateRoleDto` | `CreateRoleOutput` | OWNER, ADMIN |
| GET | `/roles/:id/permissions` | `id: UUID` | `ListRolePermissionsOutput` | OWNER, ADMIN |
| PUT | `/roles/:id/permissions` | `id: UUID; body: Dto.SetRolePermissionsDto` | `SetRolePermissionsOutput` | OWNER, ADMIN |
| PATCH | `/roles/:id/status` | `id: UUID; body: Dto.UpdateRoleStatusDto` | `UpdateRoleStatusOutput` | OWNER, ADMIN |
| GET | `/roles/:id` | `id: UUID` | `GetRoleOutput` | OWNER, ADMIN |
| PATCH | `/roles/:id` | `id: UUID; body: Dto.UpdateRoleDto` | `UpdateRoleOutput` | OWNER, ADMIN |

## access\users\users

[Input DTO](../backend/src/modules/access\users\users.dto.ts) / [Response](../backend/src/modules/access\users\users.response.ts)

| Method | URL | Input | Output | Default roles |
| --- | --- | --- | --- | --- |
| GET | `/users` | `query: Queries.UserQueryDto` | `ListUsersOutput` | OWNER, ADMIN, MANAGER |
| POST | `/users` | `body: Dto.CreateUserDto` | `CreateUserOutput` | OWNER, ADMIN, MANAGER |
| POST | `/users/:id/reset-password` | `id: UUID; body: Dto.ResetUserPasswordDto` | `ResetUserPasswordOutput` | OWNER, ADMIN, MANAGER |
| PATCH | `/users/:id/status` | `id: UUID; body: Dto.UpdateUserStatusDto` | `UpdateUserStatusOutput` | OWNER, ADMIN, MANAGER |
| PATCH | `/users/:id/branch` | `id: UUID; body: Dto.MoveUserToBranchDto` | `MoveUserToBranchOutput` | OWNER, ADMIN, MANAGER |
| PATCH | `/users/:id/role` | `id: UUID; body: Dto.ChangeUserRoleDto` | `ChangeUserRoleOutput` | OWNER, ADMIN, MANAGER |
| GET | `/users/:id` | `id: UUID` | `GetUserOutput` | OWNER, ADMIN, MANAGER |
| PATCH | `/users/:id` | `id: UUID; body: Dto.UpdateUserDto` | `UpdateUserOutput` | OWNER, ADMIN, MANAGER |

## administration\platform\platform

[Input DTO](../backend/src/modules/administration\platform\platform.dto.ts) / [Response](../backend/src/modules/administration\platform\platform.response.ts)

| Method | URL | Input | Output | Default roles |
| --- | --- | --- | --- | --- |
| GET | `/platform/subscription-plans` | `query: Queries.SubscriptionPlanQueryDto` | `ListPlatformSubscriptionPlansOutput` | PLATFORM_ADMIN |
| POST | `/platform/subscription-plans` | `body: Dto.CreatePlatformSubscriptionPlanDto` | `CreatePlatformSubscriptionPlanOutput` | PLATFORM_ADMIN |
| GET | `/platform/businesses` | `query: Queries.BusinessQueryDto` | `ListPlatformBusinessesOutput` | PLATFORM_ADMIN |
| POST | `/platform/subscription-payments/:id/confirm` | `id: UUID; body: Dto.ConfirmSubscriptionPaymentDto` | `ConfirmSubscriptionPaymentOutput` | PLATFORM_ADMIN |
| POST | `/platform/subscription-payments/:id/reject` | `id: UUID; body: Dto.RejectSubscriptionPaymentDto` | `RejectSubscriptionPaymentOutput` | PLATFORM_ADMIN |
| PATCH | `/platform/subscription-plans/:id/status` | `id: UUID; body: Dto.UpdatePlatformSubscriptionPlanStatusDto` | `UpdatePlatformSubscriptionPlanStatusOutput` | PLATFORM_ADMIN |
| PATCH | `/platform/subscription-plans/:id` | `id: UUID; body: Dto.UpdatePlatformSubscriptionPlanDto` | `UpdatePlatformSubscriptionPlanOutput` | PLATFORM_ADMIN |
| PATCH | `/platform/businesses/:id/status` | `id: UUID; body: Dto.UpdatePlatformBusinessStatusDto` | `UpdatePlatformBusinessStatusOutput` | PLATFORM_ADMIN |
| GET | `/platform/businesses/:id` | `id: UUID` | `GetPlatformBusinessOutput` | PLATFORM_ADMIN |

## administration\settings\settings

[Input DTO](../backend/src/modules/administration\settings\settings.dto.ts) / [Response](../backend/src/modules/administration\settings\settings.response.ts)

| Method | URL | Input | Output | Default roles |
| --- | --- | --- | --- | --- |
| GET | `/settings/inventory` | `None` | `GetInventorySettingsOutput` | OWNER, ADMIN, MANAGER |
| PATCH | `/settings/inventory` | `body: Dto.UpdateInventorySettingsDto` | `UpdateInventorySettingsOutput` | OWNER, ADMIN |
| GET | `/settings/business` | `None` | `GetBusinessSettingsOutput` | OWNER, ADMIN, MANAGER |
| PATCH | `/settings/business` | `body: Dto.UpdateBusinessSettingsDto` | `UpdateBusinessSettingsOutput` | OWNER, ADMIN |
| GET | `/settings/order` | `None` | `GetOrderSettingsOutput` | OWNER, ADMIN, MANAGER |
| PATCH | `/settings/order` | `body: Dto.UpdateOrderSettingsDto` | `UpdateOrderSettingsOutput` | OWNER, ADMIN |
| GET | `/settings/tax` | `None` | `GetTaxSettingsOutput` | OWNER, ADMIN, MANAGER |
| PATCH | `/settings/tax` | `body: Dto.UpdateTaxSettingsDto` | `UpdateTaxSettingsOutput` | OWNER, ADMIN |

## administration\subscriptions\subscriptions

[Input DTO](../backend/src/modules/administration\subscriptions\subscriptions.dto.ts) / [Response](../backend/src/modules/administration\subscriptions\subscriptions.response.ts)

| Method | URL | Input | Output | Default roles |
| --- | --- | --- | --- | --- |
| GET | `/subscriptions/current` | `None` | `GetCurrentSubscriptionOutput` | OWNER, ADMIN |
| GET | `/subscription-plans` | `query: Queries.SubscriptionPlanQueryDto` | `ListSubscriptionPlansOutput` | OWNER, ADMIN |
| GET | `/subscriptions` | `query: Queries.SubscriptionQueryDto` | `ListSubscriptionsOutput` | OWNER, ADMIN |
| POST | `/subscriptions` | `body: Dto.SubscribeDto` | `SubscribeOutput` | OWNER, ADMIN |
| GET | `/subscriptions/:id/payments` | `id: UUID; query: Queries.SubscriptionPaymentQueryDto` | `ListSubscriptionPaymentsOutput` | OWNER, ADMIN |
| GET | `/subscription-payments/:id` | `id: UUID` | `GetSubscriptionPaymentOutput` | OWNER, ADMIN |
| POST | `/subscriptions/:id/cancel` | `id: UUID; body: Dto.CancelSubscriptionDto` | `CancelSubscriptionOutput` | OWNER, ADMIN |
| POST | `/subscriptions/:id/renew` | `id: UUID; body: Dto.RenewSubscriptionDto` | `RenewSubscriptionOutput` | OWNER, ADMIN |
| GET | `/subscription-plans/:id` | `id: UUID` | `GetSubscriptionPlanOutput` | OWNER, ADMIN |
| GET | `/subscriptions/:id` | `id: UUID` | `GetSubscriptionOutput` | OWNER, ADMIN |

## catalog\brands\brands

[Input DTO](../backend/src/modules/catalog\brands\brands.dto.ts) / [Response](../backend/src/modules/catalog\brands\brands.response.ts)

| Method | URL | Input | Output | Default roles |
| --- | --- | --- | --- | --- |
| GET | `/brands/export` | `query: Queries.BrandQueryDto` | `ExportBrandsOutput` | OWNER, ADMIN, MANAGER |
| GET | `/brands` | `query: Queries.BrandQueryDto` | `ListBrandsOutput` | OWNER, ADMIN, MANAGER, WAREHOUSE, PURCHASING, SALES, CASHIER, ACCOUNTANT |
| POST | `/brands` | `body: Dto.CreateBrandDto` | `CreateBrandOutput` | OWNER, ADMIN, MANAGER |
| PATCH | `/brands/:id/status` | `id: UUID; body: Dto.UpdateBrandStatusDto` | `UpdateBrandStatusOutput` | OWNER, ADMIN, MANAGER |
| GET | `/brands/:id` | `id: UUID` | `GetBrandOutput` | OWNER, ADMIN, MANAGER, WAREHOUSE, PURCHASING, SALES, CASHIER, ACCOUNTANT |
| PATCH | `/brands/:id` | `id: UUID; body: Dto.UpdateBrandDto` | `UpdateBrandOutput` | OWNER, ADMIN, MANAGER |

## catalog\categories\categories

[Input DTO](../backend/src/modules/catalog\categories\categories.dto.ts) / [Response](../backend/src/modules/catalog\categories\categories.response.ts)

| Method | URL | Input | Output | Default roles |
| --- | --- | --- | --- | --- |
| GET | `/categories/export` | `query: Queries.ProductCategoryQueryDto` | `ExportCategoriesOutput` | OWNER, ADMIN, MANAGER |
| GET | `/categories` | `query: Queries.ProductCategoryQueryDto` | `ListCategoriesOutput` | OWNER, ADMIN, MANAGER, WAREHOUSE, PURCHASING, SALES, CASHIER, ACCOUNTANT |
| POST | `/categories` | `body: Dto.CreateCategoryDto` | `CreateCategoryOutput` | OWNER, ADMIN, MANAGER |
| PATCH | `/categories/:id/status` | `id: UUID; body: Dto.UpdateCategoryStatusDto` | `UpdateCategoryStatusOutput` | OWNER, ADMIN, MANAGER |
| GET | `/categories/:id` | `id: UUID` | `GetCategoryOutput` | OWNER, ADMIN, MANAGER, WAREHOUSE, PURCHASING, SALES, CASHIER, ACCOUNTANT |
| PATCH | `/categories/:id` | `id: UUID; body: Dto.UpdateCategoryDto` | `UpdateCategoryOutput` | OWNER, ADMIN, MANAGER |

## catalog\combos\combos

[Input DTO](../backend/src/modules/catalog\combos\combos.dto.ts) / [Response](../backend/src/modules/catalog\combos\combos.response.ts)

| Method | URL | Input | Output | Default roles |
| --- | --- | --- | --- | --- |
| GET | `/combos/export` | `query: Queries.ComboQueryDto` | `ExportCombosOutput` | OWNER, ADMIN, MANAGER |
| GET | `/combos` | `query: Queries.ComboQueryDto` | `ListCombosOutput` | OWNER, ADMIN, MANAGER, WAREHOUSE, PURCHASING, SALES, CASHIER, ACCOUNTANT |
| POST | `/combos` | `body: Dto.CreateComboDto` | `CreateComboOutput` | OWNER, ADMIN, MANAGER |
| GET | `/combos/:id/availability` | `id: UUID; query: Queries.ComboAvailabilityQueryDto` | `GetComboAvailabilityOutput` | OWNER, ADMIN, MANAGER, WAREHOUSE, PURCHASING, SALES, CASHIER, ACCOUNTANT |
| PATCH | `/combos/:id/status` | `id: UUID; body: Dto.UpdateComboStatusDto` | `UpdateComboStatusOutput` | OWNER, ADMIN, MANAGER |
| PUT | `/combos/:id/items` | `id: UUID; body: Dto.ReplaceComboItemsDto` | `ReplaceComboItemsOutput` | OWNER, ADMIN, MANAGER |
| POST | `/combos/:id/items` | `id: UUID; body: Dto.AddComboItemDto` | `AddComboItemOutput` | OWNER, ADMIN, MANAGER |
| GET | `/combos/:id` | `id: UUID` | `GetComboOutput` | OWNER, ADMIN, MANAGER, WAREHOUSE, PURCHASING, SALES, CASHIER, ACCOUNTANT |
| PATCH | `/combos/:id` | `id: UUID; body: Dto.UpdateComboDto` | `UpdateComboOutput` | OWNER, ADMIN, MANAGER |
| PATCH | `/combos/:id/items/:itemId` | `id: UUID; itemId: UUID; body: Dto.UpdateComboItemDto` | `UpdateComboItemOutput` | OWNER, ADMIN, MANAGER |
| DELETE | `/combos/:id/items/:itemId` | `id: UUID; itemId: UUID; body: Dto.RemoveComboItemDto` | `RemoveComboItemOutput` | OWNER, ADMIN, MANAGER |

## catalog\products\products

[Input DTO](../backend/src/modules/catalog\products\products.dto.ts) / [Response](../backend/src/modules/catalog\products\products.response.ts)

| Method | URL | Input | Output | Default roles |
| --- | --- | --- | --- | --- |
| GET | `/products/lookup` | `query: Queries.ProductQueryDto` | `LookupProductOutput` | OWNER, ADMIN, MANAGER, WAREHOUSE, PURCHASING, SALES, CASHIER, ACCOUNTANT |
| POST | `/products/import` | `body: Dto.ImportProductsDto; file?: UploadedAsset` | `ImportProductsOutput` | OWNER, ADMIN, MANAGER |
| GET | `/products/export` | `query: Queries.ProductQueryDto` | `ExportProductsOutput` | OWNER, ADMIN, MANAGER |
| GET | `/products` | `query: Queries.ProductQueryDto` | `ListProductsOutput` | OWNER, ADMIN, MANAGER, WAREHOUSE, PURCHASING, SALES, CASHIER, ACCOUNTANT |
| POST | `/products` | `body: Dto.CreateProductDto` | `CreateProductOutput` | OWNER, ADMIN, MANAGER |
| GET | `/products/:id/stock-by-warehouse` | `id: UUID; query: Queries.InventoryQueryDto` | `ListProductStockByWarehouseOutput` | OWNER, ADMIN, MANAGER, WAREHOUSE, PURCHASING, SALES, CASHIER, ACCOUNTANT |
| GET | `/products/:id/stock-by-branch` | `id: UUID` | `ListProductStockByBranchOutput` | OWNER, ADMIN, MANAGER, WAREHOUSE, PURCHASING, SALES, CASHIER, ACCOUNTANT |
| GET | `/products/:id/stock-history` | `id: UUID; query: Queries.InventoryTransactionQueryDto` | `ListProductStockHistoryOutput` | OWNER, ADMIN, MANAGER, WAREHOUSE, PURCHASING, SALES, CASHIER, ACCOUNTANT |
| PATCH | `/products/:id/status` | `id: UUID; body: Dto.UpdateProductStatusDto` | `UpdateProductStatusOutput` | OWNER, ADMIN, MANAGER |
| POST | `/products/:id/images` | `id: UUID; body: Dto.UploadProductImageDto; file?: UploadedAsset` | `UploadProductImageOutput` | OWNER, ADMIN, MANAGER |
| GET | `/products/:id/stock` | `id: UUID` | `GetProductStockOutput` | OWNER, ADMIN, MANAGER, WAREHOUSE, PURCHASING, SALES, CASHIER, ACCOUNTANT |
| GET | `/products/:id` | `id: UUID` | `GetProductOutput` | OWNER, ADMIN, MANAGER, WAREHOUSE, PURCHASING, SALES, CASHIER, ACCOUNTANT |
| PATCH | `/products/:id` | `id: UUID; body: Dto.UpdateProductDto` | `UpdateProductOutput` | OWNER, ADMIN, MANAGER |
| DELETE | `/products/:id/images/:imageId` | `id: UUID; imageId: UUID; body: Dto.DeleteProductImageDto` | `DeleteProductImageOutput` | OWNER, ADMIN, MANAGER |

## finance\cash-settlements\cash-settlements

[Input DTO](../backend/src/modules/finance\cash-settlements\cash-settlements.dto.ts) / [Response](../backend/src/modules/finance\cash-settlements\cash-settlements.response.ts)

| Method | URL | Input | Output | Default roles |
| --- | --- | --- | --- | --- |
| GET | `/cash-settlements/preview` | `query: Queries.SettlementPreviewQueryDto` | `PreviewSettlementOutput` | OWNER, ADMIN, MANAGER, CASHIER, ACCOUNTANT |
| GET | `/cash-settlements/export` | `query: Queries.CashSettlementQueryDto` | `ExportSettlementsOutput` | OWNER, ADMIN, MANAGER, ACCOUNTANT |
| GET | `/cash-settlements/today` | `query: Queries.TodaySettlementsQueryDto` | `GetTodaySettlementsOutput` | OWNER, ADMIN, MANAGER, CASHIER, ACCOUNTANT |
| GET | `/cash-settlements` | `query: Queries.CashSettlementQueryDto` | `ListSettlementsOutput` | OWNER, ADMIN, MANAGER, CASHIER, ACCOUNTANT |
| POST | `/cash-settlements` | `body: Dto.CreateSettlementDto` | `CreateSettlementOutput` | OWNER, ADMIN, MANAGER, CASHIER |
| POST | `/cash-settlements/:id/close` | `id: UUID; body: Dto.CloseSettlementDto` | `CloseSettlementOutput` | OWNER, ADMIN, MANAGER, CASHIER |
| GET | `/cash-settlements/:id` | `id: UUID` | `GetSettlementOutput` | OWNER, ADMIN, MANAGER, CASHIER, ACCOUNTANT |

## finance\cashbook\cashbook

[Input DTO](../backend/src/modules/finance\cashbook\cashbook.dto.ts) / [Response](../backend/src/modules/finance\cashbook\cashbook.response.ts)

| Method | URL | Input | Output | Default roles |
| --- | --- | --- | --- | --- |
| GET | `/cashbook/summary` | `query: Queries.CashbookEntryQueryDto` | `GetCashbookSummaryOutput` | OWNER, ADMIN, MANAGER, CASHIER, ACCOUNTANT |
| POST | `/cashbook/expense` | `body: Dto.CreateCashExpenseDto` | `CreateCashExpenseOutput` | OWNER, ADMIN, MANAGER, ACCOUNTANT |
| POST | `/cashbook/income` | `body: Dto.CreateCashIncomeDto` | `CreateCashIncomeOutput` | OWNER, ADMIN, MANAGER, ACCOUNTANT |
| GET | `/cashbook/export` | `query: Queries.CashbookEntryQueryDto` | `ExportCashbookOutput` | OWNER, ADMIN, MANAGER, ACCOUNTANT |
| GET | `/cashbook` | `query: Queries.CashbookEntryQueryDto` | `ListCashbookOutput` | OWNER, ADMIN, MANAGER, CASHIER, ACCOUNTANT |
| POST | `/cashbook/:id/cancel` | `id: UUID; body: Dto.CancelCashbookEntryDto` | `CancelCashbookEntryOutput` | OWNER, ADMIN, MANAGER, ACCOUNTANT |
| GET | `/cashbook/:id` | `id: UUID` | `GetCashbookEntryOutput` | OWNER, ADMIN, MANAGER, CASHIER, ACCOUNTANT |
| PATCH | `/cashbook/:id` | `id: UUID; body: Dto.UpdateCashbookEntryDto` | `UpdateCashbookEntryOutput` | OWNER, ADMIN, MANAGER, ACCOUNTANT |

## finance\payments\payments

[Input DTO](../backend/src/modules/finance\payments\payments.dto.ts) / [Response](../backend/src/modules/finance\payments\payments.response.ts)

| Method | URL | Input | Output | Default roles |
| --- | --- | --- | --- | --- |
| GET | `/payments/summary` | `query: Queries.PaymentQueryDto` | `GetPaymentSummaryOutput` | OWNER, ADMIN, MANAGER, CASHIER, ACCOUNTANT |
| GET | `/payments` | `query: Queries.PaymentQueryDto` | `ListPaymentsOutput` | OWNER, ADMIN, MANAGER, CASHIER, ACCOUNTANT |
| POST | `/orders/:id/payments` | `id: UUID; body: Dto.AddOrderPaymentDto` | `AddOrderPaymentOutput` | OWNER, ADMIN, MANAGER, CASHIER, ACCOUNTANT |
| POST | `/payments/:id/cancel` | `id: UUID; body: Dto.CancelPaymentDto` | `CancelPaymentOutput` | OWNER, ADMIN, MANAGER, ACCOUNTANT |
| GET | `/payments/:id` | `id: UUID` | `GetPaymentOutput` | OWNER, ADMIN, MANAGER, CASHIER, ACCOUNTANT |

## fulfillment\deliveries\deliveries

[Input DTO](../backend/src/modules/fulfillment\deliveries\deliveries.dto.ts) / [Response](../backend/src/modules/fulfillment\deliveries\deliveries.response.ts)

| Method | URL | Input | Output | Default roles |
| --- | --- | --- | --- | --- |
| GET | `/deliveries/export` | `query: Queries.DeliveryQueryDto` | `ExportDeliveriesOutput` | OWNER, ADMIN, MANAGER |
| GET | `/deliveries/my` | `query: Queries.DeliveryQueryDto` | `ListMyDeliveriesOutput` | OWNER, ADMIN, MANAGER, DELIVERY |
| GET | `/deliveries` | `query: Queries.DeliveryQueryDto` | `ListDeliveriesOutput` | OWNER, ADMIN, MANAGER, WAREHOUSE |
| POST | `/deliveries` | `body: Dto.CreateDeliveryDto` | `CreateDeliveryOutput` | OWNER, ADMIN, MANAGER |
| POST | `/deliveries/:id/unassign` | `id: UUID; body: Dto.UnassignDeliveryDto` | `UnassignDeliveryOutput` | OWNER, ADMIN, MANAGER |
| POST | `/deliveries/:id/complete` | `id: UUID; body: Dto.CompleteDeliveryDto` | `CompleteDeliveryOutput` | OWNER, ADMIN, MANAGER, DELIVERY |
| POST | `/deliveries/:id/assign` | `id: UUID; body: Dto.AssignDeliveryDto` | `AssignDeliveryOutput` | OWNER, ADMIN, MANAGER |
| POST | `/deliveries/:id/cancel` | `id: UUID; body: Dto.CancelDeliveryDto` | `CancelDeliveryOutput` | OWNER, ADMIN, MANAGER |
| POST | `/deliveries/:id/start` | `id: UUID; body: Dto.StartDeliveryDto` | `StartDeliveryOutput` | OWNER, ADMIN, MANAGER, DELIVERY |
| POST | `/deliveries/:id/fail` | `id: UUID; body: Dto.FailDeliveryDto` | `FailDeliveryOutput` | OWNER, ADMIN, MANAGER, DELIVERY |
| GET | `/deliveries/:id` | `id: UUID` | `GetDeliveryOutput` | OWNER, ADMIN, MANAGER, WAREHOUSE |
| PATCH | `/deliveries/:id` | `id: UUID; body: Dto.UpdateDeliveryDto` | `UpdateDeliveryOutput` | OWNER, ADMIN, MANAGER |

## fulfillment\invoices\invoices

[Input DTO](../backend/src/modules/fulfillment\invoices\invoices.dto.ts) / [Response](../backend/src/modules/fulfillment\invoices\invoices.response.ts)

| Method | URL | Input | Output | Default roles |
| --- | --- | --- | --- | --- |
| GET | `/invoices/export` | `query: Queries.InvoiceQueryDto` | `ExportInvoicesOutput` | OWNER, ADMIN, MANAGER, ACCOUNTANT |
| GET | `/invoices` | `query: Queries.InvoiceQueryDto` | `ListInvoicesOutput` | OWNER, ADMIN, MANAGER, SALES, ACCOUNTANT |
| POST | `/orders/:orderId/invoice` | `orderId: UUID; body: Dto.CreateOrderInvoiceDto` | `CreateOrderInvoiceOutput` | OWNER, ADMIN, MANAGER, SALES, ACCOUNTANT |
| POST | `/invoices/:id/cancel` | `id: UUID; body: Dto.CancelInvoiceDto` | `CancelInvoiceOutput` | OWNER, ADMIN, MANAGER, ACCOUNTANT |
| POST | `/invoices/:id/issue` | `id: UUID; body: Dto.IssueInvoiceDto` | `IssueInvoiceOutput` | OWNER, ADMIN, MANAGER, SALES, ACCOUNTANT |
| GET | `/invoices/:id/print` | `id: UUID` | `PrintInvoiceOutput` | OWNER, ADMIN, MANAGER, SALES, ACCOUNTANT |
| GET | `/invoices/:id` | `id: UUID` | `GetInvoiceOutput` | OWNER, ADMIN, MANAGER, SALES, ACCOUNTANT |

## fulfillment\returns\returns

[Input DTO](../backend/src/modules/fulfillment\returns\returns.dto.ts) / [Response](../backend/src/modules/fulfillment\returns\returns.response.ts)

| Method | URL | Input | Output | Default roles |
| --- | --- | --- | --- | --- |
| GET | `/returns/export` | `query: Queries.SaleReturnQueryDto` | `ExportReturnsOutput` | OWNER, ADMIN, MANAGER |
| GET | `/returns` | `query: Queries.SaleReturnQueryDto` | `ListReturnsOutput` | OWNER, ADMIN, MANAGER, WAREHOUSE, SALES, CASHIER, ACCOUNTANT |
| POST | `/returns` | `body: Dto.CreateReturnDto` | `CreateReturnOutput` | OWNER, ADMIN, MANAGER, SALES |
| GET | `/returns/:id/inventory-transactions` | `id: UUID; query: Queries.InventoryTransactionQueryDto` | `ListReturnInventoryTransactionsOutput` | OWNER, ADMIN, MANAGER, WAREHOUSE, SALES, CASHIER, ACCOUNTANT |
| POST | `/returns/:id/complete` | `id: UUID; body: Dto.CompleteReturnDto` | `CompleteReturnOutput` | OWNER, ADMIN, MANAGER |
| POST | `/returns/:id/confirm` | `id: UUID; body: Dto.ConfirmReturnDto` | `ConfirmReturnOutput` | OWNER, ADMIN, MANAGER |
| POST | `/returns/:id/receive` | `id: UUID; body: Dto.ReceiveReturnDto` | `ReceiveReturnOutput` | OWNER, ADMIN, MANAGER, WAREHOUSE |
| POST | `/returns/:id/refund` | `id: UUID; body: Dto.RefundReturnDto` | `RefundReturnOutput` | OWNER, ADMIN, MANAGER, ACCOUNTANT |
| POST | `/returns/:id/cancel` | `id: UUID; body: Dto.CancelReturnDto` | `CancelReturnOutput` | OWNER, ADMIN, MANAGER |
| POST | `/returns/:id/items` | `id: UUID; body: Dto.AddReturnItemDto` | `AddReturnItemOutput` | OWNER, ADMIN, MANAGER, SALES |
| GET | `/returns/:id` | `id: UUID` | `GetReturnOutput` | OWNER, ADMIN, MANAGER, WAREHOUSE, SALES, CASHIER, ACCOUNTANT |
| PATCH | `/returns/:id` | `id: UUID; body: Dto.UpdateReturnDto` | `UpdateReturnOutput` | OWNER, ADMIN, MANAGER, SALES |
| PATCH | `/returns/:id/items/:itemId` | `id: UUID; itemId: UUID; body: Dto.UpdateReturnItemDto` | `UpdateReturnItemOutput` | OWNER, ADMIN, MANAGER, SALES |
| DELETE | `/returns/:id/items/:itemId` | `id: UUID; itemId: UUID; body: Dto.RemoveReturnItemDto` | `RemoveReturnItemOutput` | OWNER, ADMIN, MANAGER, SALES |

## inventory\inventory\inventory

[Input DTO](../backend/src/modules/inventory\inventory\inventory.dto.ts) / [Response](../backend/src/modules/inventory\inventory\inventory.response.ts)

| Method | URL | Input | Output | Default roles |
| --- | --- | --- | --- | --- |
| POST | `/inventory/check-availability` | `body: Dto.CheckAvailabilityDto` | `CheckAvailabilityOutput` | OWNER, ADMIN, MANAGER, WAREHOUSE |
| GET | `/inventory/out-of-stock` | `query: Queries.InventoryQueryDto` | `ListOutOfStockOutput` | OWNER, ADMIN, MANAGER, WAREHOUSE, PURCHASING, SALES |
| GET | `/inventory/transactions` | `query: Queries.InventoryTransactionQueryDto` | `ListInventoryTransactionsOutput` | OWNER, ADMIN, MANAGER, WAREHOUSE, PURCHASING, SALES |
| GET | `/inventory/low-stock` | `query: Queries.InventoryQueryDto` | `ListLowStockOutput` | OWNER, ADMIN, MANAGER, WAREHOUSE, PURCHASING, SALES |
| GET | `/inventory/export` | `query: Queries.InventoryQueryDto` | `ExportInventoryOutput` | OWNER, ADMIN, MANAGER, WAREHOUSE |
| GET | `/inventory` | `query: Queries.InventoryQueryDto` | `ListInventoryOutput` | OWNER, ADMIN, MANAGER, WAREHOUSE, PURCHASING, SALES |
| GET | `/inventory/products/:productId/card` | `productId: UUID; query: Queries.InventoryTransactionQueryDto` | `GetProductStockCardOutput` | OWNER, ADMIN, MANAGER, WAREHOUSE, PURCHASING, SALES |
| GET | `/inventory/transactions/:id` | `id: UUID` | `GetInventoryTransactionOutput` | OWNER, ADMIN, MANAGER, WAREHOUSE, PURCHASING, SALES |
| GET | `/inventory/warehouses/:warehouseId/products/:productId` | `warehouseId: UUID; productId: UUID` | `GetWarehouseProductStockOutput` | OWNER, ADMIN, MANAGER, WAREHOUSE, PURCHASING, SALES |

## inventory\purchases\purchases

[Input DTO](../backend/src/modules/inventory\purchases\purchases.dto.ts) / [Response](../backend/src/modules/inventory\purchases\purchases.response.ts)

| Method | URL | Input | Output | Default roles |
| --- | --- | --- | --- | --- |
| GET | `/purchases/export` | `query: Queries.PurchaseQueryDto` | `ExportPurchasesOutput` | OWNER, ADMIN, MANAGER, PURCHASING, ACCOUNTANT |
| GET | `/purchases` | `query: Queries.PurchaseQueryDto` | `ListPurchasesOutput` | OWNER, ADMIN, MANAGER, WAREHOUSE, PURCHASING, ACCOUNTANT |
| POST | `/purchases` | `body: Dto.CreatePurchaseDto` | `CreatePurchaseOutput` | OWNER, ADMIN, MANAGER, PURCHASING |
| GET | `/purchases/:id/inventory-transactions` | `id: UUID; query: Queries.InventoryTransactionQueryDto` | `ListPurchaseInventoryTransactionsOutput` | OWNER, ADMIN, MANAGER, WAREHOUSE, PURCHASING, ACCOUNTANT |
| POST | `/purchases/:id/calculate` | `id: UUID; body: Dto.CalculatePurchaseDto` | `CalculatePurchaseOutput` | OWNER, ADMIN, MANAGER, PURCHASING |
| POST | `/purchases/:id/complete` | `id: UUID; body: Dto.CompletePurchaseDto` | `CompletePurchaseOutput` | OWNER, ADMIN, MANAGER, WAREHOUSE |
| POST | `/purchases/:id/confirm` | `id: UUID; body: Dto.ConfirmPurchaseDto` | `ConfirmPurchaseOutput` | OWNER, ADMIN, MANAGER, PURCHASING |
| POST | `/purchases/:id/cancel` | `id: UUID; body: Dto.CancelPurchaseDto` | `CancelPurchaseOutput` | OWNER, ADMIN, MANAGER, PURCHASING |
| POST | `/purchases/:id/items` | `id: UUID; body: Dto.AddPurchaseItemDto` | `AddPurchaseItemOutput` | OWNER, ADMIN, MANAGER, PURCHASING |
| GET | `/purchases/:id` | `id: UUID` | `GetPurchaseOutput` | OWNER, ADMIN, MANAGER, WAREHOUSE, PURCHASING, ACCOUNTANT |
| PATCH | `/purchases/:id` | `id: UUID; body: Dto.UpdatePurchaseDto` | `UpdatePurchaseOutput` | OWNER, ADMIN, MANAGER, PURCHASING |
| PATCH | `/purchases/:id/items/:itemId` | `id: UUID; itemId: UUID; body: Dto.UpdatePurchaseItemDto` | `UpdatePurchaseItemOutput` | OWNER, ADMIN, MANAGER, PURCHASING |
| DELETE | `/purchases/:id/items/:itemId` | `id: UUID; itemId: UUID; body: Dto.RemovePurchaseItemDto` | `RemovePurchaseItemOutput` | OWNER, ADMIN, MANAGER, PURCHASING |

## inventory\stock-adjustments\stock-adjustments

[Input DTO](../backend/src/modules/inventory\stock-adjustments\stock-adjustments.dto.ts) / [Response](../backend/src/modules/inventory\stock-adjustments\stock-adjustments.response.ts)

| Method | URL | Input | Output | Default roles |
| --- | --- | --- | --- | --- |
| GET | `/stock-adjustments/export` | `query: Queries.StockAdjustmentQueryDto` | `ExportStockAdjustmentsOutput` | OWNER, ADMIN, MANAGER, WAREHOUSE |
| GET | `/stock-adjustments` | `query: Queries.StockAdjustmentQueryDto` | `ListStockAdjustmentsOutput` | OWNER, ADMIN, MANAGER, WAREHOUSE |
| POST | `/stock-adjustments` | `body: Dto.CreateStockAdjustmentDto` | `CreateStockAdjustmentOutput` | OWNER, ADMIN, MANAGER, WAREHOUSE |
| GET | `/stock-adjustments/:id/inventory-transactions` | `id: UUID; query: Queries.InventoryTransactionQueryDto` | `ListStockAdjustmentInventoryTransactionsOutput` | OWNER, ADMIN, MANAGER, WAREHOUSE |
| POST | `/stock-adjustments/:id/confirm` | `id: UUID; body: Dto.ConfirmStockAdjustmentDto` | `ConfirmStockAdjustmentOutput` | OWNER, ADMIN, MANAGER, WAREHOUSE |
| POST | `/stock-adjustments/:id/cancel` | `id: UUID; body: Dto.CancelStockAdjustmentDto` | `CancelStockAdjustmentOutput` | OWNER, ADMIN, MANAGER, WAREHOUSE |
| POST | `/stock-adjustments/:id/items` | `id: UUID; body: Dto.AddStockAdjustmentItemDto` | `AddStockAdjustmentItemOutput` | OWNER, ADMIN, MANAGER, WAREHOUSE |
| POST | `/stock-adjustments/:id/post` | `id: UUID; body: Dto.PostStockAdjustmentDto` | `PostStockAdjustmentOutput` | OWNER, ADMIN, MANAGER, WAREHOUSE |
| GET | `/stock-adjustments/:id` | `id: UUID` | `GetStockAdjustmentOutput` | OWNER, ADMIN, MANAGER, WAREHOUSE |
| PATCH | `/stock-adjustments/:id` | `id: UUID; body: Dto.UpdateStockAdjustmentDto` | `UpdateStockAdjustmentOutput` | OWNER, ADMIN, MANAGER, WAREHOUSE |
| PATCH | `/stock-adjustments/:id/items/:itemId` | `id: UUID; itemId: UUID; body: Dto.UpdateStockAdjustmentItemDto` | `UpdateStockAdjustmentItemOutput` | OWNER, ADMIN, MANAGER, WAREHOUSE |
| DELETE | `/stock-adjustments/:id/items/:itemId` | `id: UUID; itemId: UUID; body: Dto.RemoveStockAdjustmentItemDto` | `RemoveStockAdjustmentItemOutput` | OWNER, ADMIN, MANAGER, WAREHOUSE |

## inventory\stock-transfers\stock-transfers

[Input DTO](../backend/src/modules/inventory\stock-transfers\stock-transfers.dto.ts) / [Response](../backend/src/modules/inventory\stock-transfers\stock-transfers.response.ts)

| Method | URL | Input | Output | Default roles |
| --- | --- | --- | --- | --- |
| GET | `/stock-transfers/export` | `query: Queries.StockTransferQueryDto` | `ExportStockTransfersOutput` | OWNER, ADMIN, MANAGER, WAREHOUSE |
| GET | `/stock-transfers` | `query: Queries.StockTransferQueryDto` | `ListStockTransfersOutput` | OWNER, ADMIN, MANAGER, WAREHOUSE |
| POST | `/stock-transfers` | `body: Dto.CreateStockTransferDto` | `CreateStockTransferOutput` | OWNER, ADMIN, MANAGER, WAREHOUSE |
| GET | `/stock-transfers/:id/inventory-transactions` | `id: UUID; query: Queries.InventoryTransactionQueryDto` | `ListStockTransferInventoryTransactionsOutput` | OWNER, ADMIN, MANAGER, WAREHOUSE |
| POST | `/stock-transfers/:id/receive` | `id: UUID; body: Dto.ReceiveStockTransferDto` | `ReceiveStockTransferOutput` | OWNER, ADMIN, MANAGER, WAREHOUSE |
| POST | `/stock-transfers/:id/cancel` | `id: UUID; body: Dto.CancelStockTransferDto` | `CancelStockTransferOutput` | OWNER, ADMIN, MANAGER, WAREHOUSE |
| POST | `/stock-transfers/:id/items` | `id: UUID; body: Dto.AddStockTransferItemDto` | `AddStockTransferItemOutput` | OWNER, ADMIN, MANAGER, WAREHOUSE |
| POST | `/stock-transfers/:id/check` | `id: UUID; body: Dto.CheckStockTransferDto` | `CheckStockTransferOutput` | OWNER, ADMIN, MANAGER, WAREHOUSE |
| POST | `/stock-transfers/:id/send` | `id: UUID; body: Dto.SendStockTransferDto` | `SendStockTransferOutput` | OWNER, ADMIN, MANAGER, WAREHOUSE |
| GET | `/stock-transfers/:id` | `id: UUID` | `GetStockTransferOutput` | OWNER, ADMIN, MANAGER, WAREHOUSE |
| PATCH | `/stock-transfers/:id` | `id: UUID; body: Dto.UpdateStockTransferDto` | `UpdateStockTransferOutput` | OWNER, ADMIN, MANAGER, WAREHOUSE |
| PATCH | `/stock-transfers/:id/items/:itemId` | `id: UUID; itemId: UUID; body: Dto.UpdateStockTransferItemDto` | `UpdateStockTransferItemOutput` | OWNER, ADMIN, MANAGER, WAREHOUSE |
| DELETE | `/stock-transfers/:id/items/:itemId` | `id: UUID; itemId: UUID; body: Dto.RemoveStockTransferItemDto` | `RemoveStockTransferItemOutput` | OWNER, ADMIN, MANAGER, WAREHOUSE |

## organization\branches\branches

[Input DTO](../backend/src/modules/organization\branches\branches.dto.ts) / [Response](../backend/src/modules/organization\branches\branches.response.ts)

| Method | URL | Input | Output | Default roles |
| --- | --- | --- | --- | --- |
| GET | `/branches` | `query: Queries.BranchQueryDto` | `ListBranchesOutput` | OWNER, ADMIN, MANAGER, WAREHOUSE, PURCHASING, SALES, CASHIER, ACCOUNTANT |
| POST | `/branches` | `body: Dto.CreateBranchDto` | `CreateBranchOutput` | OWNER, ADMIN |
| GET | `/branches/:id/summary` | `id: UUID` | `GetBranchSummaryOutput` | OWNER, ADMIN, MANAGER, WAREHOUSE, PURCHASING, SALES, CASHIER, ACCOUNTANT |
| PATCH | `/branches/:id/status` | `id: UUID; body: Dto.UpdateBranchStatusDto` | `UpdateBranchStatusOutput` | OWNER, ADMIN |
| GET | `/branches/:id/users` | `id: UUID; query: Queries.UserQueryDto` | `ListBranchUsersOutput` | OWNER, ADMIN, MANAGER, WAREHOUSE, PURCHASING, SALES, CASHIER, ACCOUNTANT |
| GET | `/branches/:id` | `id: UUID` | `GetBranchOutput` | OWNER, ADMIN, MANAGER, WAREHOUSE, PURCHASING, SALES, CASHIER, ACCOUNTANT |
| PATCH | `/branches/:id` | `id: UUID; body: Dto.UpdateBranchDto` | `UpdateBranchOutput` | OWNER, ADMIN |

## organization\employee-schedules\employee-schedules

[Input DTO](../backend/src/modules/organization\employee-schedules\employee-schedules.dto.ts) / [Response](../backend/src/modules/organization\employee-schedules\employee-schedules.response.ts)

| Method | URL | Input | Output | Default roles |
| --- | --- | --- | --- | --- |
| GET | `/employee-schedules` | `query: Queries.EmployeeScheduleQueryDto` | `ListEmployeeSchedulesOutput` | OWNER, ADMIN, MANAGER |
| POST | `/employee-schedules` | `body: Dto.CreateEmployeeScheduleDto` | `CreateEmployeeScheduleOutput` | OWNER, ADMIN, MANAGER |
| GET | `/employee-schedules/:id` | `id: UUID` | `GetEmployeeScheduleOutput` | OWNER, ADMIN, MANAGER |
| PATCH | `/employee-schedules/:id` | `id: UUID; body: Dto.UpdateEmployeeScheduleDto` | `UpdateEmployeeScheduleOutput` | OWNER, ADMIN, MANAGER |
| DELETE | `/employee-schedules/:id` | `id: UUID; body: Dto.DeleteEmployeeScheduleDto` | `DeleteEmployeeScheduleOutput` | OWNER, ADMIN, MANAGER |

## organization\holidays\holidays

[Input DTO](../backend/src/modules/organization\holidays\holidays.dto.ts) / [Response](../backend/src/modules/organization\holidays\holidays.response.ts)

| Method | URL | Input | Output | Default roles |
| --- | --- | --- | --- | --- |
| GET | `/holidays` | `query: Queries.HolidayQueryDto` | `ListHolidaysOutput` | OWNER, ADMIN, MANAGER |
| POST | `/holidays` | `body: Dto.CreateHolidayDto` | `CreateHolidayOutput` | OWNER, ADMIN, MANAGER |
| GET | `/holidays/:id` | `id: UUID` | `GetHolidayOutput` | OWNER, ADMIN, MANAGER |
| PATCH | `/holidays/:id` | `id: UUID; body: Dto.UpdateHolidayDto` | `UpdateHolidayOutput` | OWNER, ADMIN, MANAGER |
| DELETE | `/holidays/:id` | `id: UUID; body: Dto.DeleteHolidayDto` | `DeleteHolidayOutput` | OWNER, ADMIN, MANAGER |

## organization\warehouses\warehouses

[Input DTO](../backend/src/modules/organization\warehouses\warehouses.dto.ts) / [Response](../backend/src/modules/organization\warehouses\warehouses.response.ts)

| Method | URL | Input | Output | Default roles |
| --- | --- | --- | --- | --- |
| GET | `/warehouses` | `query: Queries.WarehouseQueryDto` | `ListWarehousesOutput` | OWNER, ADMIN, MANAGER, WAREHOUSE, PURCHASING, SALES, CASHIER, ACCOUNTANT |
| POST | `/warehouses` | `body: Dto.CreateWarehouseDto` | `CreateWarehouseOutput` | OWNER, ADMIN |
| GET | `/branches/:branchId/warehouses` | `branchId: UUID; query: Queries.WarehouseQueryDto` | `ListBranchWarehousesOutput` | OWNER, ADMIN, MANAGER, WAREHOUSE, PURCHASING, SALES, CASHIER, ACCOUNTANT |
| GET | `/warehouses/:id/inventory` | `id: UUID; query: Queries.InventoryQueryDto` | `ListWarehouseInventoryOutput` | OWNER, ADMIN, MANAGER, WAREHOUSE, PURCHASING, SALES, CASHIER, ACCOUNTANT |
| GET | `/warehouses/:id/summary` | `id: UUID` | `GetWarehouseSummaryOutput` | OWNER, ADMIN, MANAGER, WAREHOUSE, PURCHASING, SALES, CASHIER, ACCOUNTANT |
| PATCH | `/warehouses/:id/status` | `id: UUID; body: Dto.UpdateWarehouseStatusDto` | `UpdateWarehouseStatusOutput` | OWNER, ADMIN |
| PATCH | `/warehouses/:id/branch` | `id: UUID; body: Dto.MoveWarehouseToBranchDto` | `MoveWarehouseToBranchOutput` | OWNER, ADMIN |
| GET | `/warehouses/:id` | `id: UUID` | `GetWarehouseOutput` | OWNER, ADMIN, MANAGER, WAREHOUSE, PURCHASING, SALES, CASHIER, ACCOUNTANT |
| PATCH | `/warehouses/:id` | `id: UUID; body: Dto.UpdateWarehouseDto` | `UpdateWarehouseOutput` | OWNER, ADMIN |

## partners\customers\customers

[Input DTO](../backend/src/modules/partners\customers\customers.dto.ts) / [Response](../backend/src/modules/partners\customers\customers.response.ts)

| Method | URL | Input | Output | Default roles |
| --- | --- | --- | --- | --- |
| POST | `/customers/import` | `body: Dto.ImportCustomersDto; file?: UploadedAsset` | `ImportCustomersOutput` | OWNER, ADMIN, MANAGER |
| GET | `/customers/export` | `query: Queries.CustomerQueryDto` | `ExportCustomersOutput` | OWNER, ADMIN, MANAGER |
| GET | `/customers` | `query: Queries.CustomerQueryDto` | `ListCustomersOutput` | OWNER, ADMIN, MANAGER, SALES, CASHIER, ACCOUNTANT |
| POST | `/customers` | `body: Dto.CreateCustomerDto` | `CreateCustomerOutput` | OWNER, ADMIN, MANAGER, SALES, CASHIER |
| GET | `/customers/:id/returns` | `id: UUID; query: Queries.SaleReturnQueryDto` | `ListCustomerReturnsOutput` | OWNER, ADMIN, MANAGER, SALES, CASHIER, ACCOUNTANT |
| GET | `/customers/:id/summary` | `id: UUID` | `GetCustomerSummaryOutput` | OWNER, ADMIN, MANAGER, SALES, CASHIER, ACCOUNTANT |
| PATCH | `/customers/:id/status` | `id: UUID; body: Dto.UpdateCustomerStatusDto` | `UpdateCustomerStatusOutput` | OWNER, ADMIN, MANAGER |
| GET | `/customers/:id/orders` | `id: UUID; query: Queries.OrderQueryDto` | `ListCustomerOrdersOutput` | OWNER, ADMIN, MANAGER, SALES, CASHIER, ACCOUNTANT |
| GET | `/customers/:id` | `id: UUID` | `GetCustomerOutput` | OWNER, ADMIN, MANAGER, SALES, CASHIER, ACCOUNTANT |
| PATCH | `/customers/:id` | `id: UUID; body: Dto.UpdateCustomerDto` | `UpdateCustomerOutput` | OWNER, ADMIN, MANAGER, SALES, CASHIER |

## partners\suppliers\suppliers

[Input DTO](../backend/src/modules/partners\suppliers\suppliers.dto.ts) / [Response](../backend/src/modules/partners\suppliers\suppliers.response.ts)

| Method | URL | Input | Output | Default roles |
| --- | --- | --- | --- | --- |
| GET | `/suppliers/export` | `query: Queries.SupplierQueryDto` | `ExportSuppliersOutput` | OWNER, ADMIN, MANAGER, PURCHASING |
| GET | `/suppliers` | `query: Queries.SupplierQueryDto` | `ListSuppliersOutput` | OWNER, ADMIN, MANAGER, PURCHASING, ACCOUNTANT |
| POST | `/suppliers` | `body: Dto.CreateSupplierDto` | `CreateSupplierOutput` | OWNER, ADMIN, MANAGER, PURCHASING |
| GET | `/suppliers/:id/purchases` | `id: UUID; query: Queries.PurchaseQueryDto` | `ListSupplierPurchasesOutput` | OWNER, ADMIN, MANAGER, PURCHASING, ACCOUNTANT |
| GET | `/suppliers/:id/summary` | `id: UUID` | `GetSupplierSummaryOutput` | OWNER, ADMIN, MANAGER, PURCHASING, ACCOUNTANT |
| PATCH | `/suppliers/:id/status` | `id: UUID; body: Dto.UpdateSupplierStatusDto` | `UpdateSupplierStatusOutput` | OWNER, ADMIN, MANAGER, PURCHASING |
| GET | `/suppliers/:id` | `id: UUID` | `GetSupplierOutput` | OWNER, ADMIN, MANAGER, PURCHASING, ACCOUNTANT |
| PATCH | `/suppliers/:id` | `id: UUID; body: Dto.UpdateSupplierDto` | `UpdateSupplierOutput` | OWNER, ADMIN, MANAGER, PURCHASING |

## reporting\dashboard\dashboard

[Query DTO](../backend/src/modules/reporting\dashboard\dashboard.query.dto.ts) / [Response](../backend/src/modules/reporting\dashboard\dashboard.response.ts)

| Method | URL | Input | Output | Default roles |
| --- | --- | --- | --- | --- |
| GET | `/dashboard/branch-performance` | `query: Queries.SalesReportQueryDto` | `GetBranchPerformanceOutput` | OWNER, ADMIN, MANAGER |
| GET | `/dashboard/inventory-alerts` | `query: Queries.InventoryAlertsQueryDto` | `GetInventoryAlertsOutput` | OWNER, ADMIN, MANAGER |
| GET | `/dashboard/recent-orders` | `query: Queries.OrderQueryDto` | `ListRecentOrdersOutput` | OWNER, ADMIN, MANAGER |
| GET | `/dashboard/order-status` | `query: Queries.SalesReportQueryDto` | `GetOrderStatusChartOutput` | OWNER, ADMIN, MANAGER |
| GET | `/dashboard/overview` | `query: Queries.SalesReportQueryDto` | `GetDashboardOverviewOutput` | OWNER, ADMIN, MANAGER |
| GET | `/dashboard/products` | `query: Queries.ProductPerformanceQueryDto` | `GetProductPerformanceOutput` | OWNER, ADMIN, MANAGER |
| GET | `/dashboard/revenue` | `query: Queries.SalesReportQueryDto` | `GetRevenueChartOutput` | OWNER, ADMIN, MANAGER |

## reporting\reports\reports

[Query DTO](../backend/src/modules/reporting\reports\reports.query.dto.ts) / [Response](../backend/src/modules/reporting\reports\reports.response.ts)

| Method | URL | Input | Output | Default roles |
| --- | --- | --- | --- | --- |
| GET | `/reports/inventory-movements` | `query: Queries.InventoryMovementsReportQueryDto` | `GetInventoryMovementsReportOutput` | OWNER, ADMIN, MANAGER, ACCOUNTANT |
| GET | `/reports/inventory` | `query: Queries.InventoryValuationQueryDto` | `GetInventoryReportOutput` | OWNER, ADMIN, MANAGER, ACCOUNTANT |
| GET | `/reports/purchases` | `query: Queries.PurchasesReportQueryDto` | `GetPurchasesReportOutput` | OWNER, ADMIN, MANAGER, ACCOUNTANT |
| GET | `/reports/customers` | `query: Queries.SalesReportQueryDto` | `GetCustomersReportOutput` | OWNER, ADMIN, MANAGER, ACCOUNTANT |
| GET | `/reports/employees` | `query: Queries.SalesReportQueryDto` | `GetEmployeesReportOutput` | OWNER, ADMIN, MANAGER, ACCOUNTANT |
| GET | `/reports/products` | `query: Queries.ProductPerformanceQueryDto` | `GetProductsReportOutput` | OWNER, ADMIN, MANAGER, ACCOUNTANT |
| GET | `/reports/cashflow` | `query: Queries.SalesReportQueryDto` | `GetCashflowReportOutput` | OWNER, ADMIN, MANAGER, ACCOUNTANT |
| GET | `/reports/branches` | `query: Queries.SalesReportQueryDto` | `GetBranchesReportOutput` | OWNER, ADMIN, MANAGER, ACCOUNTANT |
| GET | `/reports/profit` | `query: Queries.SalesReportQueryDto` | `GetProfitReportOutput` | OWNER, ADMIN, MANAGER, ACCOUNTANT |
| GET | `/reports/sales` | `query: Queries.SalesReportQueryDto` | `GetSalesReportOutput` | OWNER, ADMIN, MANAGER, ACCOUNTANT |

## sales\orders\orders

[Input DTO](../backend/src/modules/sales\orders\orders.dto.ts) / [Response](../backend/src/modules/sales\orders\orders.response.ts)

| Method | URL | Input | Output | Default roles |
| --- | --- | --- | --- | --- |
| GET | `/orders/export` | `query: Queries.OrderQueryDto` | `ExportOrdersOutput` | OWNER, ADMIN, MANAGER, ACCOUNTANT |
| GET | `/orders` | `query: Queries.OrderQueryDto` | `ListOrdersOutput` | OWNER, ADMIN, MANAGER, WAREHOUSE, SALES, CASHIER, ACCOUNTANT |
| POST | `/orders` | `body: Dto.CreateOrderDto` | `CreateOrderOutput` | OWNER, ADMIN, MANAGER, SALES |
| GET | `/orders/:id/inventory-transactions` | `id: UUID; query: Queries.InventoryTransactionQueryDto` | `ListOrderInventoryTransactionsOutput` | OWNER, ADMIN, MANAGER, WAREHOUSE, SALES, CASHIER, ACCOUNTANT |
| POST | `/orders/:id/ready-to-deliver` | `id: UUID; body: Dto.MarkReadyToDeliverDto` | `MarkReadyToDeliverOutput` | OWNER, ADMIN, MANAGER, SALES |
| POST | `/orders/:id/start-packing` | `id: UUID; body: Dto.StartPackingDto` | `StartPackingOutput` | OWNER, ADMIN, MANAGER, SALES |
| POST | `/orders/:id/complete` | `id: UUID; body: Dto.CompleteOrderDto` | `CompleteOrderOutput` | OWNER, ADMIN, MANAGER |
| GET | `/orders/:id/payments` | `id: UUID; query: Queries.PaymentQueryDto` | `ListOrderPaymentsOutput` | OWNER, ADMIN, MANAGER, WAREHOUSE, SALES, CASHIER, ACCOUNTANT |
| GET | `/orders/:id/delivery` | `id: UUID` | `GetOrderDeliveryOutput` | OWNER, ADMIN, MANAGER, WAREHOUSE, SALES, CASHIER, ACCOUNTANT |
| POST | `/orders/:id/confirm` | `id: UUID; body: Dto.ConfirmOrderDto` | `ConfirmOrderOutput` | OWNER, ADMIN, MANAGER, SALES |
| GET | `/orders/:id/returns` | `id: UUID; query: Queries.SaleReturnQueryDto` | `ListOrderReturnsOutput` | OWNER, ADMIN, MANAGER, WAREHOUSE, SALES, CASHIER, ACCOUNTANT |
| GET | `/orders/:id/invoice` | `id: UUID` | `GetOrderInvoiceOutput` | OWNER, ADMIN, MANAGER, WAREHOUSE, SALES, CASHIER, ACCOUNTANT |
| POST | `/orders/:id/cancel` | `id: UUID; body: Dto.CancelOrderDto` | `CancelOrderOutput` | OWNER, ADMIN, MANAGER, SALES |
| GET | `/orders/:id` | `id: UUID` | `GetOrderOutput` | OWNER, ADMIN, MANAGER, WAREHOUSE, SALES, CASHIER, ACCOUNTANT |
| PATCH | `/orders/:id` | `id: UUID; body: Dto.UpdateOrderDto` | `UpdateOrderOutput` | OWNER, ADMIN, MANAGER, SALES |

## sales\pos\pos

[Input DTO](../backend/src/modules/sales\pos\pos.dto.ts) / [Response](../backend/src/modules/sales\pos\pos.response.ts)

| Method | URL | Input | Output | Default roles |
| --- | --- | --- | --- | --- |
| GET | `/pos/products/search` | `query: Queries.ProductQueryDto` | `SearchPosProductsOutput` | OWNER, ADMIN, MANAGER, SALES, CASHIER |
| GET | `/pos/orders/drafts` | `query: Queries.OrderQueryDto` | `ListPosDraftsOutput` | OWNER, ADMIN, MANAGER, SALES, CASHIER |
| GET | `/pos/context` | `None` | `GetPosContextOutput` | OWNER, ADMIN, MANAGER, SALES, CASHIER |
| POST | `/pos/orders` | `body: Dto.CreatePosOrderDto` | `CreatePosOrderOutput` | OWNER, ADMIN, MANAGER, SALES, CASHIER |
| POST | `/pos/orders/:id/promotion` | `id: UUID; body: Dto.ApplyPosPromotionDto` | `ApplyPosPromotionOutput` | OWNER, ADMIN, MANAGER, SALES, CASHIER |
| DELETE | `/pos/orders/:id/promotion` | `id: UUID; body: Dto.RemovePosPromotionDto` | `RemovePosPromotionOutput` | OWNER, ADMIN, MANAGER, SALES, CASHIER |
| POST | `/pos/orders/:id/calculate` | `id: UUID; body: Dto.CalculatePosOrderDto` | `CalculatePosOrderOutput` | OWNER, ADMIN, MANAGER, SALES, CASHIER |
| PATCH | `/pos/orders/:id/location` | `id: UUID; body: Dto.ChangePosLocationDto` | `ChangePosLocationOutput` | OWNER, ADMIN, MANAGER, SALES, CASHIER |
| PATCH | `/pos/orders/:id/customer` | `id: UUID; body: Dto.SetPosCustomerDto` | `SetPosCustomerOutput` | OWNER, ADMIN, MANAGER, SALES, CASHIER |
| PATCH | `/pos/orders/:id/discount` | `id: UUID; body: Dto.SetPosDiscountDto` | `SetPosDiscountOutput` | OWNER, ADMIN, MANAGER |
| POST | `/pos/orders/:id/cancel` | `id: UUID; body: Dto.CancelPosOrderDto` | `CancelPosOrderOutput` | OWNER, ADMIN, MANAGER, CASHIER |
| POST | `/pos/orders/:id/items` | `id: UUID; body: Dto.AddPosItemDto` | `AddPosItemOutput` | OWNER, ADMIN, MANAGER, SALES, CASHIER |
| POST | `/pos/orders/:id/pay` | `id: UUID; body: Dto.PayPosOrderDto` | `PayPosOrderOutput` | OWNER, ADMIN, MANAGER, CASHIER |
| GET | `/pos/orders/:id` | `id: UUID` | `GetPosOrderOutput` | OWNER, ADMIN, MANAGER, SALES, CASHIER |
| PATCH | `/pos/orders/:id/items/:itemId` | `id: UUID; itemId: UUID; body: Dto.UpdatePosItemDto` | `UpdatePosItemOutput` | OWNER, ADMIN, MANAGER, SALES, CASHIER |
| DELETE | `/pos/orders/:id/items/:itemId` | `id: UUID; itemId: UUID; body: Dto.RemovePosItemDto` | `RemovePosItemOutput` | OWNER, ADMIN, MANAGER, SALES, CASHIER |

## sales\promotions\promotions

[Input DTO](../backend/src/modules/sales\promotions\promotions.dto.ts) / [Response](../backend/src/modules/sales\promotions\promotions.response.ts)

| Method | URL | Input | Output | Default roles |
| --- | --- | --- | --- | --- |
| GET | `/promotions/available` | `query: Queries.PromotionQueryDto` | `ListAvailablePromotionsOutput` | OWNER, ADMIN, MANAGER, SALES |
| POST | `/promotions/calculate` | `body: Dto.CalculatePromotionDto` | `CalculatePromotionOutput` | OWNER, ADMIN, MANAGER, SALES |
| GET | `/promotions/export` | `query: Queries.PromotionQueryDto` | `ExportPromotionsOutput` | OWNER, ADMIN, MANAGER |
| GET | `/promotions` | `query: Queries.PromotionQueryDto` | `ListPromotionsOutput` | OWNER, ADMIN, MANAGER, SALES |
| POST | `/promotions` | `body: Dto.CreatePromotionDto` | `CreatePromotionOutput` | OWNER, ADMIN, MANAGER |
| POST | `/promotions/:id/deactivate` | `id: UUID; body: Dto.DeactivatePromotionDto` | `DeactivatePromotionOutput` | OWNER, ADMIN, MANAGER |
| POST | `/promotions/:id/activate` | `id: UUID; body: Dto.ActivatePromotionDto` | `ActivatePromotionOutput` | OWNER, ADMIN, MANAGER |
| GET | `/promotions/:id` | `id: UUID` | `GetPromotionOutput` | OWNER, ADMIN, MANAGER, SALES |
| PATCH | `/promotions/:id` | `id: UUID; body: Dto.UpdatePromotionDto` | `UpdatePromotionOutput` | OWNER, ADMIN, MANAGER |
