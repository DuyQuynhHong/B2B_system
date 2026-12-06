# Contract API đối chiếu blueprint v4

Nguồn tham khảo: [api_blueprint_v4_291_request_response.xlsx](reference/api_blueprint_v4_291_request_response.xlsx), gồm 291 API. Backend có thêm hai API duyệt/từ chối thanh toán subscription, hai health endpoint và API nhật ký: tổng 296 operation. Excel là tài liệu đối chiếu; không có STT Excel trong định tuyến hoặc dispatch nghiệp vụ.

Mỗi module có `*.dto.ts`, `*.query.dto.ts`, `*.response.ts`. Trong file response, `TênChứcNăngResponse` mô tả phần `data`; `TênChứcNăngOutput` mô tả toàn bộ JSON trả về. Các entity response và cấu trúc dùng lại nằm trong `backend/src/common/responses/`. Swagger tại `/api/docs` lấy input từ DTO và output từ `@ApiData`/`@ApiFile`.

JSON thành công dùng `{ success: true, data }`. Danh sách phân trang có thêm `meta: { page, limit, total, totalPages }`; mảng không phân trang chỉ nằm trong `data`. Decimal được trả dưới dạng chuỗi, UUID là chuỗi UUID thật, thời gian là chuỗi ISO. Lỗi dùng `{ success: false, statusCode, code, message, details? }`. CSV/HTML được trả trực tiếp, không bọc envelope JSON.

Các trường giá vốn/lợi nhuận là tùy chọn theo quyền dữ liệu; xem [bàn giao FE](frontend-handoff.md). [OpenAPI](integration/openapi.json) và [Postman collection](integration/retail.postman_collection.json) được xuất từ controller/DTO thực tế bằng `npm.cmd run api:export` sau build.

Các khác biệt đã giữ rõ so với ví dụ v4:

- Đăng ký tự sinh `businessCode` ở backend; login dùng `username` và `password`, với điều kiện chỉ có một tài khoản khớp. Đăng ký dùng DTO phẳng đã triển khai. Ví dụ v4 lồng `business/owner`.
- Token hiện dùng opaque bearer/refresh token; chuỗi `<jwt>` trong Excel chỉ là ví dụ, không mô tả cơ chế đang chạy.
- Ví dụ ID dạng `usr_01`/`bus_01` được thay bằng UUID thật trong DTO và Swagger.
- Response phản ánh schema và luồng đang triển khai, gồm các trường scalar và snapshot; không tự thêm các quan hệ lồng nhau từ ví dụ nếu service chưa trả chúng.
- Export là CSV, in hóa đơn là HTML; chưa trả URL download, chưa tích hợp email thật hoặc hóa đơn điện tử bên ngoài.
- Cột role Excel là gợi ý. Quyền mặc định đã tách theo trách nhiệm: kho nhận hàng không hoàn tiền, nhân viên kho quản lý giao hàng trong chi nhánh, và các thao tác nền tảng được bảo vệ riêng. Role tùy chỉnh được kiểm tra theo permission.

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
| GET | `/health/ready` | Không có body | `HealthOutput`, 503 nếu chưa sẵn sàng | Public |
| GET | `/audit-logs` | `AuditQueryDto` | `data: AuditLogResponse[]` và `meta` | `audit.read`, tenant/branch scope |

Role MANAGER mặc định được cấp bốn quyền Business. Role tùy chỉnh có thể được cấp các quyền tương ứng. Xem [Auth DTO](../backend/src/modules/identity/auth.dto.ts), [Auth response](../backend/src/modules/identity/auth.response.ts), [Business response](../backend/src/modules/business/business.response.ts) và [Health response](../backend/src/health/health.response.ts).


## roles

[Input DTO](../backend/src/modules/access/roles/roles.dto.ts) / [Response](../backend/src/modules/access/roles/roles.response.ts)

| Method | URL | Input | Output | Default roles |
| --- | --- | --- | --- | --- |
| GET | `/permissions` | `query: Queries.PermissionQueryDto` | `ListPermissionsOutput` | MANAGER |
| GET | `/roles` | `query: Queries.RoleQueryDto` | `ListRolesOutput` | MANAGER |
| POST | `/roles` | `body: Dto.CreateRoleDto` | `CreateRoleOutput` | MANAGER |
| GET | `/roles/:id/permissions` | `id: UUID` | `ListRolePermissionsOutput` | MANAGER |
| PUT | `/roles/:id/permissions` | `id: UUID; body: Dto.SetRolePermissionsDto` | `SetRolePermissionsOutput` | MANAGER |
| PATCH | `/roles/:id/status` | `id: UUID; body: Dto.UpdateRoleStatusDto` | `UpdateRoleStatusOutput` | MANAGER |
| GET | `/roles/:id` | `id: UUID` | `GetRoleOutput` | MANAGER |
| PATCH | `/roles/:id` | `id: UUID; body: Dto.UpdateRoleDto` | `UpdateRoleOutput` | MANAGER |

## users

[Input DTO](../backend/src/modules/access/users/users.dto.ts) / [Response](../backend/src/modules/access/users/users.response.ts)

| Method | URL | Input | Output | Default roles |
| --- | --- | --- | --- | --- |
| GET | `/users` | `query: Queries.UserQueryDto` | `ListUsersOutput` | MANAGER |
| POST | `/users` | `body: Dto.CreateUserDto` | `CreateUserOutput` | MANAGER |
| POST | `/users/:id/reset-password` | `id: UUID; body: Dto.ResetUserPasswordDto` | `ResetUserPasswordOutput` | MANAGER |
| PATCH | `/users/:id/status` | `id: UUID; body: Dto.UpdateUserStatusDto` | `UpdateUserStatusOutput` | MANAGER |
| PATCH | `/users/:id/branch` | `id: UUID; body: Dto.MoveUserToBranchDto` | `MoveUserToBranchOutput` | MANAGER |
| PATCH | `/users/:id/role` | `id: UUID; body: Dto.ChangeUserRoleDto` | `ChangeUserRoleOutput` | MANAGER |
| GET | `/users/:id` | `id: UUID` | `GetUserOutput` | MANAGER |
| PATCH | `/users/:id` | `id: UUID; body: Dto.UpdateUserDto` | `UpdateUserOutput` | MANAGER |

## platform

[Input DTO](../backend/src/modules/administration/platform/platform.dto.ts) / [Response](../backend/src/modules/administration/platform/platform.response.ts)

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

## settings

[Input DTO](../backend/src/modules/administration/settings/settings.dto.ts) / [Response](../backend/src/modules/administration/settings/settings.response.ts)

| Method | URL | Input | Output | Default roles |
| --- | --- | --- | --- | --- |
| GET | `/settings/inventory` | `None` | `GetInventorySettingsOutput` | MANAGER |
| PATCH | `/settings/inventory` | `body: Dto.UpdateInventorySettingsDto` | `UpdateInventorySettingsOutput` | MANAGER |
| GET | `/settings/business` | `None` | `GetBusinessSettingsOutput` | MANAGER |
| PATCH | `/settings/business` | `body: Dto.UpdateBusinessSettingsDto` | `UpdateBusinessSettingsOutput` | MANAGER |
| GET | `/settings/order` | `None` | `GetOrderSettingsOutput` | MANAGER |
| PATCH | `/settings/order` | `body: Dto.UpdateOrderSettingsDto` | `UpdateOrderSettingsOutput` | MANAGER |
| GET | `/settings/tax` | `None` | `GetTaxSettingsOutput` | MANAGER |
| PATCH | `/settings/tax` | `body: Dto.UpdateTaxSettingsDto` | `UpdateTaxSettingsOutput` | MANAGER |

## subscriptions

[Input DTO](../backend/src/modules/administration/subscriptions/subscriptions.dto.ts) / [Response](../backend/src/modules/administration/subscriptions/subscriptions.response.ts)

| Method | URL | Input | Output | Default roles |
| --- | --- | --- | --- | --- |
| GET | `/subscriptions/current` | `None` | `GetCurrentSubscriptionOutput` | MANAGER |
| GET | `/subscription-plans` | `query: Queries.SubscriptionPlanQueryDto` | `ListSubscriptionPlansOutput` | MANAGER |
| GET | `/subscriptions` | `query: Queries.SubscriptionQueryDto` | `ListSubscriptionsOutput` | MANAGER |
| POST | `/subscriptions` | `body: Dto.SubscribeDto` | `SubscribeOutput` | MANAGER |
| GET | `/subscriptions/:id/payments` | `id: UUID; query: Queries.SubscriptionPaymentQueryDto` | `ListSubscriptionPaymentsOutput` | MANAGER |
| GET | `/subscription-payments/:id` | `id: UUID` | `GetSubscriptionPaymentOutput` | MANAGER |
| POST | `/subscriptions/:id/cancel` | `id: UUID; body: Dto.CancelSubscriptionDto` | `CancelSubscriptionOutput` | MANAGER |
| POST | `/subscriptions/:id/renew` | `id: UUID; body: Dto.RenewSubscriptionDto` | `RenewSubscriptionOutput` | MANAGER |
| GET | `/subscription-plans/:id` | `id: UUID` | `GetSubscriptionPlanOutput` | MANAGER |
| GET | `/subscriptions/:id` | `id: UUID` | `GetSubscriptionOutput` | MANAGER |

## brands

[Input DTO](../backend/src/modules/catalog/brands/brands.dto.ts) / [Response](../backend/src/modules/catalog/brands/brands.response.ts)

| Method | URL | Input | Output | Default roles |
| --- | --- | --- | --- | --- |
| GET | `/brands/export` | `query: Queries.BrandQueryDto` | `ExportBrandsOutput` | MANAGER |
| GET | `/brands` | `query: Queries.BrandQueryDto` | `ListBrandsOutput` | MANAGER, WAREHOUSE, SALES |
| POST | `/brands` | `body: Dto.CreateBrandDto` | `CreateBrandOutput` | MANAGER |
| PATCH | `/brands/:id/status` | `id: UUID; body: Dto.UpdateBrandStatusDto` | `UpdateBrandStatusOutput` | MANAGER |
| GET | `/brands/:id` | `id: UUID` | `GetBrandOutput` | MANAGER, WAREHOUSE, SALES |
| PATCH | `/brands/:id` | `id: UUID; body: Dto.UpdateBrandDto` | `UpdateBrandOutput` | MANAGER |

## categories

[Input DTO](../backend/src/modules/catalog/categories/categories.dto.ts) / [Response](../backend/src/modules/catalog/categories/categories.response.ts)

| Method | URL | Input | Output | Default roles |
| --- | --- | --- | --- | --- |
| GET | `/categories/export` | `query: Queries.ProductCategoryQueryDto` | `ExportCategoriesOutput` | MANAGER |
| GET | `/categories` | `query: Queries.ProductCategoryQueryDto` | `ListCategoriesOutput` | MANAGER, WAREHOUSE, SALES |
| POST | `/categories` | `body: Dto.CreateCategoryDto` | `CreateCategoryOutput` | MANAGER |
| PATCH | `/categories/:id/status` | `id: UUID; body: Dto.UpdateCategoryStatusDto` | `UpdateCategoryStatusOutput` | MANAGER |
| GET | `/categories/:id` | `id: UUID` | `GetCategoryOutput` | MANAGER, WAREHOUSE, SALES |
| PATCH | `/categories/:id` | `id: UUID; body: Dto.UpdateCategoryDto` | `UpdateCategoryOutput` | MANAGER |

## combos

[Input DTO](../backend/src/modules/catalog/combos/combos.dto.ts) / [Response](../backend/src/modules/catalog/combos/combos.response.ts)

| Method | URL | Input | Output | Default roles |
| --- | --- | --- | --- | --- |
| GET | `/combos/export` | `query: Queries.ComboQueryDto` | `ExportCombosOutput` | MANAGER |
| GET | `/combos` | `query: Queries.ComboQueryDto` | `ListCombosOutput` | MANAGER, WAREHOUSE, SALES |
| POST | `/combos` | `body: Dto.CreateComboDto` | `CreateComboOutput` | MANAGER |
| GET | `/combos/:id/availability` | `id: UUID; query: Queries.ComboAvailabilityQueryDto` | `GetComboAvailabilityOutput` | MANAGER, WAREHOUSE, SALES |
| PATCH | `/combos/:id/status` | `id: UUID; body: Dto.UpdateComboStatusDto` | `UpdateComboStatusOutput` | MANAGER |
| PUT | `/combos/:id/items` | `id: UUID; body: Dto.ReplaceComboItemsDto` | `ReplaceComboItemsOutput` | MANAGER |
| POST | `/combos/:id/items` | `id: UUID; body: Dto.AddComboItemDto` | `AddComboItemOutput` | MANAGER |
| GET | `/combos/:id` | `id: UUID` | `GetComboOutput` | MANAGER, WAREHOUSE, SALES |
| PATCH | `/combos/:id` | `id: UUID; body: Dto.UpdateComboDto` | `UpdateComboOutput` | MANAGER |
| PATCH | `/combos/:id/items/:itemId` | `id: UUID; itemId: UUID; body: Dto.UpdateComboItemDto` | `UpdateComboItemOutput` | MANAGER |
| DELETE | `/combos/:id/items/:itemId` | `id: UUID; itemId: UUID; body: Dto.RemoveComboItemDto` | `RemoveComboItemOutput` | MANAGER |

## products

[Input DTO](../backend/src/modules/catalog/products/products.dto.ts) / [Response](../backend/src/modules/catalog/products/products.response.ts)

| Method | URL | Input | Output | Default roles |
| --- | --- | --- | --- | --- |
| GET | `/products/lookup` | `query: Queries.ProductQueryDto` | `LookupProductOutput` | MANAGER, WAREHOUSE, SALES |
| POST | `/products/import` | `body: Dto.ImportProductsDto; file?: UploadedAsset` | `ImportProductsOutput` | MANAGER |
| GET | `/products/export` | `query: Queries.ProductQueryDto` | `ExportProductsOutput` | MANAGER |
| GET | `/products` | `query: Queries.ProductQueryDto` | `ListProductsOutput` | MANAGER, WAREHOUSE, SALES |
| POST | `/products` | `body: Dto.CreateProductDto` | `CreateProductOutput` | MANAGER |
| GET | `/products/:id/stock-by-warehouse` | `id: UUID; query: Queries.InventoryQueryDto` | `ListProductStockByWarehouseOutput` | MANAGER, WAREHOUSE, SALES |
| GET | `/products/:id/stock-by-branch` | `id: UUID` | `ListProductStockByBranchOutput` | MANAGER, WAREHOUSE, SALES |
| GET | `/products/:id/stock-history` | `id: UUID; query: Queries.InventoryTransactionQueryDto` | `ListProductStockHistoryOutput` | MANAGER, WAREHOUSE, SALES |
| PATCH | `/products/:id/status` | `id: UUID; body: Dto.UpdateProductStatusDto` | `UpdateProductStatusOutput` | MANAGER |
| POST | `/products/:id/images` | `id: UUID; body: Dto.UploadProductImageDto; file?: UploadedAsset` | `UploadProductImageOutput` | MANAGER |
| GET | `/products/:id/stock` | `id: UUID` | `GetProductStockOutput` | MANAGER, WAREHOUSE, SALES |
| GET | `/products/:id` | `id: UUID` | `GetProductOutput` | MANAGER, WAREHOUSE, SALES |
| PATCH | `/products/:id` | `id: UUID; body: Dto.UpdateProductDto` | `UpdateProductOutput` | MANAGER |
| DELETE | `/products/:id/images/:imageId` | `id: UUID; imageId: UUID; body: Dto.DeleteProductImageDto` | `DeleteProductImageOutput` | MANAGER |

## cash-settlements

[Input DTO](../backend/src/modules/finance/cash-settlements/cash-settlements.dto.ts) / [Response](../backend/src/modules/finance/cash-settlements/cash-settlements.response.ts)

| Method | URL | Input | Output | Default roles |
| --- | --- | --- | --- | --- |
| GET | `/cash-settlements/preview` | `query: Queries.SettlementPreviewQueryDto` | `PreviewSettlementOutput` | MANAGER, SALES |
| GET | `/cash-settlements/export` | `query: Queries.CashSettlementQueryDto` | `ExportSettlementsOutput` | MANAGER |
| GET | `/cash-settlements/today` | `query: Queries.TodaySettlementsQueryDto` | `GetTodaySettlementsOutput` | MANAGER, SALES |
| GET | `/cash-settlements` | `query: Queries.CashSettlementQueryDto` | `ListSettlementsOutput` | MANAGER, SALES |
| POST | `/cash-settlements` | `body: Dto.CreateSettlementDto` | `CreateSettlementOutput` | MANAGER, SALES |
| POST | `/cash-settlements/:id/close` | `id: UUID; body: Dto.CloseSettlementDto` | `CloseSettlementOutput` | MANAGER, SALES |
| GET | `/cash-settlements/:id` | `id: UUID` | `GetSettlementOutput` | MANAGER, SALES |

## cashbook

[Input DTO](../backend/src/modules/finance/cashbook/cashbook.dto.ts) / [Response](../backend/src/modules/finance/cashbook/cashbook.response.ts)

| Method | URL | Input | Output | Default roles |
| --- | --- | --- | --- | --- |
| GET | `/cashbook/summary` | `query: Queries.CashbookEntryQueryDto` | `GetCashbookSummaryOutput` | MANAGER, SALES |
| POST | `/cashbook/expense` | `body: Dto.CreateCashExpenseDto` | `CreateCashExpenseOutput` | MANAGER |
| POST | `/cashbook/income` | `body: Dto.CreateCashIncomeDto` | `CreateCashIncomeOutput` | MANAGER |
| GET | `/cashbook/export` | `query: Queries.CashbookEntryQueryDto` | `ExportCashbookOutput` | MANAGER |
| GET | `/cashbook` | `query: Queries.CashbookEntryQueryDto` | `ListCashbookOutput` | MANAGER, SALES |
| POST | `/cashbook/:id/cancel` | `id: UUID; body: Dto.CancelCashbookEntryDto` | `CancelCashbookEntryOutput` | MANAGER |
| GET | `/cashbook/:id` | `id: UUID` | `GetCashbookEntryOutput` | MANAGER, SALES |
| PATCH | `/cashbook/:id` | `id: UUID; body: Dto.UpdateCashbookEntryDto` | `UpdateCashbookEntryOutput` | MANAGER |

## payments

[Input DTO](../backend/src/modules/finance/payments/payments.dto.ts) / [Response](../backend/src/modules/finance/payments/payments.response.ts)

| Method | URL | Input | Output | Default roles |
| --- | --- | --- | --- | --- |
| GET | `/payments/summary` | `query: Queries.PaymentQueryDto` | `GetPaymentSummaryOutput` | MANAGER, SALES |
| GET | `/payments` | `query: Queries.PaymentQueryDto` | `ListPaymentsOutput` | MANAGER, SALES |
| POST | `/orders/:id/payments` | `id: UUID; body: Dto.AddOrderPaymentDto` | `AddOrderPaymentOutput` | MANAGER, SALES |
| POST | `/payments/:id/cancel` | `id: UUID; body: Dto.CancelPaymentDto` | `CancelPaymentOutput` | MANAGER |
| GET | `/payments/:id` | `id: UUID` | `GetPaymentOutput` | MANAGER, SALES |

## deliveries

[Input DTO](../backend/src/modules/fulfillment/deliveries/deliveries.dto.ts) / [Response](../backend/src/modules/fulfillment/deliveries/deliveries.response.ts)

| Method | URL | Input | Output | Default roles |
| --- | --- | --- | --- | --- |
| GET | `/deliveries/export` | `query: Queries.DeliveryQueryDto` | `ExportDeliveriesOutput` | MANAGER, WAREHOUSE |
| GET | `/deliveries/my` | `query: Queries.DeliveryQueryDto` | `ListMyDeliveriesOutput` | MANAGER, WAREHOUSE |
| GET | `/deliveries` | `query: Queries.DeliveryQueryDto` | `ListDeliveriesOutput` | MANAGER, WAREHOUSE |
| POST | `/deliveries` | `body: Dto.CreateDeliveryDto` | `CreateDeliveryOutput` | MANAGER, WAREHOUSE |
| POST | `/deliveries/:id/unassign` | `id: UUID; body: Dto.UnassignDeliveryDto` | `UnassignDeliveryOutput` | MANAGER, WAREHOUSE |
| POST | `/deliveries/:id/complete` | `id: UUID; body: Dto.CompleteDeliveryDto` | `CompleteDeliveryOutput` | MANAGER, WAREHOUSE |
| POST | `/deliveries/:id/assign` | `id: UUID; body: Dto.AssignDeliveryDto` | `AssignDeliveryOutput` | MANAGER, WAREHOUSE |
| POST | `/deliveries/:id/cancel` | `id: UUID; body: Dto.CancelDeliveryDto` | `CancelDeliveryOutput` | MANAGER, WAREHOUSE |
| POST | `/deliveries/:id/start` | `id: UUID; body: Dto.StartDeliveryDto` | `StartDeliveryOutput` | MANAGER, WAREHOUSE |
| POST | `/deliveries/:id/fail` | `id: UUID; body: Dto.FailDeliveryDto` | `FailDeliveryOutput` | MANAGER, WAREHOUSE |
| GET | `/deliveries/:id` | `id: UUID` | `GetDeliveryOutput` | MANAGER, WAREHOUSE |
| PATCH | `/deliveries/:id` | `id: UUID; body: Dto.UpdateDeliveryDto` | `UpdateDeliveryOutput` | MANAGER, WAREHOUSE |

## invoices

[Input DTO](../backend/src/modules/fulfillment/invoices/invoices.dto.ts) / [Response](../backend/src/modules/fulfillment/invoices/invoices.response.ts)

| Method | URL | Input | Output | Default roles |
| --- | --- | --- | --- | --- |
| GET | `/invoices/export` | `query: Queries.InvoiceQueryDto` | `ExportInvoicesOutput` | MANAGER |
| GET | `/invoices` | `query: Queries.InvoiceQueryDto` | `ListInvoicesOutput` | MANAGER, SALES |
| POST | `/orders/:orderId/invoice` | `orderId: UUID; body: Dto.CreateOrderInvoiceDto` | `CreateOrderInvoiceOutput` | MANAGER, SALES |
| POST | `/invoices/:id/cancel` | `id: UUID; body: Dto.CancelInvoiceDto` | `CancelInvoiceOutput` | MANAGER |
| POST | `/invoices/:id/issue` | `id: UUID; body: Dto.IssueInvoiceDto` | `IssueInvoiceOutput` | MANAGER, SALES |
| GET | `/invoices/:id/print` | `id: UUID` | `PrintInvoiceOutput` | MANAGER, SALES |
| GET | `/invoices/:id` | `id: UUID` | `GetInvoiceOutput` | MANAGER, SALES |

## returns

[Input DTO](../backend/src/modules/fulfillment/returns/returns.dto.ts) / [Response](../backend/src/modules/fulfillment/returns/returns.response.ts)

| Method | URL | Input | Output | Default roles |
| --- | --- | --- | --- | --- |
| GET | `/returns/export` | `query: Queries.SaleReturnQueryDto` | `ExportReturnsOutput` | MANAGER |
| GET | `/returns` | `query: Queries.SaleReturnQueryDto` | `ListReturnsOutput` | MANAGER, WAREHOUSE, SALES |
| POST | `/returns` | `body: Dto.CreateReturnDto` | `CreateReturnOutput` | MANAGER, SALES |
| GET | `/returns/:id/inventory-transactions` | `id: UUID; query: Queries.InventoryTransactionQueryDto` | `ListReturnInventoryTransactionsOutput` | MANAGER, WAREHOUSE, SALES |
| POST | `/returns/:id/complete` | `id: UUID; body: Dto.CompleteReturnDto` | `CompleteReturnOutput` | MANAGER |
| POST | `/returns/:id/confirm` | `id: UUID; body: Dto.ConfirmReturnDto` | `ConfirmReturnOutput` | MANAGER |
| POST | `/returns/:id/receive` | `id: UUID; body: Dto.ReceiveReturnDto` | `ReceiveReturnOutput` | MANAGER, WAREHOUSE |
| POST | `/returns/:id/refund` | `id: UUID; body: Dto.RefundReturnDto` | `RefundReturnOutput` | MANAGER |
| POST | `/returns/:id/cancel` | `id: UUID; body: Dto.CancelReturnDto` | `CancelReturnOutput` | MANAGER |
| POST | `/returns/:id/items` | `id: UUID; body: Dto.AddReturnItemDto` | `AddReturnItemOutput` | MANAGER, SALES |
| GET | `/returns/:id` | `id: UUID` | `GetReturnOutput` | MANAGER, WAREHOUSE, SALES |
| PATCH | `/returns/:id` | `id: UUID; body: Dto.UpdateReturnDto` | `UpdateReturnOutput` | MANAGER, SALES |
| PATCH | `/returns/:id/items/:itemId` | `id: UUID; itemId: UUID; body: Dto.UpdateReturnItemDto` | `UpdateReturnItemOutput` | MANAGER, SALES |
| DELETE | `/returns/:id/items/:itemId` | `id: UUID; itemId: UUID; body: Dto.RemoveReturnItemDto` | `RemoveReturnItemOutput` | MANAGER, SALES |

## inventory

[Input DTO](../backend/src/modules/inventory/inventory/inventory.dto.ts) / [Response](../backend/src/modules/inventory/inventory/inventory.response.ts)

| Method | URL | Input | Output | Default roles |
| --- | --- | --- | --- | --- |
| POST | `/inventory/check-availability` | `body: Dto.CheckAvailabilityDto` | `CheckAvailabilityOutput` | MANAGER, WAREHOUSE |
| GET | `/inventory/out-of-stock` | `query: Queries.InventoryQueryDto` | `ListOutOfStockOutput` | MANAGER, WAREHOUSE, SALES |
| GET | `/inventory/transactions` | `query: Queries.InventoryTransactionQueryDto` | `ListInventoryTransactionsOutput` | MANAGER, WAREHOUSE, SALES |
| GET | `/inventory/low-stock` | `query: Queries.InventoryQueryDto` | `ListLowStockOutput` | MANAGER, WAREHOUSE, SALES |
| GET | `/inventory/export` | `query: Queries.InventoryQueryDto` | `ExportInventoryOutput` | MANAGER, WAREHOUSE |
| GET | `/inventory` | `query: Queries.InventoryQueryDto` | `ListInventoryOutput` | MANAGER, WAREHOUSE, SALES |
| GET | `/inventory/products/:productId/card` | `productId: UUID; query: Queries.InventoryTransactionQueryDto` | `GetProductStockCardOutput` | MANAGER, WAREHOUSE, SALES |
| GET | `/inventory/transactions/:id` | `id: UUID` | `GetInventoryTransactionOutput` | MANAGER, WAREHOUSE, SALES |
| GET | `/inventory/warehouses/:warehouseId/products/:productId` | `warehouseId: UUID; productId: UUID` | `GetWarehouseProductStockOutput` | MANAGER, WAREHOUSE, SALES |

## purchases

[Input DTO](../backend/src/modules/inventory/purchases/purchases.dto.ts) / [Response](../backend/src/modules/inventory/purchases/purchases.response.ts)

| Method | URL | Input | Output | Default roles |
| --- | --- | --- | --- | --- |
| GET | `/purchases/export` | `query: Queries.PurchaseQueryDto` | `ExportPurchasesOutput` | MANAGER, WAREHOUSE |
| GET | `/purchases` | `query: Queries.PurchaseQueryDto` | `ListPurchasesOutput` | MANAGER, WAREHOUSE |
| POST | `/purchases` | `body: Dto.CreatePurchaseDto` | `CreatePurchaseOutput` | MANAGER, WAREHOUSE |
| GET | `/purchases/:id/inventory-transactions` | `id: UUID; query: Queries.InventoryTransactionQueryDto` | `ListPurchaseInventoryTransactionsOutput` | MANAGER, WAREHOUSE |
| POST | `/purchases/:id/calculate` | `id: UUID; body: Dto.CalculatePurchaseDto` | `CalculatePurchaseOutput` | MANAGER, WAREHOUSE |
| POST | `/purchases/:id/complete` | `id: UUID; body: Dto.CompletePurchaseDto` | `CompletePurchaseOutput` | MANAGER, WAREHOUSE |
| POST | `/purchases/:id/confirm` | `id: UUID; body: Dto.ConfirmPurchaseDto` | `ConfirmPurchaseOutput` | MANAGER, WAREHOUSE |
| POST | `/purchases/:id/cancel` | `id: UUID; body: Dto.CancelPurchaseDto` | `CancelPurchaseOutput` | MANAGER, WAREHOUSE |
| POST | `/purchases/:id/items` | `id: UUID; body: Dto.AddPurchaseItemDto` | `AddPurchaseItemOutput` | MANAGER, WAREHOUSE |
| GET | `/purchases/:id` | `id: UUID` | `GetPurchaseOutput` | MANAGER, WAREHOUSE |
| PATCH | `/purchases/:id` | `id: UUID; body: Dto.UpdatePurchaseDto` | `UpdatePurchaseOutput` | MANAGER, WAREHOUSE |
| PATCH | `/purchases/:id/items/:itemId` | `id: UUID; itemId: UUID; body: Dto.UpdatePurchaseItemDto` | `UpdatePurchaseItemOutput` | MANAGER, WAREHOUSE |
| DELETE | `/purchases/:id/items/:itemId` | `id: UUID; itemId: UUID; body: Dto.RemovePurchaseItemDto` | `RemovePurchaseItemOutput` | MANAGER, WAREHOUSE |

Mỗi phiếu nhập được chốt một lần. Khi chốt, API ghi tồn kho và công nợ theo số lượng thực nhận. Gửi lại cùng số lượng trả về phiếu đã chốt. Gửi số lượng khác trả HTTP `409` với mã `PURCHASE_ALREADY_RECEIVED`.

## stock-adjustments

[Input DTO](../backend/src/modules/inventory/stock-adjustments/stock-adjustments.dto.ts) / [Response](../backend/src/modules/inventory/stock-adjustments/stock-adjustments.response.ts)

| Method | URL | Input | Output | Default roles |
| --- | --- | --- | --- | --- |
| GET | `/stock-adjustments/export` | `query: Queries.StockAdjustmentQueryDto` | `ExportStockAdjustmentsOutput` | MANAGER, WAREHOUSE |
| GET | `/stock-adjustments` | `query: Queries.StockAdjustmentQueryDto` | `ListStockAdjustmentsOutput` | MANAGER, WAREHOUSE |
| POST | `/stock-adjustments` | `body: Dto.CreateStockAdjustmentDto` | `CreateStockAdjustmentOutput` | MANAGER, WAREHOUSE |
| GET | `/stock-adjustments/:id/inventory-transactions` | `id: UUID; query: Queries.InventoryTransactionQueryDto` | `ListStockAdjustmentInventoryTransactionsOutput` | MANAGER, WAREHOUSE |
| POST | `/stock-adjustments/:id/confirm` | `id: UUID; body: Dto.ConfirmStockAdjustmentDto` | `ConfirmStockAdjustmentOutput` | MANAGER, WAREHOUSE |
| POST | `/stock-adjustments/:id/cancel` | `id: UUID; body: Dto.CancelStockAdjustmentDto` | `CancelStockAdjustmentOutput` | MANAGER, WAREHOUSE |
| POST | `/stock-adjustments/:id/items` | `id: UUID; body: Dto.AddStockAdjustmentItemDto` | `AddStockAdjustmentItemOutput` | MANAGER, WAREHOUSE |
| POST | `/stock-adjustments/:id/post` | `id: UUID; body: Dto.PostStockAdjustmentDto` | `PostStockAdjustmentOutput` | MANAGER, WAREHOUSE |
| GET | `/stock-adjustments/:id` | `id: UUID` | `GetStockAdjustmentOutput` | MANAGER, WAREHOUSE |
| PATCH | `/stock-adjustments/:id` | `id: UUID; body: Dto.UpdateStockAdjustmentDto` | `UpdateStockAdjustmentOutput` | MANAGER, WAREHOUSE |
| PATCH | `/stock-adjustments/:id/items/:itemId` | `id: UUID; itemId: UUID; body: Dto.UpdateStockAdjustmentItemDto` | `UpdateStockAdjustmentItemOutput` | MANAGER, WAREHOUSE |
| DELETE | `/stock-adjustments/:id/items/:itemId` | `id: UUID; itemId: UUID; body: Dto.RemoveStockAdjustmentItemDto` | `RemoveStockAdjustmentItemOutput` | MANAGER, WAREHOUSE |

## stock-transfers

[Input DTO](../backend/src/modules/inventory/stock-transfers/stock-transfers.dto.ts) / [Response](../backend/src/modules/inventory/stock-transfers/stock-transfers.response.ts)

`POST /stock-transfers` nhận `kind` là `OUTBOUND` mặc định hoặc `INBOUND` và tạo phiếu nháp. Với tài khoản giới hạn theo địa điểm, `OUTBOUND` yêu cầu nơi gửi thuộc phạm vi của người tạo, còn `INBOUND` yêu cầu nơi nhận thuộc phạm vi đó. Khi tạo phiếu `INBOUND`, API kiểm tra số lượng yêu cầu theo tồn khả dụng tại nơi gửi. Nơi gửi nhập giá chuyển khi soạn và chốt phiếu. Bộ lọc `kind=ISSUE` tìm cả hai luồng xuất kho. `kind=RETURN` tìm phiếu trả kho.

Khi lập phiếu `INBOUND`, `GET /stock-transfers/source-stock` nhận `warehouseId` của nơi gửi cùng `targetWarehouseId` của nơi nhận. API yêu cầu quyền đọc và lập phiếu chuyển, kiểm tra phạm vi nơi nhận và trả tồn khả dụng tại nơi gửi cùng thông tin nhận diện hàng hóa.

| Method | URL | Input | Output | Default roles |
| --- | --- | --- | --- | --- |
| GET | `/stock-transfers/export` | `query: Queries.StockTransferQueryDto` | `ExportStockTransfersOutput` | MANAGER, WAREHOUSE |
| GET | `/stock-transfers` | `query: Queries.StockTransferQueryDto` | `ListStockTransfersOutput` | MANAGER, WAREHOUSE |
| POST | `/stock-transfers` | `body: Dto.CreateStockTransferDto` | `CreateStockTransferOutput` | MANAGER, WAREHOUSE |
| GET | `/stock-transfers/:id/inventory-transactions` | `id: UUID; query: Queries.InventoryTransactionQueryDto` | `ListStockTransferInventoryTransactionsOutput` | MANAGER, WAREHOUSE |
| POST | `/stock-transfers/:id/receive` | `id: UUID; body: Dto.ReceiveStockTransferDto` | `ReceiveStockTransferOutput` | MANAGER, WAREHOUSE |
| POST | `/stock-transfers/:id/cancel` | `id: UUID; body: Dto.CancelStockTransferDto` | `CancelStockTransferOutput` | MANAGER, WAREHOUSE |
| POST | `/stock-transfers/:id/items` | `id: UUID; body: Dto.AddStockTransferItemDto` | `AddStockTransferItemOutput` | MANAGER, WAREHOUSE |
| POST | `/stock-transfers/:id/check` | `id: UUID; body: Dto.CheckStockTransferDto` | `CheckStockTransferOutput` | MANAGER, WAREHOUSE |
| POST | `/stock-transfers/:id/send` | `id: UUID; body: Dto.SendStockTransferDto` | `SendStockTransferOutput` | MANAGER, WAREHOUSE |
| GET | `/stock-transfers/:id` | `id: UUID` | `GetStockTransferOutput` | MANAGER, WAREHOUSE |
| PATCH | `/stock-transfers/:id` | `id: UUID; body: Dto.UpdateStockTransferDto` | `UpdateStockTransferOutput` | MANAGER, WAREHOUSE |
| PATCH | `/stock-transfers/:id/items/:itemId` | `id: UUID; itemId: UUID; body: Dto.UpdateStockTransferItemDto` | `UpdateStockTransferItemOutput` | MANAGER, WAREHOUSE |
| DELETE | `/stock-transfers/:id/items/:itemId` | `id: UUID; itemId: UUID; body: Dto.RemoveStockTransferItemDto` | `RemoveStockTransferItemOutput` | MANAGER, WAREHOUSE |

## branches

[Input DTO](../backend/src/modules/organization/branches/branches.dto.ts) / [Response](../backend/src/modules/organization/branches/branches.response.ts)

| Method | URL | Input | Output | Default roles |
| --- | --- | --- | --- | --- |
| GET | `/branches` | `query: Queries.BranchQueryDto` | `ListBranchesOutput` | MANAGER, WAREHOUSE, SALES |
| POST | `/branches` | `body: Dto.CreateBranchDto` | `CreateBranchOutput` | MANAGER |
| GET | `/branches/:id/summary` | `id: UUID` | `GetBranchSummaryOutput` | MANAGER, WAREHOUSE, SALES |
| PATCH | `/branches/:id/status` | `id: UUID; body: Dto.UpdateBranchStatusDto` | `UpdateBranchStatusOutput` | MANAGER |
| GET | `/branches/:id/users` | `id: UUID; query: Queries.UserQueryDto` | `ListBranchUsersOutput` | MANAGER, WAREHOUSE, SALES |
| GET | `/branches/:id` | `id: UUID` | `GetBranchOutput` | MANAGER, WAREHOUSE, SALES |
| PATCH | `/branches/:id` | `id: UUID; body: Dto.UpdateBranchDto` | `UpdateBranchOutput` | MANAGER |

## employee-schedules

[Input DTO](../backend/src/modules/organization/employee-schedules/employee-schedules.dto.ts) / [Response](../backend/src/modules/organization/employee-schedules/employee-schedules.response.ts)

| Method | URL | Input | Output | Default roles |
| --- | --- | --- | --- | --- |
| GET | `/employee-schedules` | `query: Queries.EmployeeScheduleQueryDto` | `ListEmployeeSchedulesOutput` | MANAGER |
| POST | `/employee-schedules` | `body: Dto.CreateEmployeeScheduleDto` | `CreateEmployeeScheduleOutput` | MANAGER |
| GET | `/employee-schedules/:id` | `id: UUID` | `GetEmployeeScheduleOutput` | MANAGER |
| PATCH | `/employee-schedules/:id` | `id: UUID; body: Dto.UpdateEmployeeScheduleDto` | `UpdateEmployeeScheduleOutput` | MANAGER |
| DELETE | `/employee-schedules/:id` | `id: UUID; body: Dto.DeleteEmployeeScheduleDto` | `DeleteEmployeeScheduleOutput` | MANAGER |

## holidays

[Input DTO](../backend/src/modules/organization/holidays/holidays.dto.ts) / [Response](../backend/src/modules/organization/holidays/holidays.response.ts)

| Method | URL | Input | Output | Default roles |
| --- | --- | --- | --- | --- |
| GET | `/holidays` | `query: Queries.HolidayQueryDto` | `ListHolidaysOutput` | MANAGER |
| POST | `/holidays` | `body: Dto.CreateHolidayDto` | `CreateHolidayOutput` | MANAGER |
| GET | `/holidays/:id` | `id: UUID` | `GetHolidayOutput` | MANAGER |
| PATCH | `/holidays/:id` | `id: UUID; body: Dto.UpdateHolidayDto` | `UpdateHolidayOutput` | MANAGER |
| DELETE | `/holidays/:id` | `id: UUID; body: Dto.DeleteHolidayDto` | `DeleteHolidayOutput` | MANAGER |

## warehouses

[Input DTO](../backend/src/modules/organization/warehouses/warehouses.dto.ts) / [Response](../backend/src/modules/organization/warehouses/warehouses.response.ts)

| Method | URL | Input | Output | Default roles |
| --- | --- | --- | --- | --- |
| GET | `/warehouses` | `query: Queries.WarehouseQueryDto` | `ListWarehousesOutput` | MANAGER, WAREHOUSE, SALES |
| POST | `/warehouses` | `body: Dto.CreateWarehouseDto` | `CreateWarehouseOutput` | MANAGER |
| GET | `/branches/:branchId/warehouses` | `branchId: UUID; query: Queries.WarehouseQueryDto` | `ListBranchWarehousesOutput` | MANAGER, WAREHOUSE, SALES |
| GET | `/warehouses/:id/inventory` | `id: UUID; query: Queries.InventoryQueryDto` | `ListWarehouseInventoryOutput` | MANAGER, WAREHOUSE, SALES |
| GET | `/warehouses/:id/summary` | `id: UUID` | `GetWarehouseSummaryOutput` | MANAGER, WAREHOUSE, SALES |
| PATCH | `/warehouses/:id/status` | `id: UUID; body: Dto.UpdateWarehouseStatusDto` | `UpdateWarehouseStatusOutput` | MANAGER |
| PATCH | `/warehouses/:id/branch` | `id: UUID; body: Dto.MoveWarehouseToBranchDto` | `MoveWarehouseToBranchOutput` | MANAGER |
| GET | `/warehouses/:id` | `id: UUID` | `GetWarehouseOutput` | MANAGER, WAREHOUSE, SALES |
| PATCH | `/warehouses/:id` | `id: UUID; body: Dto.UpdateWarehouseDto` | `UpdateWarehouseOutput` | MANAGER |

## customers

[Input DTO](../backend/src/modules/partners/customers/customers.dto.ts) / [Response](../backend/src/modules/partners/customers/customers.response.ts)

| Method | URL | Input | Output | Default roles |
| --- | --- | --- | --- | --- |
| POST | `/customers/import` | `body: Dto.ImportCustomersDto; file?: UploadedAsset` | `ImportCustomersOutput` | MANAGER |
| GET | `/customers/export` | `query: Queries.CustomerQueryDto` | `ExportCustomersOutput` | MANAGER |
| GET | `/customers` | `query: Queries.CustomerQueryDto` | `ListCustomersOutput` | MANAGER, SALES |
| POST | `/customers` | `body: Dto.CreateCustomerDto` | `CreateCustomerOutput` | MANAGER, SALES |
| GET | `/customers/:id/returns` | `id: UUID; query: Queries.SaleReturnQueryDto` | `ListCustomerReturnsOutput` | MANAGER, SALES |
| GET | `/customers/:id/summary` | `id: UUID` | `GetCustomerSummaryOutput` | MANAGER, SALES |
| PATCH | `/customers/:id/status` | `id: UUID; body: Dto.UpdateCustomerStatusDto` | `UpdateCustomerStatusOutput` | MANAGER |
| GET | `/customers/:id/orders` | `id: UUID; query: Queries.OrderQueryDto` | `ListCustomerOrdersOutput` | MANAGER, SALES |
| GET | `/customers/:id` | `id: UUID` | `GetCustomerOutput` | MANAGER, SALES |
| PATCH | `/customers/:id` | `id: UUID; body: Dto.UpdateCustomerDto` | `UpdateCustomerOutput` | MANAGER, SALES |

## suppliers

[Input DTO](../backend/src/modules/partners/suppliers/suppliers.dto.ts) / [Response](../backend/src/modules/partners/suppliers/suppliers.response.ts)

| Method | URL | Input | Output | Default roles |
| --- | --- | --- | --- | --- |
| GET | `/suppliers/export` | `query: Queries.SupplierQueryDto` | `ExportSuppliersOutput` | MANAGER, WAREHOUSE |
| GET | `/suppliers` | `query: Queries.SupplierQueryDto` | `ListSuppliersOutput` | MANAGER, WAREHOUSE |
| POST | `/suppliers` | `body: Dto.CreateSupplierDto` | `CreateSupplierOutput` | MANAGER, WAREHOUSE |
| GET | `/suppliers/:id/purchases` | `id: UUID; query: Queries.PurchaseQueryDto` | `ListSupplierPurchasesOutput` | MANAGER, WAREHOUSE |
| GET | `/suppliers/:id/summary` | `id: UUID` | `GetSupplierSummaryOutput` | MANAGER, WAREHOUSE |
| PATCH | `/suppliers/:id/status` | `id: UUID; body: Dto.UpdateSupplierStatusDto` | `UpdateSupplierStatusOutput` | MANAGER, WAREHOUSE |
| GET | `/suppliers/:id` | `id: UUID` | `GetSupplierOutput` | MANAGER, WAREHOUSE |
| PATCH | `/suppliers/:id` | `id: UUID; body: Dto.UpdateSupplierDto` | `UpdateSupplierOutput` | MANAGER, WAREHOUSE |

## dashboard

[Query DTO](../backend/src/modules/reporting/dashboard/dashboard.query.dto.ts) / [Response](../backend/src/modules/reporting/dashboard/dashboard.response.ts)

| Method | URL | Input | Output | Default roles |
| --- | --- | --- | --- | --- |
| GET | `/dashboard/branch-performance` | `query: Queries.SalesReportQueryDto` | `GetBranchPerformanceOutput` | MANAGER |
| GET | `/dashboard/inventory-alerts` | `query: Queries.InventoryAlertsQueryDto` | `GetInventoryAlertsOutput` | MANAGER |
| GET | `/dashboard/recent-orders` | `query: Queries.OrderQueryDto` | `ListRecentOrdersOutput` | MANAGER |
| GET | `/dashboard/order-status` | `query: Queries.SalesReportQueryDto` | `GetOrderStatusChartOutput` | MANAGER |
| GET | `/dashboard/overview` | `query: Queries.SalesReportQueryDto` | `GetDashboardOverviewOutput` | MANAGER |
| GET | `/dashboard/products` | `query: Queries.ProductPerformanceQueryDto` | `GetProductPerformanceOutput` | MANAGER |
| GET | `/dashboard/revenue` | `query: Queries.SalesReportQueryDto` | `GetRevenueChartOutput` | MANAGER |

## reports

[Query DTO](../backend/src/modules/reporting/reports/reports.query.dto.ts) / [Response](../backend/src/modules/reporting/reports/reports.response.ts)

| Method | URL | Input | Output | Default roles |
| --- | --- | --- | --- | --- |
| GET | `/reports/inventory-movements` | `query: Queries.InventoryMovementsReportQueryDto` | `GetInventoryMovementsReportOutput` | MANAGER |
| GET | `/reports/inventory` | `query: Queries.InventoryValuationQueryDto` | `GetInventoryReportOutput` | MANAGER |
| GET | `/reports/purchases` | `query: Queries.PurchasesReportQueryDto` | `GetPurchasesReportOutput` | MANAGER |
| GET | `/reports/customers` | `query: Queries.SalesReportQueryDto` | `GetCustomersReportOutput` | MANAGER |
| GET | `/reports/employees` | `query: Queries.SalesReportQueryDto` | `GetEmployeesReportOutput` | MANAGER |
| GET | `/reports/products` | `query: Queries.ProductPerformanceQueryDto` | `GetProductsReportOutput` | MANAGER |
| GET | `/reports/cashflow` | `query: Queries.SalesReportQueryDto` | `GetCashflowReportOutput` | MANAGER |
| GET | `/reports/branches` | `query: Queries.SalesReportQueryDto` | `GetBranchesReportOutput` | MANAGER |
| GET | `/reports/profit` | `query: Queries.SalesReportQueryDto` | `GetProfitReportOutput` | MANAGER |
| GET | `/reports/sales` | `query: Queries.SalesReportQueryDto` | `GetSalesReportOutput` | MANAGER |

Trong báo cáo mua hàng, `total` là tổng giá trị đặt và `receivedTotal` là tổng giá trị thực nhận đã ghi nhận. Cả hai tính trên các phiếu đã chốt trong phạm vi bộ lọc.

## orders

[Input DTO](../backend/src/modules/sales/orders/orders.dto.ts) / [Response](../backend/src/modules/sales/orders/orders.response.ts)

| Method | URL | Input | Output | Default roles |
| --- | --- | --- | --- | --- |
| GET | `/orders/export` | `query: Queries.OrderQueryDto` | `ExportOrdersOutput` | MANAGER |
| GET | `/orders` | `query: Queries.OrderQueryDto` | `ListOrdersOutput` | MANAGER, WAREHOUSE, SALES |
| POST | `/orders` | `body: Dto.CreateOrderDto` | `CreateOrderOutput` | MANAGER, SALES |
| GET | `/orders/:id/inventory-transactions` | `id: UUID; query: Queries.InventoryTransactionQueryDto` | `ListOrderInventoryTransactionsOutput` | MANAGER, WAREHOUSE, SALES |
| POST | `/orders/:id/ready-to-deliver` | `id: UUID; body: Dto.MarkReadyToDeliverDto` | `MarkReadyToDeliverOutput` | MANAGER, SALES |
| POST | `/orders/:id/start-packing` | `id: UUID; body: Dto.StartPackingDto` | `StartPackingOutput` | MANAGER, SALES |
| POST | `/orders/:id/complete` | `id: UUID; body: Dto.CompleteOrderDto` | `CompleteOrderOutput` | MANAGER |
| GET | `/orders/:id/payments` | `id: UUID; query: Queries.PaymentQueryDto` | `ListOrderPaymentsOutput` | MANAGER, WAREHOUSE, SALES |
| GET | `/orders/:id/delivery` | `id: UUID` | `GetOrderDeliveryOutput` | MANAGER, WAREHOUSE, SALES |
| POST | `/orders/:id/confirm` | `id: UUID; body: Dto.ConfirmOrderDto` | `ConfirmOrderOutput` | MANAGER, SALES |
| GET | `/orders/:id/returns` | `id: UUID; query: Queries.SaleReturnQueryDto` | `ListOrderReturnsOutput` | MANAGER, WAREHOUSE, SALES |
| GET | `/orders/:id/invoice` | `id: UUID` | `GetOrderInvoiceOutput` | MANAGER, WAREHOUSE, SALES |
| POST | `/orders/:id/cancel` | `id: UUID; body: Dto.CancelOrderDto` | `CancelOrderOutput` | MANAGER, SALES |
| GET | `/orders/:id` | `id: UUID` | `GetOrderOutput` | MANAGER, WAREHOUSE, SALES |
| PATCH | `/orders/:id` | `id: UUID; body: Dto.UpdateOrderDto` | `UpdateOrderOutput` | MANAGER, SALES |

## pos

[Input DTO](../backend/src/modules/sales/pos/pos.dto.ts) / [Response](../backend/src/modules/sales/pos/pos.response.ts)

| Method | URL | Input | Output | Default roles |
| --- | --- | --- | --- | --- |
| GET | `/pos/products/search` | `query: Queries.ProductQueryDto` | `SearchPosProductsOutput` | MANAGER, SALES |
| GET | `/pos/orders/drafts` | `query: Queries.OrderQueryDto` | `ListPosDraftsOutput` | MANAGER, SALES |
| GET | `/pos/context` | `None` | `GetPosContextOutput` | MANAGER, SALES |
| POST | `/pos/orders` | `body: Dto.CreatePosOrderDto` | `CreatePosOrderOutput` | MANAGER, SALES |
| POST | `/pos/orders/:id/promotion` | `id: UUID; body: Dto.ApplyPosPromotionDto` | `ApplyPosPromotionOutput` | MANAGER, SALES |
| DELETE | `/pos/orders/:id/promotion` | `id: UUID; body: Dto.RemovePosPromotionDto` | `RemovePosPromotionOutput` | MANAGER, SALES |
| POST | `/pos/orders/:id/calculate` | `id: UUID; body: Dto.CalculatePosOrderDto` | `CalculatePosOrderOutput` | MANAGER, SALES |
| PATCH | `/pos/orders/:id/location` | `id: UUID; body: Dto.ChangePosLocationDto` | `ChangePosLocationOutput` | MANAGER, SALES |
| PATCH | `/pos/orders/:id/customer` | `id: UUID; body: Dto.SetPosCustomerDto` | `SetPosCustomerOutput` | MANAGER, SALES |
| PATCH | `/pos/orders/:id/discount` | `id: UUID; body: Dto.SetPosDiscountDto` | `SetPosDiscountOutput` | MANAGER |
| POST | `/pos/orders/:id/cancel` | `id: UUID; body: Dto.CancelPosOrderDto` | `CancelPosOrderOutput` | MANAGER, SALES |
| POST | `/pos/orders/:id/items` | `id: UUID; body: Dto.AddPosItemDto` | `AddPosItemOutput` | MANAGER, SALES |
| POST | `/pos/orders/:id/pay` | `id: UUID; body: Dto.PayPosOrderDto` | `PayPosOrderOutput` | MANAGER, SALES |
| GET | `/pos/orders/:id` | `id: UUID` | `GetPosOrderOutput` | MANAGER, SALES |
| PATCH | `/pos/orders/:id/items/:itemId` | `id: UUID; itemId: UUID; body: Dto.UpdatePosItemDto` | `UpdatePosItemOutput` | MANAGER, SALES |
| DELETE | `/pos/orders/:id/items/:itemId` | `id: UUID; itemId: UUID; body: Dto.RemovePosItemDto` | `RemovePosItemOutput` | MANAGER, SALES |

## promotions

[Input DTO](../backend/src/modules/sales/promotions/promotions.dto.ts) / [Response](../backend/src/modules/sales/promotions/promotions.response.ts)

| Method | URL | Input | Output | Default roles |
| --- | --- | --- | --- | --- |
| GET | `/promotions/available` | `query: Queries.PromotionQueryDto` | `ListAvailablePromotionsOutput` | MANAGER, SALES |
| POST | `/promotions/calculate` | `body: Dto.CalculatePromotionDto` | `CalculatePromotionOutput` | MANAGER, SALES |
| GET | `/promotions/export` | `query: Queries.PromotionQueryDto` | `ExportPromotionsOutput` | MANAGER |
| GET | `/promotions` | `query: Queries.PromotionQueryDto` | `ListPromotionsOutput` | MANAGER, SALES |
| POST | `/promotions` | `body: Dto.CreatePromotionDto` | `CreatePromotionOutput` | MANAGER |
| POST | `/promotions/:id/deactivate` | `id: UUID; body: Dto.DeactivatePromotionDto` | `DeactivatePromotionOutput` | MANAGER |
| POST | `/promotions/:id/activate` | `id: UUID; body: Dto.ActivatePromotionDto` | `ActivatePromotionOutput` | MANAGER |
| GET | `/promotions/:id` | `id: UUID` | `GetPromotionOutput` | MANAGER, SALES |
| PATCH | `/promotions/:id` | `id: UUID; body: Dto.UpdatePromotionDto` | `UpdatePromotionOutput` | MANAGER |
