# Inventory, Product Receipts, Sale Requests

Đã kiểm tra source, lịch sử và các nhánh remote sau `git fetch origin`, trên nền `21d0fe3`: chưa có controller của 3 feature này ở `main`, `crm_api_backend`, `identity_api_backend`, `pricing_back_end`. Kiểm tra này không xác nhận được phần code người khác chưa push.

19 route dưới đây dùng prefix `/api/v1`, `AuthGuard`, `RolesGuard`, global validation/filter/interceptor và Swagger tại `/api/docs`. Các role được áp dụng đúng checklist; ADMIN không tự động vượt quyền ở những action chỉ dành cho SALES/WAREHOUSE/MANAGER.

## Tồn kho: 5 API

| Method | Route | Roles |
|---|---|---|
| GET | `/inventory` | SALES, WAREHOUSE, PURCHASING, MANAGER, ADMIN |
| GET | `/inventory/:productId` | SALES, WAREHOUSE, PURCHASING, MANAGER, ADMIN |
| GET | `/products/:id/inventory` | SALES, WAREHOUSE, PURCHASING, MANAGER, ADMIN |
| POST | `/inventory/check-availability` | SALES, MANAGER, ADMIN |
| GET | `/inventory-transactions` | WAREHOUSE, MANAGER, ADMIN |

- Danh sách hỗ trợ `page`, `limit`, `keyword` (mã/tên sản phẩm), `categoryId`, `lowStock`.
- V1 chưa có ngưỡng đặt hàng lại. `lowStock=true` nghĩa là `availableQuantity <= 0`; `false` không áp dụng bộ lọc này. Không ép chuỗi `false` thành boolean `true`.
- Sản phẩm tồn tại nhưng chưa có dòng inventory trả số lượng 0. `updatedAt` khi đó dùng timestamp cập nhật sản phẩm. Sản phẩm không tồn tại trả 404. Có thể đọc tồn của sản phẩm ngừng hoạt động để theo dõi hàng còn lại.
- `quantity`, `reservedQuantity`, `availableQuantity` và số lượng trong response là decimal string 3 chữ số thập phân. Tồn khả dụng = tồn thực tế − đang giữ.
- Availability nhận `{ items: [{ productId, quantity }] }`, trả mảng kết quả theo thứ tự input, không có `meta`, không giữ hàng hoặc thay đổi inventory. Sản phẩm phải ACTIVE; kho phải ACTIVE.
- Lịch sử hỗ trợ `productId`, `type`, `referenceType`, `referenceId`, `from`, `to`, phân trang. Ngày dạng YYYY-MM-DD tính trọn ngày UTC; datetime là mốc chính xác, gồm cả timezone nếu được gửi. `from` không được sau `to`.
- Các API đọc chọn đúng kho mặc định; không nhận `warehouseId` từ client.

## Phiếu nhập kho: 6 API

| Method | Route | Roles | Success |
|---|---|---|---|
| GET | `/product-receipts` | WAREHOUSE, PURCHASING, MANAGER, ADMIN | 200 |
| GET | `/product-receipts/:id` | WAREHOUSE, PURCHASING, MANAGER, ADMIN | 200 |
| POST | `/product-receipts` | WAREHOUSE | 201 |
| PATCH | `/product-receipts/:id` | WAREHOUSE | 200 |
| POST | `/product-receipts/:id/post` | WAREHOUSE | 200 |
| POST | `/product-receipts/:id/cancel` | WAREHOUSE, MANAGER | 200 |

Create:

```json
{
  "importOrderId": "UUID của đơn nhập",
  "receivedDate": "2026-11-03",
  "note": "Kiểm tra nguyên kiện",
  "items": [{ "importOrderItemId": "UUID dòng đơn nhập", "quantity": "10.125", "note": null }]
}
```

- Code dạng `PR-` + 24 ký tự hex; kho, người nhận và trạng thái DRAFT do server đặt. Client không được tự gửi `code`, `warehouseId`, `receivedBy`, `status`.
- Tạo/sửa/post chỉ cho đơn nhập APPROVED hoặc PARTIALLY_RECEIVED, sản phẩm ACTIVE. Dòng phải thuộc đúng đơn; không trùng dòng; số lượng không vượt phần còn lại. `receivedDate >= orderDate`.
- Nháp không cộng tồn và không giữ trước sức chứa của đơn nhập: nhiều nháp có thể cùng dự kiến nhận một phần còn lại. Khi post phải kiểm tra lại lượng còn được nhận.
- PATCH chỉ DRAFT. Gửi `items` thay toàn bộ dòng nháp, không gửi thì giữ nguyên. `note`/note dòng nhận `null` để xóa; trường bắt buộc không nhận `null`. Đổi `importOrderId` phải gửi dòng thay thế thuộc đơn mới, khóa cả hai đơn theo thứ tự ID.
- POST `/:id/post` không nhận payload nghiệp vụ. Cấm post ngày tương lai hoặc post lại phiếu POSTED/CANCELLED. Trong cùng Serializable transaction: khóa đơn nhập và phiếu, lấy kho ACTIVE, cập nhật inventory theo thứ tự product ID, tăng received_quantity, ghi ledger RECEIPT với reference `PRODUCT_RECEIPT`, đặt phiếu POSTED và đơn PARTIALLY_RECEIVED/RECEIVED.
- `inventoryChanges` trả `{ productId, beforeQuantity, delta, afterQuantity }`; không đổi `reserved_quantity`. Chặn tràn numeric(18,3) trước khi lưu.
- Cancel nhận `{ reason }`, chỉ DRAFT, lưu lý do vào note, không thay đổi tồn. Hủy/đảo phiếu đã POSTED chưa thuộc phạm vi này.
- Khóa đơn nhập dùng chung với ImportOrdersService để tránh cancel/edit đơn trong lúc nhận hàng. Các luồng nhập/xuất kho tiếp theo phải dùng thứ tự khóa inventory theo product ID.

## Yêu cầu mua hàng của khách: 8 API

Đây là **sale request của khách hàng**, khác với import order mua từ nhà cung cấp.

| Method | Route | Roles | Success |
|---|---|---|---|
| GET | `/sale-requests` | SALES, MANAGER, ADMIN | 200 |
| GET | `/sale-requests/:id` | SALES, MANAGER, ADMIN | 200 |
| POST | `/sale-requests` | SALES, MANAGER, ADMIN | 201 |
| PATCH | `/sale-requests/:id` | SALES, MANAGER, ADMIN | 200 |
| POST | `/sale-requests/:id/submit` | SALES | 200 |
| POST | `/sale-requests/:id/approve` | SALES, MANAGER | 200 |
| POST | `/sale-requests/:id/reject` | SALES, MANAGER | 200 |
| POST | `/sale-requests/:id/cancel` | SALES, MANAGER | 200 |

Create:

```json
{
  "requestedByContactId": "UUID liên hệ CRM",
  "requestedDate": "2026-11-03",
  "note": "Nhu cầu tháng này",
  "items": [{ "productId": "UUID sản phẩm", "quantity": "5.000", "note": null }]
}
```

- Code dạng `SR-` + 24 ký tự hex, trạng thái DRAFT do server tạo. Khách hàng được xác định từ liên hệ, không nhận `customerId` riêng trong body.
- Tạo/sửa/submit/approve yêu cầu liên hệ chưa xóa mềm, khách ACTIVE, tất cả sản phẩm tồn tại và ACTIVE. Không trùng sản phẩm.
- PATCH chỉ DRAFT và chưa có chứng từ liên kết. Gửi items thay toàn bộ dòng; omission giữ nguyên; note nhận null để xóa.
- Submit: DRAFT → SUBMITTED. Approve/reject: SUBMITTED hoặc QUOTED → APPROVED/REJECTED. QUOTED sau này do luồng báo giá quản lý, không có API đổi trạng thái tùy ý.
- Cancel được từ DRAFT/SUBMITTED/QUOTED/APPROVED. Reject/cancel chặn khi còn báo giá DRAFT/SENT/ACCEPTED hoặc đơn bán chưa CANCELLED. Resolve chứng từ con trước khi hủy/từ chối yêu cầu cha.
- Approve nhận `{ note? }`; reject/cancel bắt buộc `{ reason }`. Ghi chú phê duyệt/lý do được nối vào note để giữ nội dung cũ. Không làm thay đổi inventory.
- Danh sách hỗ trợ keyword mã yêu cầu, customerId/contactId/status/fromDate/toDate và phân trang. GET giữ được thông tin liên hệ lịch sử sau khi liên hệ bị xóa mềm.
- Chuyển trạng thái khóa dòng sale_requests trong Serializable transaction. Luồng tạo báo giá/đơn bán sau này phải khóa cùng request cha.

## Kiểm tra và dữ liệu

Không cần migration mới. Không seed lại để dùng API; dữ liệu demo hiện có vẫn được giữ.

```powershell
npm.cmd run test:api
npm.cmd run build:api
```

Test mặc định kiểm tra DTO, role matrix đủ 7 role trên cả 19 route, envelope, Swagger và regression hiện có. Test database được opt-in, tạo fixture UUID riêng, chỉ thay đổi/xóa các fixture này, không thay số lượng của sản phẩm demo.

Chạy kiểm thử PostgreSQL thực tế từ thư mục `backend` sau khi test đã biên dịch:

```powershell
$env:RUN_DATABASE_TESTS = '1'
node --env-file-if-exists=.env --test dist-test/src/modules/inventory/stock-workflows.database.test.js
Remove-Item Env:RUN_DATABASE_TESTS
```

Test database kiểm tra nhận một phần/nhận đủ, hai phiếu nhận đồng thời, chống post lặp, rollback khi ledger bị lỗi FK, low-stock gồm sản phẩm đã giữ hết, tràn số lượng, sửa/đổi đơn phiếu nháp, ngày tương lai, vòng đời request và chứng từ con. Xung đột PostgreSQL khi raw SQL khóa dòng (P2010/SQLSTATE 40001 hoặc 40P01) được chuẩn hóa thành 409 như P2034; lỗi SQL khác vẫn được throw tiếp.
