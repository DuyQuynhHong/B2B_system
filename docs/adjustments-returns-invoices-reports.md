# 25 API: kiểm kê, trả hàng, hóa đơn và báo cáo

Tất cả đường dẫn có prefix `/api/v1`. Request dùng Bearer access token và session hiện có. Controller kiểm tra role/DTO; service xử lý nghiệp vụ và transaction; mapper trong file response chuyển Decimal thành chuỗi và định nghĩa Swagger. Response dùng interceptor/filter chung.

## Endpoint mới

| Nhóm | Method và đường dẫn | Số API |
| --- | --- | ---: |
| Kiểm kê | GET list/detail, POST create, PATCH draft, POST submit-approval/post/cancel dưới `/stock-adjustments` | 7 |
| Trả hàng | GET list/detail, POST create/submit-approval/receive/complete/cancel dưới `/sale-returns` | 7 |
| Hóa đơn | GET list/detail, PATCH draft, POST issue/void dưới `/invoices`; POST `/deliveries/:deliveryId/invoices` | 6 |
| Dashboard | GET `/dashboard/overview` | 1 |
| Báo cáo | GET `/reports/sales`, `/reports/purchases`, `/reports/inventory`, `/reports/receivables` | 4 |
| Tổng | Chưa thêm endpoint Payments | **25** |

Role và request/response theo `b2b_api_checklist_v1_aligned.xlsx`; xem Swagger tại `/api/docs`. API có sẵn `GET /customers/:id/receivables` cũng dùng bộ tính công nợ chung thay cho placeholder 503. Các route pricing hiện có vẫn dùng PATCH status; không thêm bốn URL activate/deactivate khác contract hiện tại.

## Kiểm kê và điều chỉnh tồn kho

File chính: `backend/src/modules/inventory/stock-adjustments/stock-adjustments.service.ts`.

1. WAREHOUSE tạo phiếu với reason và items[{productId,actualQuantity}]. Server chụp tồn kho đang hoạt động, tính difference = actualQuantity - systemQuantity. DRAFT chưa thay đổi tồn vật lý.
2. Chỉ sửa DRAFT. Gửi lại items thay thế toàn bộ dòng và chụp tồn mới; sửa riêng reason giữ snapshot cũ.
3. WAREHOUSE gửi phê duyệt: DRAFT → PENDING_APPROVAL, đồng thời tạo approval request. MANAGER dùng API approval có sẵn: APPROVED hoặc REJECTED.
4. WAREHOUSE/MANAGER post APPROVED: khóa tồn, kiểm tra snapshot vẫn khớp và tồn thực đếm không thấp hơn lượng reserved. Cập nhật tồn và ghi ADJUSTMENT_IN/OUT cùng transaction; chênh lệch 0 không tạo ledger. Thành công → POSTED.
5. Nếu tồn đã đổi, trả 409 STOCK_ADJUSTMENT_STALE. Hủy phiếu và đếm lại; không tự áp số đếm cũ lên tồn mới.
6. Chỉ hủy trước POSTED; hủy cả approval PENDING. Hủy riêng approval qua API approval đưa kiểm kê về DRAFT để sửa/gửi lại.

## Trả hàng bán

File chính: `backend/src/modules/fulfillment/sale-returns/sale-returns.service.ts`.

1. SALES/MANAGER tạo REQUESTED từ đơn bán. Contact phải thuộc khách của đơn; từng item phải thuộc chính đơn đó.
2. Giới hạn trả = tổng quantity ở delivery DELIVERED trừ các phiếu trả còn hiệu lực. Không dùng delivered_quantity vì trường đó tăng ngay khi SHIPPED, kể cả đợt giao sau đó FAILED.
3. REQUESTED giữ hạn mức trả để hai yêu cầu không cùng đòi một số lượng; REJECTED/CANCELLED không giữ hạn mức. Không tạo approval trùng khi đã có approval PENDING.
4. SALES gửi phê duyệt; MANAGER duyệt qua approval API: REQUESTED → APPROVED/REJECTED.
5. WAREHOUSE nhận toàn bộ số lượng APPROVED → RECEIVED. Chỉ RESALABLE tăng tồn bán được và tạo CUSTOMER_RETURN. DAMAGED/DEFECTIVE/OTHER giữ trong chứng từ, không tăng tồn bán được. V1 chưa nhận một phần hoặc đổi condition lúc nhận.
6. SALES/MANAGER hoàn tất RECEIVED → COMPLETED. Chỉ hủy trước khi nhận; receive lặp không cộng tồn thêm.
7. Không xóa lịch sử giao hoặc tự sửa hóa đơn/công nợ. Hoàn tiền/credit note là nghiệp vụ tài chính riêng, chưa nằm trong 25 API này.

## Hóa đơn theo đợt giao

File chính: `backend/src/modules/billing/invoices/invoices.service.ts`; phân bổ tiền ở `invoice-calculation.ts`.

1. ACCOUNTANT/MANAGER tạo DRAFT từ delivery DELIVERED. Server lấy customer/order/quantity từ nguồn, giá/chiết khấu/thuế từ snapshot đơn bán; client chỉ gửi invoiceDate và dueDate.
2. Tối đa một hóa đơn chưa VOID cho mỗi delivery. Nhiều đợt giao có nhiều hóa đơn; phân bổ net, discount, tax bằng Decimal. Phần cuối nhận phần dư làm tròn để tổng khớp đơn, kể cả sau VOID và tạo lại hóa đơn cũ.
3. Chỉ sửa ngày khi DRAFT. Ngày hóa đơn không trước ngày giao thành công; dueDate không trước invoiceDate. Có thể chuẩn bị DRAFT tương lai nhưng chưa issue trước ngày đó.
4. Issue kiểm tra lại nguồn, ngày, quantity và tổng tiền rồi DRAFT → ISSUED; cập nhật payment_status đơn bằng helper có sẵn.
5. Void cần reason, paidAmount = 0 và không có allocation thanh toán còn hiệu lực. Giữ hóa đơn cũ/voidReason để đối chiếu; delivery có thể tạo hóa đơn mới. Không thay đổi tồn kho.

## Báo cáo và công nợ

File chính: `backend/src/modules/reporting/reports.service.ts`; công nợ dùng chung `backend/src/modules/billing/invoices/receivables.ts`.

- Sales: giá trị đơn đã xác nhận theo order_date, loại DRAFT/CANCELLED. Đây là giá trị đặt bán, không phải tiền đã thu. Có productId thì chỉ cộng dòng sản phẩm đó; nhóm ngày/tháng.
- Purchases: chỉ APPROVED/PARTIALLY_RECEIVED/RECEIVED theo order_date. orderedAmount là giá trị đặt mua; receivedQuantity là lượng nhận đã post lũy kế của các đơn được chọn, không phải lượng nhận riêng trong kỳ.
- Inventory: snapshot kho mặc định, kể cả sản phẩm chưa có dòng tồn. lowStock = availableQuantity <= 0 vì schema chưa có ngưỡng từng sản phẩm. Lọc categoryId trước khi tổng hợp.
- Receivables: chỉ hóa đơn đã issue, loại DRAFT/VOID và giá trị đơn chưa xuất hóa đơn. Tiền đã thu lấy allocation của payment COMPLETED; đối soát paid_amount ở snapshot hiện tại. Dữ liệu lệch trả 409 RECEIVABLE_PAYMENT_MISMATCH.
- asOfDate chốt invoice_date và ngày payment theo ngày nghiệp vụ Việt Nam, vẫn dùng trạng thái invoice/payment hiện tại. Schema chưa lưu lịch sử issue/void/reversal nên đây không phải báo cáo tái dựng lịch sử kế toán bất biến.
- Customer receivables trả issuedAmount, paidAmount, outstandingAmount, overdueAmount và invoices cùng cách tính. Khách không tồn tại trả 404; chưa có hóa đơn trả chuỗi tiền 0.
- Dashboard: khoảng ngày chỉ lọc phần đơn bán; công nợ, tồn thấp và chứng từ chờ là snapshot hiện tại. Chỉ sản phẩm ACTIVE được đếm trong cảnh báo tồn thấp.

## Transaction và lỗi

Ghi dùng PrismaWriteService với Serializable. Khóa cùng thứ tự với luồng cũ: sales order → delivery/return → invoice/approval → tồn theo product ID; kiểm kê → approval hoặc tồn. Approve/cancel approval cũng khóa nguồn chứng từ trước approval để phối hợp với cancel/post/receive.

- 400: đầu vào sai, client ghi field server tính, ngày không hợp lệ hoặc tham chiếu không thuộc chứng từ.
- 401: token/session thiếu hoặc không hợp lệ.
- 403: role không có quyền.
- 404: không có chứng từ.
- 409: sai trạng thái, vượt số lượng, tồn thay đổi, xung đột đồng thời hoặc tài chính lệch.
- Lỗi bất ngờ được log và trả 500 an toàn qua filter chung.

## Kiểm tra

Từ gốc repo:

```powershell
npm.cmd run format
npm.cmd run format:check
npm.cmd run build:api
npm.cmd run test:api
```

Test HTTP kiểm tra đủ 25 route, bảy role, 401/403, DTO, envelope và Swagger. Test tiền kiểm tra chia đợt nhỏ, chiết khấu gần toàn bộ, phần dư và void/reissue. Test PostgreSQL dùng fixture UUID riêng, chỉ dọn fixture đó trong finally:

```powershell
$env:RUN_DATABASE_TESTS = '1'
node --env-file=backend/.env --test --test-reporter=spec backend/dist-test/src/modules/billing/billing-workflows.database.test.js
Remove-Item Env:RUN_DATABASE_TESTS
```

Test database gọi service thật: confirm → reserve → ship → deliver → invoice → approval → return, cùng kiểm kê và nhận hàng mua. Kiểm tra đồng thời, gọi lặp, bảo vệ reserved, không trả hàng giao FAILED, đối soát báo cáo và rollback khi lỗi FK giữa chừng post.
