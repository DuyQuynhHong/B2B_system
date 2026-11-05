# NestJS API workspace

`@b2b/api` là workspace backend của monorepo. Chạy lệnh từ thư mục gốc theo `../README.md`. NestJS nằm trong `src/`. Health check, Identity, 9 API Catalog và 5 API Suppliers đã được triển khai; các module nghiệp vụ khác vẫn là khung rỗng.

`src/config/` kiểm tra môi trường; `src/database/` cung cấp PrismaService; `src/common/` chuẩn hóa response/error; `src/modules/` là ranh giới code cho hai người theo `../docs/team-split.md`.

Database: PostgreSQL `b2b_system`. Migrations: `prisma/migrations/` (init, delivery invoicing, identity roles/refresh tokens). Prisma ORM schema: `prisma/schema.prisma`. API contract: `../b2b_api_checklist_v1_aligned.xlsx`.

Migration `20261014000000_identity_roles_refresh_tokens` chuyển `users.role_id` từ bảng `roles` cũ sang enum `users.role` và tạo bảng lưu hash refresh token. Migration từ chối chạy nếu có role cũ ngoài bảy giá trị cố định; cần kiểm tra/map dữ liệu trước, không xóa user để ép migration chạy. Các migration Identity tiếp theo tạo `password_reset_tokens`; `auth_sessions` cũ không còn được code sử dụng. Migration bảo vệ sẽ dừng nếu bảng cũ có dữ liệu, yêu cầu đối chiếu thủ công trước khi xóa. Không sửa lịch sử migration đã chạy.

## Chạy trên máy mới

1. Cài Node.js tương thích Nest CLI hiện hành (22.22.3+ hoặc 24.15+) và PostgreSQL; tạo database rỗng `b2b_system`.
2. Tại thư mục gốc monorepo, chạy `npm.cmd install` để dùng một lockfile chung.
3. Tạo file `.env` từ `.env.example`, thay `YOUR_PASSWORD` bằng mật khẩu PostgreSQL của máy. File `.env` đã được gitignore. Nếu mật khẩu có ký tự đặc biệt, URL-encode phần mật khẩu.
4. Chạy `npm run db:deploy` để áp dụng migration.
5. Chạy `npm run db:generate` để tạo Prisma Client.
6. Chạy `npm run db:status` để kiểm tra lịch sử migration.

Không cần chạy `db:pull` khi cài trên máy mới: ORM schema đã được lưu trong repo. Lệnh đó chỉ dùng khi chủ động đồng bộ Prisma schema sau thay đổi database được kiểm soát.

Các CHECK constraint và unique index theo `lower(...)` nằm trong migration SQL; Prisma Schema Language chưa biểu diễn đầy đủ các đối tượng này. Khi sửa database, thêm migration mới và review SQL thay vì sửa trực tiếp bằng pgAdmin. `updated_at` được Prisma Client tự cập nhật qua `@updatedAt`.

Migration `delivery_invoicing` dừng nếu đã có hóa đơn, dòng hóa đơn hoặc thanh toán: không thể tự động chuyển phân bổ từ đơn bán sang từng hóa đơn mà không có quyết định nghiệp vụ. Trường hợp này cần lập mapping dữ liệu trước, tuyệt đối không xóa bản ghi cũ để ép migration chạy.

V1 dùng một kho mặc định. Trước khi chạy API nhập/xuất kho, tạo/cấu hình đúng một kho đang hoạt động; service phải báo lỗi khi không tìm thấy hoặc có nhiều hơn một kho. Không nên tạo kho mặc định với địa chỉ giả trong migration.

Backend đã có cấu hình/Prisma/validation/Swagger/health check và module Identity gồm Auth, role guard, Roles, Users. Các quy tắc liên bảng (tổng tiền, số lượng đã giao/nhận, quyền role, state machine) nằm trong service transaction như mô tả trong `../docs/database-schema.md`.

## Tạo tài khoản ADMIN đầu tiên

Sao chép `.env.example` thành `.env`, đặt `JWT_SECRET` ngẫu nhiên và các biến
`ADMIN_USERNAME`, `ADMIN_PASSWORD`, `ADMIN_FULL_NAME`, `ADMIN_EMAIL`, sau đó chạy:

```bash
npm run db:seed
```

Script tạo các role hệ thống và chỉ tạo ADMIN khi username/email chưa tồn tại. Mật khẩu
được đọc từ môi trường, băm bằng scrypt với salt ngẫu nhiên và không nằm trong Git.

## Email đặt lại mật khẩu

Đặt `FRONTEND_URL`, `RESEND_API_KEY` và `RESET_MAIL_FROM` để gửi email qua
Resend. Trong development, nếu chưa cấu hình dịch vụ mail, reset link chỉ được ghi vào
log backend; production sẽ không ghi token ra log.
Khung NestJS đã có cấu hình/Prisma/validation/Swagger/health check. Các quy tắc liên bảng (tổng tiền, số lượng đã giao/nhận, quyền role, state machine) nằm trong service transaction như mô tả trong `../docs/database-schema.md`.

Catalog đã triển khai 9 API Category/Product (không gồm `GET /products/:id/inventory`), DTO/Swagger/test và guard fail-closed. AuthGuard của Identity xác minh token và phiên hiện tại, sau đó gắn principal từ database vào `request.user` trước khi kiểm tra quyền Catalog. Xem hợp đồng tích hợp trong `../docs/architecture.md`.

Catalog được chia theo `src/modules/catalog/categories/` và `products/`: mỗi feature sở hữu controller, service, DTO, response interface, Swagger response model, mapper và test của mình. `shared/` chỉ chứa phần dùng chung trong Catalog (query phân trang, status DTO/enum, guard, lỗi, Swagger decorator). DTO validate đầu vào; service xử lý nghiệp vụ/Prisma; mapper chuyển model sang response interface; response model là class riêng để Swagger có metadata lúc chạy. `CatalogStatus` re-export enum Prisma, không định nghĩa thêm một danh sách trạng thái dễ lệch database. Test HTTP chung nằm ở `catalog.http.test.ts` và kiểm tra đúng 9 route.

Suppliers nằm ở `src/modules/procurement/suppliers/` với 5 endpoint theo checklist; `GET/POST/PATCH` yêu cầu `PURCHASING`, `MANAGER` hoặc `ADMIN`, riêng đổi trạng thái yêu cầu `MANAGER` hoặc `ADMIN`. Response trả ngày giờ ISO và các trường tùy chọn dạng `null`; truy vấn danh sách dùng chung envelope phân trang. Test DTO, service và HTTP/Swagger đi cùng feature.


## Kho m?c ??nh V1

`GET /api/v1/warehouse` d?nh cho user ?? ??ng nh?p; `PATCH /api/v1/warehouse` ch? cho `MANAGER`/`ADMIN`, nh?n `{ code?, name?, address?, status? }`. Response l? `{ success:true, data:{ id, code, name, address, status } }`. Kh?ng c? API t?o ho?c x?a kho.

?? kh?i t?o kho ??u ti?n, ??t `WAREHOUSE_CODE`, `WAREHOUSE_NAME`, `WAREHOUSE_ADDRESS` trong `backend/.env` b?ng th?ng tin th?c t? r?i ch?y `npm run db:seed:warehouse` t? th? m?c g?c. Script kh?ng thay ??i kho ?? t?n t?i, kh?ng t?o ??a ch? gi? v? t? ch?i t?o th?m kho khi database ?? c? d? li?u kho kh?c. Kh?ng ch?y seed t? ??ng l?c kh?i ??ng API.

Service ch?n ??ng m?t kho ACTIVE; n?u kh?ng c? kho ACTIVE nh?ng database ch? c? m?t kho INACTIVE, API v?n cho xem/c?p nh?t ?? k?ch ho?t l?i. Kh?ng c? kho tr? `503 WAREHOUSE_NOT_CONFIGURED`; nhi?u kho ACTIVE ho?c nhi?u kho INACTIVE m? kh?ng c? kho ACTIVE tr? `409 WAREHOUSE_AMBIGUOUS`. Sau khi k?ch ho?t/kh?a, response lu?n gi? nguy?n ID kho. Tr?ng code tr? `409 WAREHOUSE_CODE_TAKEN`; xung ??t transaction tr? `409 WAREHOUSE_CONFIGURATION_CHANGED` ?? client t?i l?i v? th? l?i.

`WarehouseService` ???c export t? `InventoryModule`. Lu?ng nh?p/xu?t kho sau n?y g?i `getActive(tx)` b?ng transaction client ?ang d?ng: h?m t? ch?i kho INACTIVE v?i `409 WAREHOUSE_INACTIVE`. C?c API qu?n l? kho d?ng `getDefault()` ?? v?n c? th? k?ch ho?t l?i kho.


## Import Orders

Feature: `src/modules/procurement/import-orders/`. Seven endpoints use `/api/v1/import-orders`:

| Method | Path suffix | Roles | Success |
|---|---|---|---|
| GET | (none) | PURCHASING, WAREHOUSE, MANAGER, ADMIN | 200, paginated summaries |
| GET | /:id | PURCHASING, WAREHOUSE, MANAGER, ADMIN | 200, detail |
| POST | (none) | PURCHASING, MANAGER, ADMIN | 201, detail |
| PATCH | /:id | PURCHASING, MANAGER, ADMIN | 200, detail |
| POST | /:id/submit | PURCHASING | 200, detail |
| POST | /:id/approve | MANAGER | 200, detail |
| POST | /:id/cancel | PURCHASING, MANAGER | 200, detail |

Roles follow the checklist literally: ADMIN does not implicitly bypass submit/approve/cancel permissions.

Create example:

```json
{
  "supplierId": "11111111-1111-4111-8111-111111111111",
  "orderDate": "2026-10-26",
  "expectedDate": "2026-10-30",
  "note": "Delivery in the morning",
  "items": [
    { "productId": "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", "quantity": "10.125", "unitPrice": "12500.5000" }
  ]
}
```

- Code is generated as `IO-` plus 24 uppercase hexadecimal characters. Creator comes from the authenticated user; status starts at DRAFT. Client-supplied code, creator, status, totals and received quantities are rejected.
- Quantities/prices are decimal strings: positive numeric(18,3) quantity and non-negative numeric(19,4) unit price. Orders contain 1?500 unique products. Each line is rounded half-up to four decimal places; the order total is the sum of those rounded lines. Overflow is rejected before writing.
- Calendar dates use YYYY-MM-DD, without timestamps/timezones. expectedDate cannot precede orderDate; patch validation merges new and existing dates before checking. expectedDate/note accept null to clear them. Required patch fields reject null.
- PATCH only works in DRAFT. Supplying items replaces all draft lines transactionally and resets received quantities to zero; omitted items are preserved. Order code and creator remain unchanged.
- State machine: DRAFT -> SUBMITTED -> APPROVED. Submit/approve accept `{ "note": "..." }` or an empty body; references must still be ACTIVE and stored totals must match the lines. Neither operation changes inventory. PARTIALLY_RECEIVED/RECEIVED will be managed by receipt posting later; QUOTED is not an import-order status.
- Cancel requires `{ "reason": "..." }`, is allowed from DRAFT/SUBMITTED/APPROVED only, and rejects received quantities or any receipt not already CANCELLED. Because the current schema has no cancellation-reason column, the reason is appended to the existing note. Repeated transitions return 409 rather than applying twice.
- All writes use a Serializable transaction. Editing/transitions also lock the parent import_orders row. Future receipt create/post/cancel operations must take that same parent lock before inspecting status, creating receipts or changing received quantities. Concurrent write conflicts return `409 IMPORT_ORDER_CONCURRENT_MODIFICATION`; reload before retrying.
- List query: page/limit/keyword/supplierId/status/fromDate/toDate. Keyword searches order code; dates filter orderDate inclusively. Lists return summaries plus meta; details/actions return the supplier and lines, including receivedQuantity and remainingQuantity as strings.
- Tests use a transaction model and HTTP guards with a mocked database. At home, verify PostgreSQL unique/foreign constraints, row-lock contention, concurrent edits vs submit/approve, and rollback on failed line writes before integrating Product Receipts. No migration is required by this feature.


C?c helper HTTP, format response v? c?ch x? l? l?i d?ng chung ???c m? t? trong [src/common/README.md](src/common/README.md).


19 API Inventory, Product Receipts và Sale Requests được mô tả tại [hướng dẫn nghiệp vụ và kiểm thử](../docs/stock-receipts-sale-requests.md).

30 API Quotations, Sales Orders, Stock Reservations và Deliveries được mô tả tại [luồng báo giá đến giao hàng](../docs/quotations-orders-reservations-deliveries.md).
