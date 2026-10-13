# B2B System — PostgreSQL relational schema v1

Nguồn: `systemclass10.vpp` (`SystemClass`, 43 classes, 47 associations).

Trạng thái: đặc tả v1 cho bước 1–2. Migration SQL và Prisma ORM schema nằm trong `backend/prisma/`; tài liệu này không phải file SQL để chạy trực tiếp.

## 1. Quy ước đã chốt

- PostgreSQL, tên bảng/cột dùng `snake_case`, tên bảng số nhiều.
- PK dùng `uuid`, sinh bằng `gen_random_uuid()`.
- Thời gian dùng `timestamptz`, lưu UTC; ngày nghiệp vụ dùng `date`.
- Tiền dùng `numeric(19,4)`; số lượng dùng `numeric(18,3)`; phần trăm dùng `numeric(5,2)`.
- Mọi FK đều có index. FK bắt buộc dùng `ON DELETE RESTRICT`; quan hệ cha–item dùng `ON DELETE CASCADE`; FK tùy chọn dùng `ON DELETE SET NULL` khi phù hợp.
- Không hard-delete chứng từ. Trạng thái nghiệp vụ quyết định khả năng hủy/khóa.
- `created_at` mặc định `now()`; `updated_at` được ORM tự cập nhật.
- `code`, `username`, email dùng so sánh không phân biệt hoa thường thông qua unique index trên `lower(column)` khi cần.
- Các cột `*_list` trong class diagram là navigation property, không trở thành cột database.

Ký hiệu: `PK` primary key, `FK` foreign key, `UQ` unique, `NN` not null, `NULL` nullable.

## 2. Điều chỉnh khi chuyển từ class sang relational model

1. `Manager`, `SaleStaff`, `WarehouseStaff` là subtype rỗng của `Users`. V1 dùng `users.role` kiểu enum cố định, không tạo ba bảng subtype hoặc bảng `roles`.
2. `ChatRoom`, `Message` đang rỗng và không có association nên chưa đưa vào schema v1.
3. Bổ sung các FK bị ẩn bởi composition/navigation property: `customer_id`, `price_list_id`, `import_order_id`, `product_receipt_id`, `sale_request_id`, `sales_order_id`, `payment_id`, `sale_return_id`, `stock_adjustment_id`.
4. Bổ sung `quotation_items.product_id`; nếu không có cột này thì quotation item không xác định được sản phẩm.
5. Bổ sung `warehouse_id` cho inventory, inventory transaction, receipt, reservation, delivery và stock adjustment; nếu không có các cột này thì class `Warehouses` không tham gia được vào luồng tồn kho.
6. Các association tới subtype user được FK thẳng tới `users.id`; service kiểm tra role tương ứng.
7. `approval_requests.reference_id` và `inventory_transactions.reference_id` là polymorphic reference nên không thể tạo FK vật lý; tính hợp lệ được kiểm tra trong service/transaction.

### Quyết định nghiệp vụ v1 sau khi chốt API

- V1 chỉ vận hành **một kho**. Giữ `warehouse_id` trong schema để bảo toàn lịch sử và cho phép mở rộng sau này; seed một kho mặc định, API không nhận `warehouseId`, service phải lấy đúng kho mặc định và từ chối xử lý nếu chưa cấu hình hoặc có nhiều kho hoạt động. Không tự chọn một kho bất kỳ.
- Không dùng trạng thái `WAITING_STOCK`. Đơn được xác nhận với chiến lược giữ hàng một phần vẫn ở `CONFIRMED`; lượng thiếu được tính từ số lượng đặt, đã giao và đang giữ. Chỉ được xuất đợt giao có đủ hàng giữ tương ứng.
- Báo giá thuộc v1. Đơn bán tạo từ báo giá lưu `quotation_id`; backend lấy ảnh chụp mặt hàng/giá từ báo giá `ACCEPTED`, không tin tổng tiền do client gửi. `sale_requests` có trạng thái `QUOTED` khi đã gửi ít nhất một báo giá.
- Một đơn bán có thể có nhiều đợt giao và nhiều hóa đơn. Mỗi hóa đơn tham chiếu đúng một đợt giao `DELIVERED`; mỗi đợt giao có tối đa một hóa đơn chưa `VOID`. Hóa đơn `VOID` được giữ lại để kiểm toán và có thể lập lại cho cùng đợt giao.
- Mỗi dòng hóa đơn tham chiếu một `delivery_item_id`; số lượng, sản phẩm và giá được lấy từ đợt giao/đơn bán, không do client tự tính. Tổng lượng trên hóa đơn còn hiệu lực không được vượt lượng giao. Khi phân bổ tiền và làm tròn theo từng đợt, đợt cuối nhận sai số làm tròn để tổng hóa đơn khớp đơn bán.
- Thanh toán phân bổ theo `invoice_id` (không theo đơn bán). Chỉ phân bổ vào hóa đơn đã phát hành, cùng khách hàng, không vượt số dư. Hoàn tất/hủy thanh toán phải cập nhật phân bổ, `invoices.paid_amount`, trạng thái hóa đơn và `sales_orders.payment_status` trong một transaction. Không cho `VOID` hóa đơn còn tiền đã phân bổ; phải đảo/hủy thanh toán trước.
- Công nợ phải thu chỉ tính số dư của hóa đơn đã phát hành (`ISSUED`, `PARTIALLY_PAID`, `OVERDUE`), không tính hóa đơn `DRAFT`/`VOID` hay giá trị đơn chưa lập hóa đơn. `sales_orders.total_amount - tổng tiền đã thu` là số dư đơn hàng, **không đồng nghĩa** công nợ đã lập hóa đơn.
- V1 chỉ giải phóng **toàn bộ** một dòng giữ hàng; lưu `release_reason`, chưa hỗ trợ giải phóng một phần. Nhận hàng trả chấp nhận toàn bộ số lượng đã duyệt; chỉ mặt hàng `RESALABLE` được nhập lại kho. Nếu cần nhận một phần, phải bổ sung mô hình ghi nhận số lượng thực nhận ở phiên bản sau.

## 3. Enum

```text
entity_status              ACTIVE | INACTIVE
user_status                ACTIVE | INACTIVE | LOCKED
user_role                  ADMIN | MANAGER | SALES | PURCHASING | WAREHOUSE | DELIVERY | ACCOUNTANT
discount_type              PERCENTAGE | FIXED_AMOUNT
policy_status              DRAFT | ACTIVE | INACTIVE | EXPIRED
import_order_status        DRAFT | SUBMITTED | APPROVED | PARTIALLY_RECEIVED | RECEIVED | CANCELLED
receipt_status             DRAFT | POSTED | CANCELLED
sale_request_status        DRAFT | SUBMITTED | QUOTED | APPROVED | REJECTED | CANCELLED
quotation_status           DRAFT | SENT | ACCEPTED | REJECTED | EXPIRED | CANCELLED
sales_order_status         DRAFT | CONFIRMED | PROCESSING | PARTIALLY_DELIVERED | DELIVERED | COMPLETED | CANCELLED
order_payment_status       UNPAID | PARTIALLY_PAID | PAID | OVERDUE
reservation_status         ACTIVE | RELEASED | CONSUMED | EXPIRED | CANCELLED
delivery_status            PENDING | PREPARING | SHIPPED | DELIVERED | FAILED | CANCELLED
invoice_status             DRAFT | ISSUED | PARTIALLY_PAID | PAID | OVERDUE | VOID
payment_method             CASH | BANK_TRANSFER | CARD | E_WALLET | OTHER
payment_status             PENDING | COMPLETED | FAILED | CANCELLED | REFUNDED
sale_return_status         REQUESTED | APPROVED | REJECTED | RECEIVED | COMPLETED | CANCELLED
stock_adjustment_status    DRAFT | PENDING_APPROVAL | APPROVED | POSTED | REJECTED | CANCELLED
inventory_transaction_type RECEIPT | DELIVERY | CUSTOMER_RETURN | SUPPLIER_RETURN | ADJUSTMENT_IN | ADJUSTMENT_OUT | RESERVATION | RELEASE
approval_entity_type       STOCK_ADJUSTMENT | SALE_RETURN | DISCOUNT_POLICY | SALES_ORDER
approval_status            PENDING | APPROVED | REJECTED | CANCELLED
return_item_condition      RESALABLE | DAMAGED | DEFECTIVE | OTHER
```

## 4. Tables

### Identity

#### `users`

| Column | Type | Constraint |
|---|---|---|
| `id` | `uuid` | PK |
| `username` | `varchar(50)` | NN, unique case-insensitive |
| `password_hash` | `varchar(255)` | NN |
| `full_name` | `varchar(120)` | NN |
| `email` | `varchar(255)` | NN, unique case-insensitive |
| `phone` | `varchar(20)` | NULL |
| `status` | `user_status` | NN, default `ACTIVE` |
| `role` | `user_role` | NN; một trong bảy role cố định |
| `created_at` | `timestamptz` | NN, default `now()` |
| `updated_at` | `timestamptz` | NN |

Indexes: `(role)`, `(status)`, partial unique `phone WHERE phone IS NOT NULL`.

#### `refresh_tokens`

`id uuid PK` là selector công khai của token; `user_id uuid NN FK → users.id ON DELETE CASCADE`; `token_hash varchar(64) NN UQ` lưu SHA-256 hex của **toàn bộ opaque refresh token**, không lưu token gốc; `family_id uuid NN` nhóm các lần xoay token trong một phiên; `expires_at timestamptz NN`, `family_expires_at timestamptz NN`, `used_at timestamptz NULL`, `revoked_at timestamptz NULL`, `created_at timestamptz NN DEFAULT now()`.

Checks: hash gồm 64 ký tự hex thường, `expires_at > created_at`, `family_expires_at >= expires_at`. Indexes: `user_id`, `family_id`, `expires_at`. Giữ token đã dùng cho đến khi hết thời hạn family để phát hiện dùng lại. Xóa dữ liệu hết hạn theo chính sách lưu trữ sau này.

### Hợp đồng Auth v1

- `UserResponse.role` là chuỗi `user_role`, không phải object và không có `roleId`. `GET /roles` chỉ trả danh sách bảy giá trị cố định; không có API tạo/sửa role.
- `POST /auth/login` trả `{ accessToken, refreshToken, expiresIn, user }`, trong đó `expiresIn` là số giây còn hiệu lực của access token. `POST /auth/refresh` nhận `{ refreshToken }`, trả cặp token mới và `expiresIn`. `POST /auth/logout` nhận `{ refreshToken }` để thu hồi family của phiên đó. Các đường dẫn đầy đủ có prefix `/api/v1`.
- Access token là JWT ngắn hạn (dự kiến 15 phút). Refresh token là chuỗi ngẫu nhiên bí mật tối thiểu 256 bit, dạng `id.secret`, dùng một lần; thời hạn dự kiến 7 ngày cho mỗi token, tối đa 30 ngày cho một family. Đây là giá trị thiết kế, chưa có Auth service thực thi.
- Khi refresh, khóa và kiểm tra bản ghi token trong transaction, so sánh hash an toàn, đánh dấu token cũ đã dùng, tạo token mới cùng family và chỉ trả token mới sau khi transaction thành công. Nếu một token hợp lệ nhưng đã dùng bị phát lại, thu hồi cả family. Token hết hạn/thu hồi, user `INACTIVE`/`LOCKED` đều bị từ chối.
- Đổi mật khẩu hoặc khóa/vô hiệu user thu hồi tất cả refresh-token family của user. Logout thu hồi family hiện tại. Access token đã phát hành không bị thu hồi tức thời nếu chỉ kiểm tra chữ ký JWT; guard phải kiểm tra trạng thái user và việc đổi mật khẩu khi cần thu hồi ngay, nếu không phải chấp nhận tối đa 15 phút hiệu lực còn lại.
- Client web sau này phải bảo vệ refresh token bằng cookie `HttpOnly`, `Secure`, `SameSite` phù hợp và cơ chế chống CSRF nếu dùng cookie. Không lưu refresh token trong localStorage hoặc log. Khi chọn cookie, cập nhật contract HTTP tương ứng trước khi triển khai frontend.

### Customer management

#### `customer_groups`

`id uuid PK`, `name varchar(100) NN UQ`, `description text NULL`.

#### `customers`

`id uuid PK`, `code varchar(30) NN UQ`, `name varchar(200) NN`, `tax_code varchar(30) NULL`, `email varchar(255) NULL`, `phone varchar(20) NULL`, `status entity_status NN DEFAULT ACTIVE`, `customer_group_id uuid NULL FK → customer_groups.id`, `created_at timestamptz NN`, `updated_at timestamptz NN`.

Indexes: `customer_group_id`, `(status, name)`, partial unique `tax_code WHERE tax_code IS NOT NULL`.

#### `customer_addresses`

`id uuid PK`, `customer_id uuid NN FK → customers.id ON DELETE CASCADE`, `address text NN`, `province varchar(100) NULL`, `district varchar(100) NULL`, `ward varchar(100) NULL`, `is_default boolean NN DEFAULT false`.

Indexes: `customer_id`; partial unique `customer_id WHERE is_default = true`.

#### `positions`

`id uuid PK`, `name varchar(100) NN UQ`.

#### `customer_contacts`

`id uuid PK`, `customer_id uuid NN FK → customers.id ON DELETE CASCADE`, `name varchar(120) NN`, `phone varchar(20) NULL`, `email varchar(255) NULL`, `position_id uuid NULL FK → positions.id`, `is_primary boolean NN DEFAULT false`.

Indexes: `customer_id`, `position_id`; partial unique `customer_id WHERE is_primary = true`.

### Catalog and pricing

#### `product_categories`

`id uuid PK`, `name varchar(120) NN UQ`, `description text NULL`, `status entity_status NN DEFAULT ACTIVE`.

#### `products`

`id uuid PK`, `code varchar(30) NN UQ`, `name varchar(200) NN`, `category_id uuid NN FK → product_categories.id`, `unit varchar(32) NN`, `base_price numeric(19,4) NN CHECK (base_price >= 0)`, `status entity_status NN DEFAULT ACTIVE`, `description text NULL`, `created_at timestamptz NN`, `updated_at timestamptz NN`.

Indexes: `category_id`, `(status, name)`.

#### `discount_policies`

`id uuid PK`, `name varchar(150) NN`, `discount_type discount_type NN`, `discount_value numeric(19,4) NN`, `min_quantity numeric(18,3) NULL`, `max_quantity numeric(18,3) NULL`, `start_date date NN`, `end_date date NULL`, `status policy_status NN DEFAULT DRAFT`, `customer_group_id uuid NULL FK → customer_groups.id`, `product_id uuid NULL FK → products.id`.

Checks: `discount_value >= 0`; percentage `<= 100`; quantities positive; `max_quantity >= min_quantity`; `end_date >= start_date`.

Indexes: `customer_group_id`, `product_id`, `(status, start_date, end_date)`.

#### `price_lists`

`id uuid PK`, `name varchar(150) NN`, `start_date date NN`, `end_date date NULL`, `status policy_status NN DEFAULT DRAFT`, `customer_group_id uuid NULL FK → customer_groups.id`, `customer_id uuid NULL FK → customers.id`.

Checks: `end_date >= start_date`; không được đồng thời có cả `customer_group_id` và `customer_id`.

Indexes: `customer_group_id`, `customer_id`, `(status, start_date, end_date)`.

#### `price_list_items`

`id uuid PK`, `price_list_id uuid NN FK → price_lists.id ON DELETE CASCADE`, `product_id uuid NN FK → products.id`, `price numeric(19,4) NN CHECK (price >= 0)`, `min_quantity numeric(18,3) NN DEFAULT 1 CHECK (min_quantity > 0)`.

Unique: `(price_list_id, product_id, min_quantity)`. Indexes: `product_id`.

### Warehouse and inventory

#### `warehouses`

`id uuid PK`, `code varchar(30) NN UQ`, `name varchar(150) NN`, `address text NN`, `status entity_status NN DEFAULT ACTIVE`.

#### `inventory`

`id uuid PK`, `warehouse_id uuid NN FK → warehouses.id`, `product_id uuid NN FK → products.id`, `quantity numeric(18,3) NN DEFAULT 0`, `reserved_quantity numeric(18,3) NN DEFAULT 0`, `updated_at timestamptz NN`.

Checks: `quantity >= 0`, `reserved_quantity >= 0`, `reserved_quantity <= quantity`. Unique: `(warehouse_id, product_id)`. Index: `product_id`.

#### `inventory_transactions`

`id uuid PK`, `warehouse_id uuid NN FK → warehouses.id`, `product_id uuid NN FK → products.id`, `type inventory_transaction_type NN`, `quantity numeric(18,3) NN CHECK (quantity > 0)`, `reference_id uuid NULL`, `reference_type varchar(50) NULL`, `note text NULL`, `created_by uuid NN FK → users.id`, `created_at timestamptz NN DEFAULT now()`.

Indexes: `(warehouse_id, product_id, created_at)`, `(reference_type, reference_id)`, `created_by`.

#### `stock_reservations`

`id uuid PK`, `warehouse_id uuid NN FK → warehouses.id`, `sale_order_item_id uuid NN FK → sale_order_items.id`, `quantity numeric(18,3) NN CHECK (quantity > 0)`, `status reservation_status NN DEFAULT ACTIVE`, `release_reason text NULL`, `created_at timestamptz NN DEFAULT now()`.

Indexes: `warehouse_id`, `sale_order_item_id`, `(status, created_at)`.

### Procurement and receiving

#### `suppliers`

`id uuid PK`, `code varchar(30) NN UQ`, `name varchar(200) NN`, `tax_code varchar(30) NULL`, `email varchar(255) NULL`, `phone varchar(20) NULL`, `address text NULL`, `status entity_status NN DEFAULT ACTIVE`, `created_at timestamptz NN`, `updated_at timestamptz NN`.

Index: `(status, name)`; partial unique `tax_code WHERE tax_code IS NOT NULL`.

#### `import_orders`

`id uuid PK`, `code varchar(30) NN UQ`, `supplier_id uuid NN FK → suppliers.id`, `created_by uuid NN FK → users.id`, `status import_order_status NN DEFAULT DRAFT`, `order_date date NN`, `expected_date date NULL`, `total_amount numeric(19,4) NN DEFAULT 0`, `note text NULL`.

Checks: `total_amount >= 0`, `expected_date >= order_date`. Indexes: `supplier_id`, `created_by`, `(status, order_date)`.

#### `import_order_items`

`id uuid PK`, `import_order_id uuid NN FK → import_orders.id ON DELETE CASCADE`, `product_id uuid NN FK → products.id`, `quantity numeric(18,3) NN`, `unit_price numeric(19,4) NN`, `received_quantity numeric(18,3) NN DEFAULT 0`, `total_amount numeric(19,4) NN`.

Checks: quantities and prices non-negative, `quantity > 0`, `received_quantity <= quantity`. Unique: `(import_order_id, product_id)`. Index: `product_id`.

#### `product_receipts`

`id uuid PK`, `code varchar(30) NN UQ`, `import_order_id uuid NN FK → import_orders.id`, `warehouse_id uuid NN FK → warehouses.id`, `received_date date NN`, `status receipt_status NN DEFAULT DRAFT`, `note text NULL`, `received_by uuid NN FK → users.id`.

Indexes: `import_order_id`, `warehouse_id`, `received_by`, `(status, received_date)`.

#### `product_receipt_items`

`id uuid PK`, `product_receipt_id uuid NN FK → product_receipts.id ON DELETE CASCADE`, `import_order_item_id uuid NN FK → import_order_items.id`, `quantity numeric(18,3) NN CHECK (quantity > 0)`, `note text NULL`.

Unique: `(product_receipt_id, import_order_item_id)`. Index: `import_order_item_id`.

### Sales

#### `sale_requests`

`id uuid PK`, `code varchar(30) NN UQ`, `status sale_request_status NN DEFAULT DRAFT`, `requested_date date NN`, `note text NULL`, `requested_by_contact_id uuid NN FK → customer_contacts.id`.

Indexes: `requested_by_contact_id`, `(status, requested_date)`.

#### `sale_request_items`

`id uuid PK`, `sale_request_id uuid NN FK → sale_requests.id ON DELETE CASCADE`, `product_id uuid NN FK → products.id`, `quantity numeric(18,3) NN CHECK (quantity > 0)`, `note text NULL`.

Unique: `(sale_request_id, product_id)`. Index: `product_id`.

#### `quotations`

`id uuid PK`, `code varchar(30) NN UQ`, `created_by uuid NN FK → users.id`, `status quotation_status NN DEFAULT DRAFT`, `valid_from date NN`, `valid_until date NN`, `subtotal numeric(19,4) NN`, `discount_amount numeric(19,4) NN DEFAULT 0`, `tax_amount numeric(19,4) NN DEFAULT 0`, `total_amount numeric(19,4) NN`, `note text NULL`, `rejection_reason text NULL`, `customer_id uuid NN FK → customers.id`, `sale_request_id uuid NULL FK → sale_requests.id`.

Checks: monetary values non-negative, `valid_until >= valid_from`. Indexes: `created_by`, `customer_id`, `sale_request_id`, `(status, valid_until)`.

#### `quotation_items`

`id uuid PK`, `quotation_id uuid NN FK → quotations.id ON DELETE CASCADE`, `product_id uuid NN FK → products.id`, `quantity numeric(18,3) NN`, `unit_price numeric(19,4) NN`, `discount_percent numeric(5,2) NN DEFAULT 0`, `discount_amount numeric(19,4) NN DEFAULT 0`, `tax_percent numeric(5,2) NN DEFAULT 0`, `total_amount numeric(19,4) NN`.

Checks: `quantity > 0`; money non-negative; percentages from 0 to 100. Unique: `(quotation_id, product_id)`. Index: `product_id`.

#### `sales_orders`

`id uuid PK`, `code varchar(30) NN UQ`, `created_by uuid NN FK → users.id`, `status sales_order_status NN DEFAULT DRAFT`, `order_date date NN`, `subtotal numeric(19,4) NN`, `discount_amount numeric(19,4) NN DEFAULT 0`, `tax_amount numeric(19,4) NN DEFAULT 0`, `total_amount numeric(19,4) NN`, `payment_due_date date NULL`, `payment_status order_payment_status NN DEFAULT UNPAID`, `note text NULL`, `customer_id uuid NN FK → customers.id`, `request_id uuid NULL FK → sale_requests.id`, `quotation_id uuid NULL FK → quotations.id`, `shipping_address_id uuid NN FK → customer_addresses.id`.

Checks: monetary values non-negative; `payment_due_date >= order_date`. Indexes: `created_by`, `customer_id`, `request_id`, `quotation_id`, `shipping_address_id`, `(status, order_date)`, `(payment_status, payment_due_date)`.

#### `sale_order_items`

`id uuid PK`, `sales_order_id uuid NN FK → sales_orders.id ON DELETE CASCADE`, `product_id uuid NN FK → products.id`, `quantity numeric(18,3) NN`, `unit_price numeric(19,4) NN`, `discount_percent numeric(5,2) NN DEFAULT 0`, `discount_amount numeric(19,4) NN DEFAULT 0`, `tax_percent numeric(5,2) NN DEFAULT 0`, `total_amount numeric(19,4) NN`, `delivered_quantity numeric(18,3) NN DEFAULT 0`.

Checks: quantities/prices non-negative, `quantity > 0`, `delivered_quantity <= quantity`, percentages from 0 to 100. Unique: `(sales_order_id, product_id)`. Index: `product_id`.

### Fulfillment and finance

#### `deliveries`

`id uuid PK`, `code varchar(30) NN UQ`, `batch_no varchar(50) NULL`, `warehouse_id uuid NN FK → warehouses.id`, `assigned_to uuid NULL FK → users.id`, `status delivery_status NN DEFAULT PENDING`, `delivery_date date NULL`, `delivered_at timestamptz NULL`, `received_by varchar(120) NULL`, `failure_reason text NULL`, `cancel_reason text NULL`, `note text NULL`, `sales_order_id uuid NN FK → sales_orders.id`, `shipping_address_id uuid NN FK → customer_addresses.id`.

Indexes: `warehouse_id`, `assigned_to`, `sales_order_id`, `shipping_address_id`, `(status, delivery_date)`, `batch_no`.

#### `delivery_items`

`id uuid PK`, `delivery_id uuid NN FK → deliveries.id ON DELETE CASCADE`, `sale_order_item_id uuid NN FK → sale_order_items.id`, `quantity numeric(18,3) NN CHECK (quantity > 0)`.

Unique: `(delivery_id, sale_order_item_id)`. Index: `sale_order_item_id`.

#### `invoices`

`id uuid PK`, `code varchar(30) NN UQ`, `invoice_date date NN`, `due_date date NN`, `subtotal numeric(19,4) NN`, `discount_amount numeric(19,4) NN DEFAULT 0`, `tax_amount numeric(19,4) NN DEFAULT 0`, `total_amount numeric(19,4) NN`, `paid_amount numeric(19,4) NN DEFAULT 0`, `status invoice_status NN DEFAULT DRAFT`, `void_reason text NULL`, `delivery_id uuid NN FK → deliveries.id`, `sales_order_id uuid NN FK → sales_orders.id`, `customer_id uuid NN FK → customers.id`.

Checks: money non-negative, `paid_amount <= total_amount`, `due_date >= invoice_date`. Partial unique: `delivery_id WHERE status <> VOID`; indexes: `delivery_id`, `sales_order_id`, `customer_id`, `(status, due_date)`. Service kiểm tra `delivery_id` thuộc `sales_order_id` và khách hàng của đơn khớp `customer_id`.

#### `invoice_items`

`id uuid PK`, `invoice_id uuid NN FK → invoices.id ON DELETE CASCADE`, `delivery_item_id uuid NN FK → delivery_items.id`, `product_id uuid NN FK → products.id`, `quantity numeric(18,3) NN`, `unit_price numeric(19,4) NN`, `discount_amount numeric(19,4) NN DEFAULT 0`, `tax_amount numeric(19,4) NN DEFAULT 0`, `total_amount numeric(19,4) NN`.

Checks: `quantity > 0`, money non-negative. Unique: `(invoice_id, product_id)`, `(invoice_id, delivery_item_id)`. Indexes: `product_id`, `delivery_item_id`. Service kiểm tra dòng giao thuộc `invoices.delivery_id` và `product_id` khớp dòng đơn bán.

#### `payments`

`id uuid PK`, `code varchar(30) NN UQ`, `amount numeric(19,4) NN CHECK (amount > 0)`, `payment_date timestamptz NN`, `method payment_method NN`, `reference varchar(100) NULL`, `status payment_status NN DEFAULT PENDING`, `created_by uuid NN FK → users.id`, `customer_id uuid NN FK → customers.id`.

Indexes: `created_by`, `customer_id`, `(status, payment_date)`; partial unique `reference WHERE reference IS NOT NULL`.

#### `payment_allocations`

`id uuid PK`, `payment_id uuid NN FK → payments.id ON DELETE CASCADE`, `invoice_id uuid NN FK → invoices.id`, `amount numeric(19,4) NN CHECK (amount > 0)`.

Unique: `(payment_id, invoice_id)`. Index: `invoice_id`.

#### `sale_returns`

`id uuid PK`, `code varchar(30) NN UQ`, `created_by uuid NN FK → users.id`, `requested_by_contact_id uuid NULL FK → customer_contacts.id`, `status sale_return_status NN DEFAULT REQUESTED`, `reason text NN`, `created_at timestamptz NN DEFAULT now()`, `sales_order_id uuid NN FK → sales_orders.id`.

Indexes: `created_by`, `requested_by_contact_id`, `sales_order_id`, `(status, created_at)`.

#### `sale_return_items`

`id uuid PK`, `sale_return_id uuid NN FK → sale_returns.id ON DELETE CASCADE`, `sale_order_item_id uuid NN FK → sale_order_items.id`, `quantity numeric(18,3) NN CHECK (quantity > 0)`, `condition return_item_condition NN`, `note text NULL`.

Unique: `(sale_return_id, sale_order_item_id)`. Index: `sale_order_item_id`.

### Control and approval

#### `stock_adjustments`

`id uuid PK`, `code varchar(30) NN UQ`, `warehouse_id uuid NN FK → warehouses.id`, `status stock_adjustment_status NN DEFAULT DRAFT`, `reason text NN`, `created_at timestamptz NN DEFAULT now()`, `created_by uuid NN FK → users.id`, `approved_by uuid NULL FK → users.id`.

Indexes: `warehouse_id`, `created_by`, `approved_by`, `(status, created_at)`.

#### `stock_adjustment_items`

`id uuid PK`, `stock_adjustment_id uuid NN FK → stock_adjustments.id ON DELETE CASCADE`, `product_id uuid NN FK → products.id`, `system_quantity numeric(18,3) NN`, `actual_quantity numeric(18,3) NN`, `difference numeric(18,3) NN`.

Checks: system/actual quantities non-negative; `difference = actual_quantity - system_quantity`. Unique: `(stock_adjustment_id, product_id)`. Index: `product_id`.

#### `approval_requests`

`id uuid PK`, `type approval_entity_type NN`, `reference_id uuid NN`, `status approval_status NN DEFAULT PENDING`, `reason text NULL`, `created_at timestamptz NN DEFAULT now()`, `processed_at timestamptz NULL`, `processed_by uuid NULL FK → users.id`, `requested_by uuid NN FK → users.id`.

Unique: một approval `PENDING` cho `(type, reference_id)` bằng partial unique index. Indexes: `requested_by`, `processed_by`, `(status, created_at)`, `(type, reference_id)`.

## 5. Ràng buộc phải nằm trong service transaction

- Role đúng với thao tác: sale staff tạo order, warehouse staff nhận/giao hàng, manager duyệt.
- Tổng item phải khớp `subtotal`, discount, tax và `total_amount`; client không được là nguồn tin cho tổng tiền.
- Tổng `payment_allocations.amount` không vượt `payments.amount` và dư nợ order.
- Tổng nhận hàng không vượt `import_order_items.quantity`.
- Tổng giao/giữ hàng không vượt `sale_order_items.quantity` và tồn khả dụng.
- Địa chỉ giao hàng và contact phải thuộc đúng customer của sales order/request.
- Chuyển status theo state machine; không cập nhật tùy ý.
- Post receipt/delivery/return/adjustment phải khóa dòng inventory và ghi `inventory_transactions` trong cùng database transaction.
- `approval_requests.reference_id` phải tồn tại và đúng `type` trước khi tạo/xử lý.

## 6. Thứ tự migration dự kiến

1. Extensions/default UUID và enum.
2. Identity, customer, catalog.
3. Warehouse, supplier, procurement.
4. Sales documents và item tables.
5. Fulfillment, finance, inventory transactions.
6. Approval tables, check constraints, partial/functional indexes.

