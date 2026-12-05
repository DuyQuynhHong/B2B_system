# Database bán lẻ cho NestJS

Backend DH Kiot sử dụng NestJS, Prisma và PostgreSQL. Database mới có 60 bảng ứng dụng theo Prisma schema, ngoài bảng lịch sử `_prisma_migrations`. Migration provision gói dịch vụ và danh mục quyền. Bộ dữ liệu thử được tạo riêng theo [hướng dẫn seed demo](frontend-handoff.md#dữ-liệu-demo-tùy-chọn).

Migration `20261205100000_rebrand_demo_catalog` đổi tên thương hiệu và sản phẩm mẫu của doanh nghiệp `FE_DEMO_28BAAEC2` sang DH Kiot. Combo dùng chung thương hiệu sẽ hiển thị tên mới qua liên kết hiện có.

Các migration đã phát hành được giữ để những database đang chạy tiếp tục nâng cấp theo lịch sử hiện có. Dùng migration mới để dọn cấu trúc dư và chạy seed demo riêng khi cần dữ liệu thử.

Migration `20261121020000_data_visibility` bổ sung `data.cost.read`/`data.profit.read`. Migration `20261121030000_audit_log` tạo bảng `audit_logs` và quyền `audit.read`. Audit tham chiếu actor/doanh nghiệp/chi nhánh bằng khóa ngoại, có index theo thời gian, tài nguyên và người thao tác. Ghi audit cùng transaction nghiệp vụ; thao tác rollback không để lại bản ghi thay đổi đã commit. Runtime role có thể được giới hạn append-only bằng `backend/prisma/runtime-grants.sql`; local owner dùng nghiệm thu vẫn có quyền dọn fixture.

## File chính

- `backend/prisma/schema.prisma`: model Prisma tên PascalCase, field camelCase; ánh xạ bảng/cột PostgreSQL bằng `@@map` và `@map`.
- `backend/prisma/migrations/20261120000000_initial_retail/migration.sql`: SQL khởi tạo, gồm enum, domain, CHECK, khóa ngoại, index và trigger cập nhật thời gian.
- `backend/src/database/prisma.module.ts`: module dùng chung trong NestJS.
- `backend/src/database/prisma.service.ts`: PrismaClient được inject qua constructor, kết nối khi khởi tạo và đóng pool khi module kết thúc.
- `backend/src/database/schema.database.test.ts`: kiểm tra constraint trực tiếp trên PostgreSQL và kết nối NestJS–Prisma. Fixture được rollback.

Không có Python trong phần database của backend.

## Các bảng

| Nhóm | Model Prisma | Bảng PostgreSQL | Vai trò |
| --- | --- | --- | --- |
| SaaS | Business | businesses | Doanh nghiệp sở hữu dữ liệu |
| SaaS | SubscriptionPlan | subscription_plans | Giá, chu kỳ, quota và feature_codes của gói |
| SaaS | Subscription | subscriptions | Lịch sử đăng ký gói và snapshot điều kiện gói |
| SaaS | SubscriptionPayment | subscription_payments | Thanh toán gói dịch vụ |
| Phân quyền | User | users | Tài khoản, vai trò, chi nhánh làm việc |
| Phân quyền | Role | roles | Vai trò riêng của Business |
| Phân quyền | Permission | permissions | Danh mục quyền hệ thống |
| Phân quyền | RolePermission | role_permissions | Quan hệ nhiều–nhiều Role–Permission |
| Tổ chức | Branch | branches | Chi nhánh |
| Tổ chức | Warehouse | warehouses | Kho; có thể là kho chung không thuộc chi nhánh |
| Tổ chức | EmployeeSchedule | employee_schedules | Lịch làm, hỗ trợ ca qua ngày bằng timestamp |
| Tổ chức | Holiday | holidays | Ngày nghỉ của Business |
| Cấu hình | BusinessSetting | business_settings | Thuế, tiền tệ, múi giờ, tiền tố, kho mặc định |
| Catalog | ProductCategory | categories | Danh mục hàng hóa |
| Catalog | Brand | brands | Thương hiệu |
| Catalog | Product | products | Mã hàng/SKU/barcode, giá, thuế; không lưu tồn |
| Catalog | ProductImage | product_images | Nhiều ảnh sản phẩm |
| Catalog | Combo | combos | Bộ sản phẩm có mã và giá bán |
| Catalog | ComboItem | combo_items | Sản phẩm và định lượng trong combo |
| Đối tác | Supplier | suppliers | Nhà cung cấp |
| Đối tác | Customer | customers | Khách hàng; khách lẻ không bắt buộc tạo bản ghi |
| Kho | Inventory | inventories | Một bản ghi cho mỗi kho–sản phẩm |
| Kho | InventoryTransaction | inventory_transactions | Biến động tồn có dấu và nguồn chứng từ |
| Kho | StockReservation | stock_reservations | Giữ tồn theo dòng đơn/sản phẩm/kho |
| Nhập hàng | Purchase | purchases | Phiếu nhập |
| Nhập hàng | PurchaseItem | purchase_items | Dòng nhập hàng |
| Chuyển kho | StockTransfer | stock_transfers | Kho nguồn và kho đích cùng tham chiếu Warehouse |
| Chuyển kho | StockTransferItem | stock_transfer_items | Sản phẩm và số lượng chuyển |
| Kiểm kê | StockAdjustment | stock_adjustments | Phiếu điều chỉnh |
| Kiểm kê | StockAdjustmentItem | stock_adjustment_items | Tồn hệ thống, thực tế, version và chênh lệch tự tính |
| Bán hàng | Promotion | promotions | Khuyến mãi riêng thuộc Business, giảm trên đơn |
| Bán hàng | Order | orders | Đơn POS/giao hàng, kho xuất, tổng tiền, snapshot khuyến mãi |
| Bán hàng | OrderItem | order_items | Một sản phẩm hoặc combo; snapshot tên/mã/giá/vốn/thuế |
| Bán hàng | OrderItemComponent | order_item_components | Snapshot sản phẩm thực tế bị trừ tồn, gồm thành phần combo |
| Tiền | Payment | payments | Nhiều giao dịch thanh toán cho một đơn |
| Sau bán | SaleReturn | returns | Phiếu hoàn từ đơn gốc và kho nhận hoàn |
| Sau bán | ReturnItem | return_items | Dòng đơn gốc, số lượng, tình trạng, tiền hoàn |
| Tiền | Refund | refunds | Giao dịch hoàn/đảo tiền, liên kết payment gốc và phiếu hoàn nếu có |
| Sau bán | Invoice | invoices | Một hóa đơn nội bộ mỗi đơn, snapshot người bán/mua/dòng hàng |
| Sau bán | Delivery | deliveries | Một thông tin giao hàng mỗi đơn và người được phân công |
| Tài chính | CashbookEntry | cashbook_entries | Khoản thu/chi thủ công, tránh ghi trùng nguồn Payment/Refund |
| Tài chính | CashSettlement | cash_settlements | Kỳ kết tiền của chi nhánh, tiền đầu kỳ và chênh lệch |

37 class nghiệp vụ trong VPP được ánh xạ thành bảng; không tạo bảng cho hai subclass rỗng SourceWarehouse/TargetWarehouse. Năm bảng bổ sung là RolePermission, ProductImage, OrderItemComponent, StockReservation và Refund.

Hai bảng xác thực bổ sung trong migration `20261120010000_auth_sessions`: `auth_sessions` lưu hash access/refresh token, hạn sử dụng và thời điểm thu hồi; `password_reset_tokens` lưu hash token, thời hạn và trạng thái đã dùng. Cả hai có FK ghép Business–User. Raw token không được lưu trong database.

## Quan hệ và kiểu dữ liệu

- ID dùng UUID. Các bảng thuộc tenant có `business_id`; khóa ngoại ghép với `business_id` ngăn gắn bản ghi của doanh nghiệp khác. Permission và SubscriptionPlan là dữ liệu toàn nền tảng.
- Tiền/giá dùng Decimal `numeric(20,4)`, số lượng dùng `numeric(20,3)`, thuế là phần trăm `numeric(7,4)`. Không dùng float cho tiền.
- Thời điểm dùng `timestamptz`; ngày nghiệp vụ dùng `date`. Múi giờ mặc định của Business là `Asia/Ho_Chi_Minh`.
- Các connection trong pool Prisma được cấu hình UTC để giá trị timestamp ghi/đọc khớp với UTC thực tế trong PostgreSQL. Quy tắc ngày nghiệp vụ Việt Nam vẫn được xử lý riêng ở tầng nghiệp vụ.
- `created_at` mặc định thời gian tạo; `updated_at` có trigger tự cập nhật. Các bảng liên kết/ledger bất biến về ý nghĩa chỉ có thời gian tạo khi phù hợp.
- Mã sản phẩm, SKU, barcode, mã chứng từ unique trong Business. Username/email không phân biệt hoa thường; đăng ký mới từ chối username hoặc email đã tồn tại trên toàn hệ thống để phù hợp với login không cần business code. Giá trị SKU/barcode/email chưa có phải lưu NULL, không dùng chuỗi rỗng.
- Các khóa ngoại không cascade xóa chứng từ. Việc cấm xóa/sửa chứng từ đã ghi sổ vẫn cần được triển khai trong service và quyền database khi đưa vào vận hành.

## Những lựa chọn áp dụng cho bản đầu

1. Một User có một Role và tối đa một Branch hiện tại; lịch làm lưu chi nhánh tại thời điểm xếp ca. OWNER/quản lý chuỗi có thể không gắn Branch. Một Warehouse có thể thuộc một Branch hoặc là kho chung của Business.
2. Một Order có một kho xuất và tối đa một Promotion; customer tùy chọn. Kho xuất có thể trống ở đơn nháp, bắt buộc khi xác nhận/hoàn thành. Quyền dùng kho chung/kho chi nhánh khác do service kiểm tra.
3. Promotion không nối Product/Category. Order lưu FK cùng code, loại giảm, mức giảm và số tiền giảm tại thời điểm áp dụng. Sửa Promotion không làm đổi snapshot đơn cũ.
4. OrderItem phải là Product hoặc Combo. Thành phần combo lúc bán lưu trong OrderItemComponent; không đọc cấu hình combo hiện tại để hoàn/trừ tồn cho đơn cũ.
5. Một phiếu hoàn nhận về một kho. ReturnItem có cả order_id để FK bảo đảm dòng hoàn thuộc đúng đơn của phiếu hoàn. Hàng hỏng không tự nhập tồn bán được.
6. Một đơn có nhiều Payment/Refund; có trạng thái PARTIALLY_REFUNDED. Tiền mặt bắt buộc received_amount/change_amount và CHECK tiền thừa. Các giao dịch cần idempotency_key ổn định khi retry.
7. Một Order có tối đa một Invoice và một Delivery. Bản đầu chưa mô hình giao nhiều đợt hoặc nhiều hóa đơn cho cùng đơn.
8. Kết tiền theo kỳ `[period_start, period_end)` của chi nhánh, tối đa một kỳ OPEN mỗi chi nhánh. Chưa tách nhiều ngăn kéo/quầy tiền. Service phải chặn khoảng kỳ chồng nhau.
9. CashbookEntry chỉ ghi thu/chi thủ công. Tiền hệ thống = tiền đầu kỳ + Payment CASH thành công − Refund CASH thành công + thu CASH thủ công − chi CASH thủ công trong kỳ. Không tự thêm tiền bán hàng vào cả Payment và CashbookEntry.
10. Tồn âm được biểu diễn trong Inventory để hỗ trợ cấu hình allowNegativeStock. Số lượng mua/bán/chuyển phải dương; số lượng thực tế kiểm kê được bằng 0. InventoryTransaction.quantity có dấu: nhập dương, xuất âm.

## Quy ước tính tổng

`Order.subtotal` là tổng tiền hàng trước giảm giá và thuế. `discount_amount` gồm giảm dòng và giảm thủ công; `promotion_discount_amount` tách riêng. Tổng đơn = subtotal − discount_amount − promotion_discount_amount + tax_amount. `OrderItem.line_total` phản ánh giảm/thuế của dòng; phân bổ giảm toàn đơn khi hoàn hàng cần do service tính và lưu nhất quán.

Phiếu nhập dùng tổng tiền hàng − tổng giảm giá + thuế. Các CHECK bảo vệ phép tính trong cùng hàng; tổng chứng từ so với tổng các dòng được service kiểm tra trong transaction. Migration `20261120020000_retail_workflows` bổ sung giá vốn bình quân: `inventories.average_cost`, `inventory_transactions.unit_cost` và `stock_transfer_items.unit_cost`; đơn hàng lưu thời điểm đã xuất kho để ngăn xuất trùng.

## Lệnh sử dụng

Từ gốc repository, cấu hình `DATABASE_URL` trong `backend/.env` theo `.env.example` rồi chạy:

```powershell
npm.cmd ci
npm.cmd run db:generate
npm.cmd run db:deploy
npm.cmd run db:status
npm.cmd run build:api
npm.cmd run test:api
npm.cmd run test:db
```

Database local hiện tại đã baseline migration đầu bằng `prisma migrate resolve --applied 20261120000000_initial_retail`, không chạy lại CREATE TABLE trên dữ liệu đã tồn tại. Với database mới, tạo database trống rồi dùng `db:deploy`. Không dùng reset hoặc `db push` để thay cho migration SQL này.

Prisma schema không biểu diễn đầy đủ CHECK, domain, expression index, trigger và generated column của PostgreSQL. Giữ migration SQL làm nguồn cho các tính năng này; kiểm tra SQL khi tạo migration tiếp theo. Không gửi `difference` vào thao tác ghi từ Prisma vì đây là cột PostgreSQL tự sinh.

Đã triển khai [Auth/Business](api-auth-business.md) và [các nhóm API nghiệp vụ](api-contracts-v4.md), gồm kiểm tra quota, ghi sổ tồn, tính giá vốn bình quân, đối soát tiền và kiểm tra chuyển trạng thái chứng từ trong transaction. Tenant scope được áp dụng ở service/repository từ danh tính đã xác thực; chưa dùng PostgreSQL RLS. Khóa ngoại theo tenant bảo vệ tham chiếu nhưng không tự ngăn SELECT dữ liệu của tenant khác.
