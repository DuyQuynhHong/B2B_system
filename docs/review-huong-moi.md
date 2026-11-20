# Review mô hình mới và API blueprint v3

Ngày review: 20/11/2026. Đọc trực tiếp workbook bằng cấu trúc XML của XLSX và VPP bằng SQLite ở chế độ chỉ đọc. Các ghi chú trong file là nội dung đặc tả để đánh giá, không được coi là lệnh thực thi hoặc yêu cầu đã được chốt của người dùng.

## Nguồn và kết quả kiểm kê

- [Mô hình Visual Paradigm](reference/qlchinhanh%20%282%29.vpp): một Class Diagram tên `system`, 39 class, trong đó có hai class rỗng `SourceWarehouse`, `TargetWarehouse`.
- [Workbook API](reference/api_blueprint_v3_291_endpoints.xlsx): đã đọc cả bốn sheet `API Blueprint v3`, `Module Summary`, `Class Diagram Changes`, `Types & Enums`.
- Sheet API có 291 dòng endpoint, 32 module; không trùng cặp method + path nguyên văn. Chưa kiểm chứng hành vi routing vì đây là blueprint, không phải API đã triển khai.
- Priority: P1 = 44, P2 = 92, P3 = 96, P4 = 59. Có 210 dòng `CONFIRMED / RECOMMENDED`, 81 dòng `PROVISIONAL`; toàn bộ 291 dòng có Dev Status `TODO`.
- Nhãn `CONFIRMED / RECOMMENDED` trong file không có nghĩa contract đã đầy đủ: nhiều request, response và quyền truy cập vẫn dùng mẫu chung.

## Hướng sản phẩm

Đây là SaaS quản lý bán lẻ nhiều doanh nghiệp. Business sở hữu chi nhánh, kho, nhân viên và dữ liệu nghiệp vụ; SubscriptionPlan đặt giới hạn tài nguyên. Các luồng chính là nhập hàng, quản lý tồn, chuyển kho, kiểm kê/điều chỉnh, bán POS, đơn giao hàng, thanh toán, hoàn hàng, thu chi và kết tiền.

Khác biệt lớn với code B2B cũ: mô hình tenant Business, Branch, permission linh hoạt, POS, combo, promotion, chuyển kho và subscription. Các module báo giá, yêu cầu bán, nhóm khách hàng/bảng giá theo hợp đồng cũ không thể giữ nguyên làm nền nghiệp vụ.

## Đối chiếu VPP với ghi chú trong Excel

| Chủ đề | Đã thấy trong VPP | Việc nên làm |
| --- | --- | --- |
| Nhân viên và chi nhánh | Có association `Branch → User`, Branch có field `staff` | Cập nhật ghi chú Excel đang nói thiếu User.branch. Chốt một hay nhiều chi nhánh/người, nullable với OWNER và phạm vi quản lý. Không chỉ nhìn field của User để kết luận thiếu quan hệ. |
| Kho và chi nhánh | Có association `Branch → Warehouse`, Branch có field `warehouse` | Excel cần cập nhật từ “thêm quan hệ” sang chốt cardinality và kho chung có được phép không. API chuyển kho sang chi nhánh phải bảo toàn lịch sử. |
| Người giao hàng | Delivery có `assignedTo` và association `Delivery → User` | Không cần thêm quan hệ trùng như ghi chú Excel; bổ sung quyền, giới hạn cùng Business và lịch sử phân công. |
| Kho nguồn/kho đích | StockTransfer có sourceWarehouse/targetWarehouse nhưng association đi qua hai subclass rỗng SourceWarehouse/TargetWarehouse kế thừa Warehouse | Đề xuất hai FK đến cùng Warehouse, tên role nguồn/đích; không cần tạo hai bảng subclass. Nguồn khác đích và cùng Business. |
| Kho xuất đơn | Order có branch nhưng không có field/association đến Warehouse | Bổ sung warehouseId hoặc cơ chế phân bổ theo dòng; phải chốt trước POS pay. |
| Khuyến mãi trên đơn | Không thấy Order → Promotion hoặc OrderPromotion | Lưu quan hệ và snapshot mức giảm; thay promotion sau này không được sửa lịch sử đơn. |
| Subscription thuộc Business | Business có thuộc tính subscriptions; chưa thấy association riêng Business → Subscription trong tập Association | Biểu diễn ownership/FK rõ ràng và chốt lịch sử gói. Không suy ra dữ liệu đã có ràng buộc từ một tên field. |
| Catalog và role thuộc Business | Chưa thấy ownership đầy đủ từ Business sang Product, ProductCategory, Brand, Combo, Promotion, Role | Bổ sung businessId trực tiếp hoặc cơ chế ownership nhất quán; Permission có thể là danh mục hệ thống, Role tùy chỉnh thuộc tenant. |

Không sửa file VPP hoặc workbook nguồn trong lần review này.

## Các điểm phải chốt trước khi code

### 1. Tenant và phạm vi quyền

Áp dụng cho mọi API nghiệp vụ, đặc biệt STT 9–12, 30–71, 84–291. BusinessId phải xuất phát từ danh tính đã xác thực; branchId/warehouseId từ request chỉ là bộ lọc sau khi kiểm tra quyền. Mọi FK khách hàng, hàng hóa, kho, dòng chứng từ và người xử lý phải thuộc đúng Business. Tra cứu theo ID, import, export, dashboard và báo cáo đều cần cùng ràng buộc này.

Danh mục mã hàng/SKU/barcode, mã đơn và tên role cần unique theo Business theo quy ước đã chốt; Inventory nên unique theo Business + Warehouse + Product. Nếu username/email là duy nhất theo Business thì login cần thêm businessCode hoặc cơ chế xác định tenant.

Cột role hiện không đủ cụ thể. STT 1–8 đang cùng ghi `Public / Authenticated`: register-business/login/forgot/reset có chính sách public riêng; me/change-password/logout cần danh tính hoặc session; refresh cần refresh credential và rotation/revocation. Không dùng một guard chung cho tất cả. OWNER cần được xét rõ trong các module hiện chỉ liệt kê ADMIN/MANAGER/WAREHOUSE. Không cho MANAGER tự nâng role, cấp quyền ngoài quyền mình hoặc thao tác nhân viên chi nhánh khác.

STT 23–29 PLATFORM_ADMIN cần tách quyền quản trị nền tảng khỏi role tùy chỉnh của một Business. Role & Permission STT 30–37 cần ngăn gỡ OWNER cuối cùng và sửa role ngoài tenant.

### 2. API list hiện là danh mục chức năng, chưa phải contract

STT 5 `GET /auth/me` được gợi ý query page/limit và response danh sách; phải là đối tượng người dùng hiện tại, không phân trang. Các API singleton/tổng hợp như Business, usage, limits, POS context, summary, preview và dashboard cần DTO riêng. Các collection lồng nhau như payments/users/inventory phải quy định rõ phân trang hay mảng giới hạn.

Với từng endpoint cần bổ sung DTO và ví dụ request/response, field bắt buộc/nullable, kiểu ID, decimal, enum, filter/sort hợp lệ, HTTP status, error code và quyền theo action. Không nhận trực tiếp tổng tiền/tồn cuối cùng từ client. Tiền và số lượng cần precision/rounding thống nhất; helper decimal string cũ chỉ là lựa chọn kỹ thuật để đánh giá lại.

Static route như `/categories/export`, `/brands/export`, `/combos/export`, `/suppliers/export`, `/purchases/export`, `/orders/export` phải được đăng ký/kiểm tra để không bị route `/:id` bắt nhầm. Không có method/path trùng nguyên văn vẫn có thể có xung đột khi chạy.

### 3. Tồn kho và đồng thời

STT 117–163, 185–218, 221–230 cần bảng chuyển trạng thái và thời điểm ghi sổ. Chốt tồn thực, reservedQuantity, tồn khả dụng, cho âm tồn và lúc giải phóng giữ tồn. Sửa giỏ nháp có giữ hàng không, giữ trong bao lâu, đổi kho hoặc hủy đơn xử lý thế nào? Blueprint có reservedQuantity nhưng chưa chỉ ra đầy đủ vòng đời reservation.

Purchase.complete, transfer.send/receive, adjustment.post, POS.pay, nhận hoàn phải dùng transaction và kiểm soát cạnh tranh. Kiểm tra tồn rồi update tách rời có thể bán vượt tồn. Mỗi chứng từ/hành động chỉ được tạo ledger movement một lần; POST lặp hoặc retry không được cộng/trừ lần hai. Dùng idempotency key hoặc ràng buộc nghiệp vụ tương đương, version/lock và unique ledger reference phù hợp.

StockTransfer IN_TRANSIT không thể cancel như phiếu DRAFT mà bỏ qua hàng đã xuất. Cần quy tắc hoàn kho nguồn, nhận một phần/thiếu hàng và trạng thái xử lý; nếu MVP không hỗ trợ thì reject rõ. Kiểm kê cần chốt snapshot systemQuantity vào thời điểm nào và xử lý giao dịch phát sinh trước lúc post.

### 4. Một nguồn tính tiền cho POS và Order

STT 183–213 nên dùng chung aggregate Order và service tính giá/tồn; POS chỉ cung cấp thao tác thuận tiện cho giỏ bán tại quầy. Phân biệt đơn POS thanh toán xong với đơn giao hàng đi qua PACKING/DELIVERING. Tránh để POS.pay, Order.complete và thêm Payment cùng trừ tồn hoặc ghi doanh thu nhiều lần.

Chốt các quy tắc: giá và thuế snapshot, giảm dòng/toàn đơn, cộng dồn promotion, làm tròn, thay đổi giá trong lúc mở giỏ, xác nhận lại khi trả tiền, cách tính costPrice/lợi nhuận. Order thông thường hiện có create/update nhưng không có API dòng hàng riêng; cần nói rõ DTO có thay toàn bộ items hay dùng chung thao tác dòng với POS.

Combo phải trừ tồn sản phẩm thành phần. Lưu snapshot thành phần lúc bán để sửa combo sau này không làm sai hoàn hàng/lợi nhuận. API availability phải có kho và quy tắc làm tròn số combo khả dụng.

### 5. Thanh toán và hoàn hàng

STT 197, 214–232 cần chống thanh toán/refund lặp, xử lý trả thiếu, nhiều phương thức, tiền thừa, hủy giao dịch và đối soát. Với tiền mặt, amount là phần thanh toán áp dụng cho đơn; receivedAmount và changeAmount phải khớp. Chốt payment amount vượt dư nợ có được phép không.

Payment.cancel không được chỉ đổi status sau khi tiền đã thu; cần giao dịch đảo/hoàn và cập nhật paymentStatus/cashbook tương ứng. Enum OrderPaymentStatus thiếu PARTIALLY_REFUNDED; cần thêm hoặc định nghĩa cách biểu diễn số tiền đã hoàn một phần.

Phiếu hoàn cần ràng buộc đúng OrderItem, số lượng không vượt đã bán trừ đã hoàn và số tiền không vượt được phép hoàn. Chỉ RESALABLE nhập lại tồn bán được; DAMAGED/DEFECTIVE đi đâu phải nói rõ. Tách tác động receive/refund/complete để không nhập hàng hoặc hoàn tiền hai lần. Cần mô hình Refund hoặc payment reversal có ledger/audit, thay vì chỉ refundAmount tổng trên Return.

### 6. Thu chi và kết tiền

STT 252–266: công thức trong file chưa nói rõ tiền mở ca, hoàn tiền mặt, COD thu bởi shipper và khoản Payment tự sinh CashbookEntry có bị tính hai lần không. Nên định nghĩa systemCash từ một nguồn ledger hoặc loại trừ rõ khoản liên kết; chỉ cộng biến động CASH trong đúng kỳ/ca/chi nhánh/quầy.

CashSettlement hiện có ngày, branch, user nhưng chưa mô tả ca/quầy và openingCash. Chốt một lần/ngày hay nhiều ca, timezone, cutoff, backdate, khoản phát sinh sau chốt và cách điều chỉnh. Close cần transaction/idempotency và số liệu snapshot; không cho sửa âm thầm phiếu đã khóa.

### 7. Enum và cấu trúc còn thiếu

Types & Enums chưa định nghĩa đầy đủ ReturnStatus, PaymentStatus, InvoiceStatus, CashSettlementStatus, EmployeeScheduleStatus, SubscriptionPaymentStatus và chính sách chuyển trạng thái tương ứng. EntityStatus ACTIVE/INACTIVE không thay thế được trạng thái chứng từ.

STT 96–97 hỗ trợ nhiều ảnh bằng imageId trong khi Product chỉ có imageUrl: chọn một ảnh hoặc thêm ProductImage, storage key, owner và thứ tự ảnh. API import cần template, validation theo dòng, giới hạn kích thước, hành vi trùng mã và atomic/partial; export/print cần content type và quy tắc tải file, không mặc định luôn bọc JSON.

STT 118 low-stock chưa có ngưỡng trên Inventory/Product hoặc cấu hình tương ứng. Thêm reorderLevel theo kho/sản phẩm hay ngưỡng mặc định. Settings cần chốt currency/timezone, quyền sửa allowNegativeStock và hiệu lực cấu hình mới với chứng từ cũ.

Invoice STT 233–239 hiện chỉ đủ mô tả hóa đơn nội bộ. Nếu phạm vi có tích hợp hóa đơn điện tử thì cần khảo sát provider và vòng đời riêng trước khi chốt contract; review này không suy ra tính hợp lệ pháp lý từ blueprint.

### 8. SaaS không thể hoàn toàn đợi P4

Business usage/limits là P1 nhưng Subscription được xếp P4. Registration phải tạo Business + OWNER + cấu hình + trial/default entitlement một cách atomic. Có thể hoãn mua gói/gia hạn/admin platform, nhưng cách cấp quyền sử dụng và giới hạn gói cần có từ đầu.

Check maxBranches/maxWarehouses/maxProducts/maxEmployees phải an toàn khi hai request tạo đồng thời. Chốt đếm bản ghi ACTIVE hay tất cả, xử lý downgrade vượt hạn mức, hết hạn trial và thao tác vẫn cho phép khi hết gói. Các thao tác change-status/reactivate và bulk import cũng có thể làm vượt quota.

## Thứ tự triển khai đề xuất

1. Chốt tenant, quyền, chi nhánh/kho, schema và contract. Làm Business/Auth/Role/User cùng entitlement tối thiểu; không sao chép guard cũ.
2. Dựng UI/UX cho chọn chi nhánh/kho, catalog, nhà cung cấp, nhập hàng và tồn. Triển khai một luồng nhập hoàn chỉnh có ledger trước.
3. Làm một lát cắt POS: tạo giỏ, chọn kho, thêm sản phẩm, tính tiền, trả tiền mặt, trừ tồn và xem lịch sử. Sau đó mới combo/promotion, giao hàng và hoàn hàng.
4. Thu chi/kết tiền, báo cáo thiết yếu và kiểm chứng số liệu cùng nguồn ledger. Dashboard tối thiểu có thể làm sớm khi UI cần; không nhất thiết hoãn tất cả đến P4.
5. Subscription billing nâng cao, platform admin, lịch làm/ngày nghỉ, import/export phức tạp và các báo cáo còn lại.

Giữ 291 endpoint làm backlog tham chiếu, không xem số lượng endpoint là tiêu chí hoàn thành MVP. Chọn lát cắt nghiệp vụ chạy được và có test chống lẫn tenant, ghi sổ lặp, bán vượt tồn và hoàn vượt số lượng.

## Quyết định giữ/xóa code trong lần reset

| Thành phần | Quyết định | Lý do |
| --- | --- | --- |
| `.agents/` | Giữ nguyên | Bộ skill thiết kế UI/UX của người dùng. |
| Frontend cũ | Xóa code/config/test được quản lý trong Git và output build cũ | Xây lại UI theo sản phẩm mới. Dependency/env cục bộ bỏ qua bởi Git được giữ. |
| Module BE B2B, identity/auth.guard | Xóa | Phụ thuộc mô hình cũ, chưa có Business/Branch scope. |
| Prisma schema/migration/seed/service/generated cũ | Xóa khỏi bản làm việc | Không đưa cấu trúc B2B vào schema SaaS mới. Sau xác nhận riêng của người dùng, đã xóa hẳn database `b2b_system` tại `localhost:5432` và kiểm chứng không còn trong `pg_database`. |
| NestJS bootstrap, health liveness | Giữ và rút gọn | Có thể build/start độc lập, không yêu cầu database hoặc JWT. |
| Response/lỗi, phân trang, validation, query ngày và test độc lập | Giữ | Có thể dùng lại; ghi rõ biến thể message envelope và timezone cần chốt. |
| Workspace/scripts/dependencies | Bỏ frontend và lệnh DB/demo khỏi package scripts; cập nhật lockfile | Tránh gọi ứng dụng/module đã xóa. |
| Tài liệu/checklist/tool/preview B2B ngoài FE/BE | Xóa theo xác nhận bổ sung của người dùng | Giữ code-style, review mới, hai file nguồn và công cụ inspect_vpp.py. |

Code cũ có thể khôi phục từ commit `93caf4f`. Không chỉnh `.agents`, không reset lịch sử Git và không sửa hai file trong Downloads.
