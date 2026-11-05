# Báo giá, đơn bán hàng, giữ hàng và giao hàng

30 API được bổ sung trên nền commit `933d9a7`, đối chiếu `b2b_api_checklist_v1_aligned.xlsx`. Trước khi triển khai, source hiện tại chưa có controller/service của 4 feature này. Prefix chung `/api/v1`; Swagger tại `/api/docs` khi không chạy production.

## Cấu trúc và luồng xử lý

Mỗi feature có DTO, controller, service và response model/mapper riêng. Controller nhận input, áp dụng AuthGuard/RolesGuard và chuyển đến service. DTO chặn trường lạ, UUID sai, mảng lồng nhau, lượng không dương và giá trị vượt độ chính xác. Lỗi đi qua `common/http-errors.ts` và global exception filter; response đi qua interceptor và `ApiData` như các feature hiện có.

- `sales/shared/sales-calculation.ts`: công thức Decimal chính xác, làm tròn từng dòng, chặn tràn tiền. Không chuyển tiền/số lượng sang JS Number.
- `sales/shared/sales-pricing.service.ts`: dùng PricingResolveService hiện có trong cùng transaction; giá tại validFrom của báo giá hoặc orderDate của đơn bán. Các chính sách pricing đã nằm trong unitPrice; discountPercent do người lập nhập là phần giảm thêm trên giá đó.
- `sales/shared/sales-references.ts`: kiểm tra khách ACTIVE, sản phẩm ACTIVE, request cùng khách và địa chỉ chưa xóa mềm thuộc khách.
- `sales/shared/order-workflow.ts`: lấy/khóa đơn cha và kiểm tra trạng thái.
- `inventory/stock-reservations/order-stock.service.ts`: dùng chung cho xác nhận đơn, phân bổ, giải phóng, hủy và xuất kho; không lặp công thức giữ hàng ở từng feature.
- `database/prisma-write.service.ts`: transaction Serializable, ánh xạ conflict Prisma/P2034/raw SQL 40001/40P01 thành 409, giữ nguyên lỗi chưa biết cho global filter.
- `crm/shared/customer.response.ts`: response khách hàng/địa chỉ dùng cho chi tiết đơn.

Thứ tự khóa: sale request → quotation → sales order → delivery → inventory theo product ID. Các luồng con giữ khóa sales order trước khi thay đổi reservation/delivery. Chứng từ cha không bị sửa ngược trong luồng giao hàng. Các API invoice/payment triển khai tiếp phải dùng cùng khóa đơn khi thay đổi số dư và trạng thái thanh toán.

## Báo giá: 8 API

| Method | Route | Roles |
|---|---|---|
| GET | `/quotations` | SALES, MANAGER, ADMIN |
| GET | `/quotations/:id` | SALES, MANAGER, ADMIN |
| POST | `/quotations` | SALES, MANAGER |
| PATCH | `/quotations/:id` | SALES, MANAGER |
| POST | `/quotations/:id/send` | SALES, MANAGER |
| POST | `/quotations/:id/accept` | SALES, MANAGER |
| POST | `/quotations/:id/reject` | SALES, MANAGER |
| POST | `/quotations/:id/cancel` | SALES, MANAGER |

```json
{
  "customerId": "UUID",
  "saleRequestId": "UUID hoặc bỏ qua",
  "validFrom": "2026-11-05",
  "validUntil": "2026-12-05",
  "items": [{ "productId": "UUID", "quantity": "10.000", "discountPercent": "5.00", "taxPercent": "8.00" }]
}
```

- Tạo DRAFT, server đặt code/người lập/giá/tổng tiền; body không nhận unitPrice hay tổng tiền. Request liên kết phải cùng khách và SUBMITTED/QUOTED/APPROVED.
- PATCH chỉ DRAFT, chỉ nhận validFrom/validUntil/note/items. Gửi items thay toàn bộ dòng; đổi validFrom tính lại giá; chỉ sửa note hoặc validUntil giữ ảnh chụp giá hiện có.
- Send DRAFT → SENT, request liên kết → QUOTED. Không gửi báo giá đã hết hạn.
- Accept SENT → ACCEPTED, chỉ trong thời hạn validFrom–validUntil theo ngày Việt Nam. Giá đã gửi không đổi theo cập nhật bảng giá/sản phẩm.
- Reject SENT → REJECTED, lưu rejectionReason. Cancel chỉ DRAFT/SENT, lưu lý do trong note và chặn nếu có đơn bán sử dụng.
- Reject/cancel nhận `{ "reason": "..." }`; send/accept không nhận trường nghiệp vụ trong body.

## Đơn bán hàng: 10 API

| Method | Route | Roles |
|---|---|---|
| GET | `/sales-orders` | SALES, WAREHOUSE, ACCOUNTANT, MANAGER, ADMIN |
| GET | `/sales-orders/:id` | SALES, WAREHOUSE, ACCOUNTANT, MANAGER, ADMIN |
| POST | `/sales-orders` | SALES, MANAGER |
| PATCH | `/sales-orders/:id` | SALES, MANAGER |
| GET | `/sales-orders/:id/stock-check` | SALES, MANAGER |
| POST | `/sales-orders/:id/confirm` | SALES, MANAGER |
| POST | `/sales-orders/:id/allocate-stock` | SALES, WAREHOUSE, MANAGER |
| POST | `/sales-orders/:id/cancel` | SALES, MANAGER |
| POST | `/sales-orders/:id/complete` | SALES, MANAGER |
| GET | `/sales-orders/:id/payment-summary` | SALES, ACCOUNTANT, MANAGER, ADMIN |

Tạo từ báo giá:

```json
{
  "customerId": "UUID",
  "quotationId": "UUID báo giá ACCEPTED",
  "shippingAddressId": "UUID địa chỉ của khách",
  "orderDate": "2026-11-05",
  "paymentDueDate": "2026-12-05"
}
```

- Có quotationId: báo giá phải ACCEPTED và cùng khách, sao chép nguyên mặt hàng/giá/tổng tiền, bỏ qua client items. Request của báo giá được liên kết vào đơn; requestId gửi riêng phải khớp nếu báo giá có request.
- Không có quotationId: bắt buộc items; unitPrice có thể nhập, nếu thiếu thì resolve từ pricing; backend tính discount/tax/tổng tiền.
- PATCH chỉ DRAFT; không sửa chứng từ đã có lịch sử giao/giữ hàng. Gửi items thay toàn bộ dòng; chỉ sửa header giữ nguyên ID dòng. Các trường nullable như note/paymentDueDate/requestId/quotationId hỗ trợ null theo quan hệ hợp lệ.
- Confirm nhận `{ "reservationStrategy": "FULL_ONLY" }` hoặc `PARTIAL`. FULL_ONLY thiếu hàng thì rollback toàn bộ. PARTIAL giữ lượng khả dụng, trả shortages, đơn vẫn CONFIRMED. Không có trạng thái WAITING_STOCK.
- Allocate không nhận payload nghiệp vụ, giữ thêm phần thiếu sau khi có tồn mới; gọi lại khi đã đủ không giữ trùng.
- Cancel cần reason; chỉ đơn chưa xuất kho, phải hủy các phiếu giao còn hoạt động trước; giải phóng reservation và ghi RELEASE trong cùng transaction.
- Complete chỉ DELIVERED, mọi dòng đã giao đủ, không có reservation/đợt giao treo, tổng hóa đơn phát hành và số tiền thu đã đủ giá trị đơn. Lặp thao tác sau COMPLETED bị chặn.
- Payment summary phân biệt tổng đơn, tiền đã lập hóa đơn, phần chưa lập hóa đơn, tiền thu, số dư đơn và số dư invoice. Loại DRAFT/VOID; tiền thu lấy paid_amount của invoice đã phát hành; overdue tính theo due_date của invoice còn số dư. Không coi phần chưa lập hóa đơn là công nợ invoice.

## Giữ hàng: 3 API

| Method | Route | Roles |
|---|---|---|
| GET | `/stock-reservations` | SALES, WAREHOUSE, MANAGER, ADMIN |
| GET | `/stock-reservations/:id` | SALES, WAREHOUSE, MANAGER, ADMIN |
| POST | `/stock-reservations/:id/release` | SALES, WAREHOUSE, MANAGER |

- Tạo reservation qua confirm/allocate của đơn, không có endpoint tạo tùy ý.
- Release nhận reason, chỉ ACTIVE và giải phóng toàn bộ dòng. Nếu giải phóng khiến các đợt PENDING/PREPARING không còn đủ lượng giữ, phải xử lý/hủy đợt giao trước.
- Giữ hàng chỉ tăng reserved_quantity và ledger RESERVATION, không giảm tồn vật lý. Giải phóng giảm reserved_quantity và ghi RELEASE.
- Khi một đợt giao chỉ dùng một phần reservation, hệ thống tách phần đã dùng thành CONSUMED và giữ phần dư ACTIVE. Hủy đợt trước xuất kho có thể tách phần RELEASED, đồng thời bảo toàn lượng cần cho các đợt khác. Endpoint release công khai vẫn không nhận quantity.

## Giao hàng: 9 API

| Method | Route | Roles |
|---|---|---|
| GET | `/deliveries` | SALES, WAREHOUSE, DELIVERY, MANAGER, ADMIN |
| GET | `/deliveries/:id` | SALES, WAREHOUSE, DELIVERY, MANAGER, ADMIN |
| POST | `/sales-orders/:salesOrderId/deliveries` | WAREHOUSE, SALES, MANAGER |
| PATCH | `/deliveries/:id` | WAREHOUSE, SALES, MANAGER |
| POST | `/deliveries/:id/prepare` | WAREHOUSE |
| POST | `/deliveries/:id/ship` | WAREHOUSE |
| POST | `/deliveries/:id/deliver` | DELIVERY, WAREHOUSE |
| POST | `/deliveries/:id/fail` | DELIVERY, WAREHOUSE |
| POST | `/deliveries/:id/cancel` | WAREHOUSE, SALES, MANAGER |

```json
{
  "assignedTo": "UUID user DELIVERY đang ACTIVE hoặc bỏ qua",
  "deliveryDate": "2026-11-06",
  "items": [{ "saleOrderItemId": "UUID dòng đơn", "quantity": "4.000" }]
}
```

- Tạo PENDING cho đơn CONFIRMED/PROCESSING/PARTIALLY_DELIVERED. Server đặt code và batchNo tuần tự trong đơn. Mỗi dòng phải thuộc đơn, không trùng; tổng các đợt dự kiến + lượng đã xuất không vượt đơn.
- Có thể lập kế hoạch khi thiếu tồn; ship phải kiểm tra lại đủ reservation/tồn. assignedTo nếu có phải là user DELIVERY ACTIVE; địa chỉ phải thuộc khách, chưa xóa mềm. PATCH chỉ PENDING.
- Prepare PENDING → PREPARING. Ship chỉ PREPARING → SHIPPED: tiêu thụ reservation, giảm reserved_quantity và quantity, tăng delivered_quantity của dòng đơn, ghi RELEASE cho lượng giữ đã tiêu thụ và DELIVERY cho lượng xuất, cùng một transaction.
- deliveredQuantity trong response đơn là lượng đã xuất theo contract ship; trạng thái đơn DELIVERED chỉ khi giao thành công đủ tất cả dòng. Không đánh đồng SHIPPED với bàn giao thành công.
- Deliver chỉ SHIPPED; nhận `{ "receivedBy": "...", "deliveredAt": "ISO timestamp tùy chọn", "note": "tùy chọn" }`, lưu thời điểm và người nhận. DELIVERY chỉ xử lý đợt được giao cho chính mình; WAREHOUSE có thể xác nhận bàn giao. Bỏ deliveredAt thì server đặt hiện tại; chặn timestamp tương lai/không hợp lệ/trước ngày đơn.
- Fail chỉ SHIPPED, lưu failureReason; không tự cộng lại hàng đã xuất, không cho retry/cancel để tạo tồn ảo. Chứng từ thất bại cần được xử lý hàng đã xuất ở luồng trả/đối soát riêng; invoice tương lai chỉ được tạo từ DELIVERED.
- Cancel chỉ PENDING/PREPARING, lưu cancelReason và giải phóng phần giữ tương ứng nhưng không lấy mất lượng giữ cho các đợt còn lại. Không thay đổi tồn vật lý.

## Kiểm thử và database

Không thay schema, không cần migration/seed mới. Dữ liệu demo có thể dùng để đọc ngay. Tạo/sửa/action cần đăng nhập bằng đúng role; ADMIN không tự vượt quyền các action mà checklist không cấp.

```powershell
npm.cmd run test:api
npm.cmd run build:api
```

Chạy từ backend sau khi đã compile test:

```powershell
$env:RUN_DATABASE_TESTS = '1'
node --env-file-if-exists=.env scripts/run-tests.mjs
Remove-Item Env:RUN_DATABASE_TESTS
```

Test HTTP kiểm tra 30 route × 7 role, 401/403, DTO, status và Swagger. Test PostgreSQL tạo fixture UUID riêng và dọn trong finally: ảnh chụp giá, FULL_ONLY rollback, PARTIAL/nhập thêm/allocate, nhiều đợt giao, hủy/giải phóng có bảo toàn đợt khác, ship lặp/đồng thời, giao thất bại, số dư invoice/đơn, complete, hai đơn tranh tồn, rollback khi ledger lỗi FK và đối chiếu ledger/active reservation với inventory. Fixture invoice/payment chỉ phục vụ kiểm tra summary/complete; đây không phải triển khai API billing.

Đồng thời đã sửa 3 lỗi review trước: mảng items lồng nhau, timestamp không parse được và kiểm tra ngày tương lai của phiếu nhập theo UTC. Timestamp nhận dạng có giây và timezone rõ ràng; ngày YYYY-MM-DD vẫn hợp lệ cho bộ lọc lịch sử tồn kho.
