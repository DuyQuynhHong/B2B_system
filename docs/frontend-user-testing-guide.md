# Hướng dẫn sử dụng và kiểm thử toàn bộ chức năng FE B2B

Đối chiếu source FE và các luồng backend ngày **17/11/2026**. Đây là hướng dẫn để bạn tự thao tác và ghi kết quả, không phải báo cáo rằng tất cả các ca bên dưới đã được chạy.

Phạm vi gồm **33 màn nghiệp vụ và 164 mã ca kiểm thử**, bao gồm đăng nhập/tài khoản, giao diện dùng chung, quyền truy cập và các nhánh lỗi. Những trường hợp cần API hoặc dữ liệu chưa có được đánh dấu riêng, không tính là lỗi FE.

## 1. Cách dùng tài liệu

Chạy theo thứ tự: **chuẩn bị → dữ liệu nền → giá → mua/nhập kho → bán/giao hàng → hóa đơn → trả hàng → kiểm kê/phê duyệt → các nhánh lỗi → báo cáo/quản trị**. Các ca hủy, từ chối và giao thất bại dùng chứng từ riêng, không dùng chứng từ đang đi luồng thành công.

Mỗi mã ca kiểm thử có ba phần: tài khoản sử dụng, thao tác, kết quả mong đợi. Ghi kết quả vào bảng ở cuối tài liệu:

- **PASS:** kết quả khớp mô tả, kể cả trường hợp hệ thống từ chối đúng nghiệp vụ.
- **FAIL:** kết quả sai; ví dụ tồn bị cộng hai lần hoặc form mất dữ liệu sau lỗi.
- **BLOCKED:** thiếu dữ liệu, tài khoản, email hoặc chức năng backend để hoàn thành ca.
- **Chưa chạy:** chưa thao tác; không đánh dấu PASS chỉ vì màn hình mở được.

Các ca lưu/duyệt/ghi sổ sẽ thay đổi database. Dùng khách, sản phẩm và chứng từ thử có prefix riêng như `QA1711A`; không dùng chứng từ đang phục vụ nghiệp vụ thật. Mỗi lần chạy lại đổi prefix. Không seed lại để khôi phục dữ liệu.

## 2. Chạy ứng dụng và chọn tài khoản

Nếu ứng dụng đang chạy thì mở trực tiếp <http://127.0.0.1:3001/login>. Không khởi động thêm tiến trình trùng cổng.

Terminal PowerShell 1, từ gốc repository:

```powershell
cd C:\Users\duyng\Desktop\B2B_system
$env:HOST = '127.0.0.1'
$env:PORT = '3002'
$env:FRONTEND_URL = 'http://127.0.0.1:3001'
npm.cmd run build:api
npm.cmd run start:api:demo
```

Terminal 2:

```powershell
cd C:\Users\duyng\Desktop\B2B_system
npm.cmd run dev:web
```

FE cần `API_BASE_URL=http://127.0.0.1:3002/api/v1` trong `frontend/.env`; khởi động lại FE sau khi đổi URL. API docs: <http://127.0.0.1:3002/api/docs>. Kiểm tra database: <http://127.0.0.1:3002/api/v1/health/ready>, mong đợi `status: ready`.

| Tài khoản demo        | Vai trò         | Dùng để kiểm tra                                                             |
| --------------------- | --------------- | ---------------------------------------------------------------------------- |
| `demo.admin`          | ADMIN           | Tạo người dùng, dữ liệu nền, xem báo cáo; không thay thế mọi quyền nghiệp vụ |
| `demo.manager`        | MANAGER         | Phê duyệt, quản lý, bảng giá, hóa đơn, báo cáo                               |
| `demo.sales01`        | SALES           | Yêu cầu khách, báo giá, đơn bán, giữ hàng, trả hàng                          |
| `demo.purchasing01`   | PURCHASING      | Tạo/sửa/gửi duyệt đơn nhập                                                   |
| `demo.warehouse01`    | WAREHOUSE       | Phiếu nhập, kiểm kê, chuẩn bị/xuất kho, nhận hàng trả                        |
| `demo.delivery01`     | DELIVERY        | Xác nhận giao hoặc giao thất bại cho đợt được phân công                      |
| `demo.accountant01`   | ACCOUNTANT      | Tạo/phát hành/hủy hóa đơn, công nợ                                           |
| `demo.sales.locked`   | SALES, LOCKED   | Kiểm tra đăng nhập bị khóa                                                   |
| `demo.sales.inactive` | SALES, INACTIVE | Kiểm tra đăng nhập tài khoản ngừng hoạt động                                 |

Mật khẩu demo lấy từ biến `DEMO_SEED_PASSWORD` trong file cấu hình demo trên máy. Không ghi mật khẩu hoặc link reset vào biên bản test. Tài khoản bổ sung trong bộ demo: `demo.sales02`, `demo.sales03`, `demo.purchasing02`, `demo.warehouse02`.

**Đổi vai trò:** đăng xuất rồi đăng nhập tài khoản khác. Nếu dùng hai cửa sổ thường của cùng trình duyệt, cookie dùng chung nên chúng không phải hai phiên độc lập. Dùng hai trình duyệt hoặc hai profile riêng khi test đồng thời.

## 3. Thao tác chung cần biết

1. Menu trái thay đổi theo vai trò. **Người liên hệ** và **Địa chỉ giao hàng** đi từ chi tiết **Khách hàng**; không phải hai mục menu trái độc lập.
2. Bấm mã/tên ở cột đầu của bảng để chọn bản ghi. Desktop mở danh sách cạnh chi tiết; màn nhỏ dùng nút **Danh sách** để quay lại.
3. Màn có ô tìm kiếm: nhập từ khóa rồi bấm **Tìm**. Không mặc định rằng mọi màn đều có tìm kiếm.
4. Bấm **Bộ lọc**, chọn giá trị, bấm **Áp dụng**. **Đặt lại** đưa về mặc định của màn; báo cáo ngày có thể vẫn giữ khoảng đầu tháng–hôm nay.
5. Màn có phân trang: chọn 10/20/50/100 dòng, dùng trang trước/sau. Liên hệ/địa chỉ theo khách không có phân trang riêng như danh sách chứng từ.
6. Nút mũi tên xoay là **Tải lại**. Sau khi đổi tài khoản ở cửa sổ khác hoặc xử lý chứng từ liên quan, tải lại màn để đối chiếu dữ liệu mới.
7. Bấm **Tạo…** hoặc **Sửa nháp / thông tin** để mở form. Dấu `*` là bắt buộc. **Thêm dòng** thêm hàng; biểu tượng thùng rác xóa dòng chưa lưu.
8. Dropdown có ô tìm trong danh sách. Với trường tham chiếu, có thể bấm **Nhập UUID trực tiếp**. UUID là ID bản ghi thật, không phải mã `SO-…`/`PR-…`. Có thể lấy ID từ URL chi tiết hoặc nhờ tài khoản có quyền tra cứu. Không tự bịa UUID.
9. Chọn khách/chứng từ nguồn trước các trường phụ thuộc như địa chỉ, liên hệ, dòng đơn. Đổi nguồn thì chọn lại các dòng thuộc nguồn mới.
10. Số lượng nhập dạng `10.000`, tiền `80000.0000`; không gõ `80.000 ₫` vào ô tiền. Số lượng tối đa 3 chữ số thập phân, tiền tối đa 4. Giá và tổng tiền hiển thị theo định dạng Việt Nam.
11. Xóa nội dung trường tùy chọn rồi lưu để kiểm tra xóa giá trị. Sửa riêng ghi chú không được tự thay toàn bộ dòng hàng. Khi sửa các dòng của chứng từ nháp, kiểm tra lại toàn bộ danh sách trước khi xác nhận.
12. Nút nghiệp vụ xuất hiện theo **vai trò và trạng thái**. Nút xuất hiện vẫn chưa bảo đảm được thực hiện: backend còn kiểm tra lượng tồn, chứng từ con, tiền thu và các điều kiện khác.

Phân biệt **Hủy** trong form (đóng form, không lưu) với **Hủy chứng từ** trên chi tiết (thay trạng thái, cần lý do). **Đổi trạng thái** dùng cho dữ liệu nền/bảng giá/chính sách/người dùng; không dùng nó để bỏ qua workflow duyệt/xuất/nhập.

Tài liệu dùng mã trạng thái để đối chiếu nghiệp vụ, còn UI hiển thị tiếng Việt. Một số nhãn cần chọn/đọc:

| Mã trong tài liệu                        | Nhãn trên giao diện                          |
| ---------------------------------------- | -------------------------------------------- |
| FULL_ONLY                                | Chỉ xác nhận khi đủ hàng                     |
| PARTIAL                                  | Giữ phần có sẵn, theo dõi phần thiếu         |
| PERCENTAGE / FIXED_AMOUNT                | Phần trăm / Số tiền cố định                  |
| RESALABLE / DAMAGED / DEFECTIVE / OTHER  | Bán lại được / Hư hỏng / Lỗi sản phẩm / Khác |
| ACTIVE / INACTIVE                        | Đang hoạt động / Ngừng hoạt động             |
| DRAFT / SUBMITTED / SENT                 | Nháp / Đã gửi / Đã gửi                       |
| QUOTED / ACCEPTED                        | Đã báo giá / Đã chấp nhận                    |
| APPROVED / REJECTED / CANCELLED          | Đã duyệt / Từ chối / Đã hủy                  |
| CONFIRMED / PROCESSING                   | Đã xác nhận / Đang xử lý                     |
| PENDING / PREPARING / SHIPPED            | Đang chờ / Đang chuẩn bị / Đã xuất giao      |
| PARTIALLY_DELIVERED / DELIVERED / FAILED | Giao một phần / Giao thành công / Thất bại   |
| PARTIALLY_RECEIVED / RECEIVED / POSTED   | Nhận một phần / Đã nhận / Đã ghi sổ          |
| PENDING_APPROVAL / REQUESTED             | Chờ phê duyệt / Yêu cầu trả hàng             |
| ISSUED / VOID / COMPLETED                | Đã phát hành / Đã hủy hóa đơn / Hoàn tất     |
| STOCK_ADJUSTMENT / SALE_RETURN           | Kiểm kê / Trả hàng                           |
| day / month; true / false                | Ngày / Tháng; Có / Không                     |

| Mã    | Thao tác kiểm tra chung                                                                 | Kết quả mong đợi                                                                                |
| ----- | --------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| UI-01 | Tìm mã/tên có tồn tại, sau đó tìm chuỗi không tồn tại                                   | Đúng kết quả; trường hợp rỗng có thông báo, không lỗi trang                                     |
| UI-02 | Kết hợp trạng thái + khách/sản phẩm + khoảng ngày nếu màn có các bộ lọc đó              | Dữ liệu khớp tất cả điều kiện; đổi lọc quay về trang đầu                                        |
| UI-03 | Chuyển trang, đổi số dòng, tải lại trình duyệt                                          | Không lặp/mất trang bất thường; tùy chọn số dòng được lưu                                       |
| UI-04 | Chọn bản ghi, quay lại danh sách, mở link chi tiết trực tiếp                            | Đúng bản ghi; không lẫn dữ liệu bản ghi đã chọn trước                                           |
| UI-05 | Mở form, nhập thử, bấm Hủy hoặc Escape                                                  | Không lưu; focus quay lại giao diện sử dụng được                                                |
| UI-06 | Bỏ trống bắt buộc, email sai, UUID sai, số lượng 0/âm, ngày kết thúc trước ngày bắt đầu | Có lỗi dễ hiểu; không tạo dữ liệu không hợp lệ                                                  |
| UI-07 | Thêm hai dòng trùng sản phẩm/dòng nguồn                                                 | Bị chặn; bảng giá cho phép cùng sản phẩm khi bậc số lượng khác nhau                             |
| UI-08 | Tạo dữ liệu trùng mã hoặc gây lỗi nghiệp vụ                                             | Có lỗi trong form/dialog và thông báo; giá trị đã nhập còn nguyên để sửa                        |
| UI-09 | Thu gọn menu rồi tải lại; mở app ở 375px, 768px, desktop                                | Menu hoạt động; lưu tùy chọn desktop; bảng rộng cuộn trong vùng bảng, không làm tràn toàn trang |
| UI-10 | Dùng Tab, Shift+Tab, Enter, Escape trong form/modal                                     | Thấy focus; không mắc kẹt; modal giữ focus; dropdown đóng được                                  |
| UI-11 | Bấm Xác nhận liên tiếp khi request đang chạy                                            | Không tạo hai chứng từ hoặc ghi sổ hai lần                                                      |

## 4. Chuẩn bị bộ dữ liệu chạy xuyên suốt

Đặt `D` là **ngày bạn đang test theo giờ Việt Nam**. Ngày hóa đơn không trước ngày giao thành công. Đặt hiệu lực bảng giá/báo giá bao gồm D.

| Dữ liệu        | Giá trị gợi ý                                                                               | Vai trò tạo             |
| -------------- | ------------------------------------------------------------------------------------------- | ----------------------- |
| Nhóm khách     | `QA1711A - Nhóm khách`                                                                      | SALES hoặc MANAGER      |
| Chức vụ        | `QA1711A - Nhân viên mua hàng`                                                              | SALES hoặc MANAGER      |
| Khách C        | Mã `QA1711A-C`, tên `Khách kiểm thử QA1711A`, thuộc nhóm trên                               | SALES hoặc MANAGER      |
| Liên hệ của C  | Tên kiểm thử, gắn chức vụ, email `qa1711a.contact@example.test`; có thể bỏ trống điện thoại | SALES hoặc MANAGER      |
| Địa chỉ của C  | `Địa chỉ thử QA1711A`, chọn làm mặc định                                                    | SALES hoặc MANAGER      |
| Danh mục       | `QA1711A - Hàng thử`                                                                        | MANAGER hoặc ADMIN      |
| Sản phẩm A     | Mã `QA1711A-A`, đơn vị `cái`, giá cơ sở `100000`, thuộc danh mục trên                       | MANAGER hoặc ADMIN      |
| Sản phẩm B     | Mã `QA1711A-B`, đơn vị `cái`, giá cơ sở `50000`                                             | MANAGER hoặc ADMIN      |
| Sản phẩm C0    | Mã `QA1711A-C0`, giá cơ sở `100000`, để tồn 0 cho nhánh thiếu hàng                          | MANAGER hoặc ADMIN      |
| Nhà cung cấp S | Mã `QA1711A-S`, tên `NCC kiểm thử QA1711A`, email `qa1711a.supplier@example.test`           | PURCHASING hoặc MANAGER |

Nếu nhập số điện thoại cho khách/liên hệ/người dùng, dùng số VN hợp lệ dành cho việc kiểm thử; không tái sử dụng số đã gắn cho người dùng khác. Những trường không bắt buộc có thể để trống. Không gửi email reset đến địa chỉ ví dụ nếu đang dùng dịch vụ email thật; xem mục 5.

Ghi lại mã và ID của khách, sản phẩm, người giao, đơn nhập, đơn bán, đợt giao, hóa đơn để nối luồng. **Đừng xóa hoặc ngừng hoạt động dữ liệu nền này trước khi chạy xong luồng chính.**

## 5. Đăng nhập, tài khoản, mật khẩu

Mật khẩu mới cần **12–128 ký tự**, có chữ hoa, chữ thường và chữ số. Đặt mật khẩu riêng cho người dùng QA và giữ lại để thử đăng nhập; không đưa mật khẩu vào checklist kết quả.

| Mã      | Tài khoản/thao tác                                                                                                                                               | Kết quả mong đợi                                                                              |
| ------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| AUTH-01 | Đăng nhập lần lượt 7 tài khoản ACTIVE ở mục 2                                                                                                                    | Vào đúng workspace, tên/vai trò đúng; menu khác nhau theo quyền                               |
| AUTH-02 | Sai mật khẩu; bỏ trống username/password; password quá ngắn                                                                                                      | Báo lỗi rõ; không vào workspace                                                               |
| AUTH-03 | Đăng nhập `demo.sales.locked` và `demo.sales.inactive`                                                                                                           | Bị từ chối đúng trạng thái                                                                    |
| AUTH-04 | Bấm tên/avatar góc phải → Tài khoản                                                                                                                              | Thấy username, họ tên, email, vai trò, trạng thái của chính mình                              |
| AUTH-05 | Đăng xuất rồi mở lại URL workspace/chi tiết đã lưu                                                                                                               | Yêu cầu đăng nhập; không tiếp tục thao tác bằng phiên vừa đăng xuất                           |
| AUTH-06 | Giữ phiên làm việc đến khi access token hết hạn, tiếp tục tải dữ liệu                                                                                            | Nếu refresh token còn hợp lệ thì phiên được làm mới; nếu hết phiên thật thì yêu cầu đăng nhập |
| AUTH-07 | Trên **người dùng QA riêng**, đổi mật khẩu với mật khẩu hiện tại sai; mật khẩu mới dưới 12 ký tự hoặc thiếu hoa/thường/số; nhập lại mật khẩu cũ làm mật khẩu mới | Bị chặn đúng lý do                                                                            |
| AUTH-08 | Đổi sang mật khẩu mới hợp lệ trên người dùng QA                                                                                                                  | Bị đăng xuất; mật khẩu mới đăng nhập được, mật khẩu cũ không được; các phiên cũ bị thu hồi    |
| AUTH-09 | Quên mật khẩu: email sai định dạng, rồi email không tồn tại                                                                                                      | Email sai bị validate; email không tồn tại không làm lộ danh sách tài khoản                   |
| AUTH-10 | Quên mật khẩu cho email của người dùng QA, mở link reset, đặt mật khẩu mới hợp lệ                                                                                | Reset thành công; phiên cũ bị thu hồi; mật khẩu mới đăng nhập được                            |
| AUTH-11 | Dùng lại link đã reset; link sai hoặc hết hạn                                                                                                                    | Bị từ chối, không đổi mật khẩu lần nữa                                                        |

**Điều kiện test reset:** backend phải gửi được email hoặc có link development. Khi development chưa cấu hình email, backend ghi link reset vào log của BE; người vận hành lấy link đó để mở trên FE. Production thiếu cấu hình mail trả lỗi rõ ràng. Link reset có hạn 15 phút. Nếu không lấy được email/link, đánh dấu AUTH-10/11 là BLOCKED, không tự đánh dấu PASS. Không đổi mật khẩu các tài khoản demo dùng chung chỉ để thử luồng; hãy tạo người dùng QA riêng ở mục 15.

## 6. Khách hàng, liên hệ, địa chỉ và hàng hóa

**Cách mở:** menu **Đối tác** → Khách hàng/Nhóm khách hàng/Chức vụ liên hệ. Trong chi tiết khách có nút **Người liên hệ**, **Địa chỉ giao hàng**, **Đơn bán của khách** và khối **Công nợ khách hàng**. Hàng hóa ở nhóm **Hàng hóa & giá**.

| Mã     | Vai trò và thao tác                                                                      | Kết quả mong đợi                                                                              |
| ------ | ---------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| CRM-01 | SALES: tạo nhóm khách và chức vụ ở mục 4; chọn dòng rồi Sửa nháp / thông tin             | Tạo/sửa được; tên mới xuất hiện ở dropdown liên quan                                          |
| CRM-02 | SALES: tạo khách C, nhập các thông tin tùy chọn; sửa tên/email; thử xóa email/điện thoại | Lưu đúng; giá trị tùy chọn xóa được; không tự đổi mã                                          |
| CRM-03 | Tạo khách có mã trùng, email sai hoặc số điện thoại VN sai                               | Bị chặn; không thêm khách trùng mã                                                            |
| CRM-04 | MANAGER: đổi khách thử phụ ACTIVE → INACTIVE → ACTIVE                                    | Trạng thái lưu đúng; khách INACTIVE không được dùng để tạo nghiệp vụ yêu cầu khách ACTIVE     |
| CRM-05 | SALES: từ chi tiết C mở Người liên hệ; tạo, sửa và chọn chức vụ                          | Liên hệ thuộc đúng C; đổi sang khách khác không thấy lẫn liên hệ của C                        |
| CRM-06 | Tạo hai liên hệ thử, lần lượt chọn Liên hệ chính = Có                                    | Chỉ còn một liên hệ chính của khách sau mỗi lần đổi                                           |
| CRM-07 | Xóa một liên hệ thử chưa dùng rồi tải lại                                                | Không còn trong danh sách/lookup hiện hành; không xóa lịch sử chứng từ đã có                  |
| CRM-08 | SALES: tạo hai địa chỉ thử; sửa địa chỉ/tỉnh/quận/phường; lần lượt chọn mặc định         | Đúng nội dung; chỉ một địa chỉ mặc định của khách                                             |
| CRM-09 | Xóa địa chỉ thử phụ; giữ lại địa chỉ dùng cho luồng chính                                | Địa chỉ đã xóa không chọn được cho chứng từ mới                                               |
| CRM-10 | Dùng UUID liên hệ/địa chỉ của khách khác khi lập chứng từ cho C                          | Backend từ chối liên kết sai khách                                                            |
| CRM-11 | Mở Đơn bán của khách và Công nợ khách hàng                                               | Chỉ đúng khách C; trước khi có hóa đơn phát hành thì công nợ thử bằng 0                       |
| CRM-12 | ACCOUNTANT mở Khách hàng; SALES mở Người dùng                                            | Kế toán xem được khách/công nợ nhưng không tạo/sửa khách; SALES không có quyền vào Người dùng |
| CAT-01 | MANAGER: tạo/sửa danh mục và các sản phẩm A, B, C0 theo mục 4                            | Tạo được; đúng danh mục, đơn vị, giá cơ sở; sản phẩm mới chưa nhập có tồn 0                   |
| CAT-02 | Tạo trùng mã sản phẩm; giá âm; để thiếu danh mục/đơn vị                                  | Có lỗi, không lưu dữ liệu sai                                                                 |
| CAT-03 | Sửa giá cơ sở/mô tả sản phẩm thử phụ                                                     | Danh sách/chi tiết cập nhật; chứng từ đã chụp giá không tự đổi                                |
| CAT-04 | MANAGER đổi sản phẩm và danh mục thử phụ ACTIVE/INACTIVE                                 | Trạng thái đúng; sản phẩm INACTIVE bị chặn ở nghiệp vụ yêu cầu ACTIVE                         |
| CAT-05 | Mở chi tiết A và Tồn kho mặc định bằng vai trò có quyền tồn                              | Khối tồn khớp màn Tồn kho; không có tồn thì hiển thị 0                                        |
| CAT-06 | DELIVERY/ACCOUNTANT xem danh sách sản phẩm, thử tìm nút tạo/sửa                          | Xem được; không có quyền tạo/sửa; không được cấp thêm quyền tồn chỉ vì xem được sản phẩm      |

Nhóm khách, chức vụ, danh mục không có nút xóa trong FE. Chỉ liên hệ/địa chỉ có thao tác xóa được mô tả ở đây.

## 7. Bảng giá, chiết khấu và kiểm tra giá

**Luồng chính:** tạo bảng giá áp dụng **nhóm khách QA**, hiệu lực chứa D, sản phẩm A có hai bậc: từ `1` giá `90000`, từ `10` giá `80000`. MANAGER đổi bảng sang ACTIVE. Tạo chính sách `PERCENTAGE = 10`, cùng nhóm QA và sản phẩm A, hiệu lực chứa D, rồi MANAGER đổi sang ACTIVE. Trước luồng bán chính, chỉ để chính sách này ACTIVE cho A.

| Mã       | Vai trò và thao tác                                                                                            | Kết quả mong đợi                                                                                                              |
| -------- | -------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| PRICE-01 | SALES: tạo bảng giá có ít nhất một dòng, chọn khách cụ thể **hoặc** nhóm khách                                 | Tạo được; chọn đồng thời khách và nhóm bị chặn                                                                                |
| PRICE-02 | Cùng A, thêm bậc 1 và 10; thử thêm bậc 10 lần nữa                                                              | Hai bậc khác nhau hợp lệ; trùng sản phẩm+bậc bị chặn                                                                          |
| PRICE-03 | Sửa tên/ngày/đối tượng bảng giá                                                                                | Dòng giá không mất; sửa header không tự thay các dòng                                                                         |
| PRICE-04 | Bấm **Thay các dòng giá**, sửa giá/bậc, thêm/xóa dòng rồi lưu                                                  | Danh sách dòng được thay đúng toàn bộ; không nhập nhầm đây là thao tác chỉ bổ sung dòng                                       |
| PRICE-05 | MANAGER: đổi DRAFT → ACTIVE → INACTIVE; thử EXPIRED và quay về trạng thái hợp lệ                               | Trạng thái đúng; INACTIVE chỉ được chọn từ ACTIVE; không gửi lại trạng thái hiện tại                                          |
| PRICE-06 | SALES thử đổi trạng thái bảng giá/chính sách                                                                   | Không có nút; tạo/sửa dữ liệu giá không đồng nghĩa có quyền kích hoạt                                                         |
| PRICE-07 | Tạo/sửa chính sách phần trăm; thử >100, số âm, maxQuantity < minQuantity, ngày kết thúc trước ngày bắt đầu     | Dữ liệu hợp lệ được lưu; trường hợp sai bị chặn                                                                               |
| PRICE-08 | Tạo chính sách FIXED_AMOUNT cho B riêng, ví dụ giảm 5000, hiệu lực chứa D; kích hoạt và kiểm tra, sau đó ngừng | Nếu B không có bảng/policy khác thì từ giá cơ sở 50000 còn 45000 mỗi đơn vị; không làm giá cuối âm, không cộng dồn mọi policy |
| PRICE-09 | Mở **Kiểm tra giá áp dụng** → **Nhập dữ liệu kiểm tra** → chọn C → Thêm dòng A, lượng 5 → Xác nhận             | Giá áp dụng 90000, giảm policy 9000, giá cuối 81000 mỗi đơn vị                                                                |
| PRICE-10 | Kiểm tra lại A lượng 10                                                                                        | Giá áp dụng 80000, giảm policy 8000, giá cuối 72000 mỗi đơn vị                                                                |
| PRICE-11 | Tạo bảng cho riêng C có hiệu lực, kích hoạt rồi kiểm tra giá                                                   | Bảng riêng khách ưu tiên hơn bảng nhóm, bảng nhóm hơn bảng chung; xong ngừng bảng thử để quay lại bộ dữ liệu chuẩn            |
| PRICE-12 | Ngừng chính sách hoặc đặt ngoài hiệu lực, kiểm tra lại; tương tự với bảng giá                                  | Policy ngoài phạm vi không áp dụng; nếu không có bảng phù hợp thì dùng giá cơ sở                                              |
| PRICE-13 | Dùng khách/sản phẩm INACTIVE, UUID không tồn tại hoặc dòng trùng trong form kiểm tra                           | Có lỗi rõ; không tạo đơn hay thay tồn kho                                                                                     |

Nếu nhập các giá trị dạng `00.10` vào tiền của bảng giá/giá trị policy, FE chặn số 0 thừa đầu theo DTO pricing. Lookup không tự bảo đảm rằng bản ghi chọn được còn ACTIVE; backend vẫn kiểm tra khi xác nhận.

## 8. Mua hàng và nhập kho

### 8.1. Luồng thành công

1. **PURCHASING** → Nhà cung cấp → tạo S theo mục 4.
2. Vào **Đơn nhập hàng** → **Tạo đơn nhập**. Chọn S, ngày đặt D, dự kiến nhận D hoặc sau D, ghi chú prefix QA. Thêm A lượng `20`, đơn giá nhập `60000`; B lượng `10`, đơn giá nhập `30000`. Xác nhận → DRAFT.
3. **Sửa nháp / thông tin**, thử sửa ghi chú rồi lưu; kiểm tra đủ hai dòng. Bấm **Gửi duyệt** → SUBMITTED.
4. Đăng nhập **MANAGER**, mở đơn đó → **Phê duyệt** → APPROVED. ADMIN không thay được bước này.
5. Đăng nhập **WAREHOUSE**, mở đơn → **Lập phiếu nhập kho**. Ngày nhận D, chọn dòng A lượng `12`, B lượng `5`. Xác nhận → phiếu DRAFT; tồn vẫn chưa tăng.
6. Mở phiếu → **Ghi sổ nhập kho** → POSTED. Tồn A = 12, B = 5; đơn nhập PARTIALLY_RECEIVED.
7. Lập phiếu thứ hai cho phần còn lại A = `8`, B = `5`, ghi sổ. Đơn nhập RECEIVED; tồn A = 20, B = 10 nếu chưa có giao dịch khác.
8. Vào **Tồn kho** và **Biến động tồn kho** kiểm tra hai lần nhận, đúng sản phẩm/chứng từ; không có giữ hàng phát sinh chỉ vì nhập kho. Chạy STOCK-01/02 ở mục 17 tại thời điểm này, trước khi xác nhận đơn bán và chạy các nhánh phụ làm đổi tồn.

| Mã     | Ca bổ sung                                                                                | Kết quả mong đợi                                                                                                 |
| ------ | ----------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| BUY-01 | Tạo/sửa nhà cung cấp, xóa trường tùy chọn; MANAGER đổi trạng thái; thử trùng mã/email sai | Lưu hoặc từ chối đúng; nhà cung cấp INACTIVE không dùng được cho đơn nhập mới                                    |
| BUY-02 | PURCHASING sửa đơn DRAFT, thêm/xóa dòng; thử sửa sau SUBMITTED                            | Chỉ nháp sửa được; phần header không tự thay dòng                                                                |
| BUY-03 | ADMIN/MANAGER tạo nháp nhưng tìm nút Gửi duyệt; PURCHASING tìm nút Phê duyệt              | Gửi duyệt chỉ PURCHASING; phê duyệt chỉ MANAGER                                                                  |
| BUY-04 | Lập phiếu từ đơn chưa APPROVED hoặc đã nhận đủ                                            | Backend từ chối; không tăng tồn                                                                                  |
| BUY-05 | Nhận vượt phần còn lại, chọn dòng thuộc đơn khác hoặc trùng dòng                          | Bị chặn; form còn dữ liệu để sửa                                                                                 |
| BUY-06 | Ngày nhận trước ngày đặt; ghi sổ phiếu có ngày nhận trong tương lai                       | Bị chặn; không ghi sổ                                                                                            |
| BUY-07 | Sửa phiếu DRAFT; đổi đơn nguồn thì chọn lại dòng nguồn                                    | Lưu đúng nguồn/dòng; sau POSTED không sửa/ghi sổ lại được                                                        |
| BUY-08 | Hủy một phiếu DRAFT riêng bằng WAREHOUSE hoặc MANAGER, nhập lý do                         | CANCELLED; tồn không đổi; lý do được lưu                                                                         |
| BUY-09 | Hủy đơn thử ở DRAFT/SUBMITTED/APPROVED bằng PURCHASING/MANAGER                            | Hủy được khi đủ điều kiện; nếu còn phiếu nhập nháp thì hủy phiếu con trước                                       |
| BUY-10 | Thử hủy đơn đã nhận hàng hoặc phiếu POSTED                                                | Bị chặn/không có thao tác; FE chưa có đảo phiếu nhập đã ghi sổ                                                   |
| BUY-11 | Hai phiên tạo phiếu nháp nhận cùng phần còn lại, lần lượt ghi sổ                          | Nháp có thể cùng tồn tại; sau phiếu đầu, phiếu sau phải kiểm tra lượng còn lại và từ chối vượt, không nhập trùng |

## 9. Yêu cầu khách, báo giá và đơn bán

### 9.1. Luồng thành công từ yêu cầu khách

1. **SALES** → **Yêu cầu mua của khách** → **Tạo yêu cầu khách**. Chọn C trước, rồi liên hệ của C, ngày D; thêm A lượng `10`; lưu DRAFT.
2. Thử sửa ghi chú nháp, sau đó **Gửi yêu cầu** → SUBMITTED. Đây là gửi trạng thái nghiệp vụ, không phải gửi email.
3. Bấm **Lập báo giá**. Xác nhận khách/yêu cầu nguồn, hiệu lực bao gồm D. Thêm A lượng `10`, chiết khấu thêm `0`, thuế `10` → DRAFT.
4. Với bảng giá/policy ở mục 7: đơn giá cuối từ pricing = `72000`; tiền hàng `720000`, thuế `72000`, tổng `792000`. Chiết khấu policy đã nằm trong đơn giá; đừng trừ nó lần thứ hai ở trường chiết khấu thêm.
5. Bấm **Ghi nhận đã gửi** → SENT; yêu cầu liên kết chuyển QUOTED. Bấm **Khách chấp nhận** → ACCEPTED.
6. Bấm **Tạo đơn từ báo giá**, chọn địa chỉ giao của C, ngày đặt D, hạn thanh toán D hoặc sau D. Các dòng được sao chép từ báo giá; không nhập lại dòng. Lưu đơn DRAFT, tổng vẫn `792000`.
7. Bấm **Xác nhận đơn**, chọn `FULL_ONLY`. Khi A có tồn 20 ở mục 8: đơn CONFIRMED, tồn vật lý A = 20, đang giữ = 10, khả dụng = 10.
8. Mở **Giữ hàng**, lọc theo đơn và trạng thái ACTIVE để đối chiếu lượng giữ; tiếp tục giao ở mục 10.

**Chấp thuận yêu cầu khách** là thao tác SALES/MANAGER thực hiện riêng khi yêu cầu SUBMITTED/QUOTED; không bắt buộc phải thực hiện trước khi lập báo giá. Đừng nhầm với phê duyệt đơn nhập hoặc màn Phê duyệt.

| Mã      | Vai trò/thao tác bổ sung                                                                            | Kết quả mong đợi                                                                             |
| ------- | --------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| SALE-01 | SALES tạo **đơn trực tiếp** không chọn báo giá, nhập ít nhất một dòng; bỏ trống đơn giá             | Backend lấy giá hệ thống và tính tổng; không có báo giá thì không được để trống toàn bộ dòng |
| SALE-02 | Tạo đơn trực tiếp có đơn giá tự nhập, chiết khấu thêm và thuế                                       | Tổng tiền tính theo đơn giá nhập, giảm thêm rồi thuế; không tự giả định FE cấm sửa giá       |
| SALE-03 | Sửa ghi chú/hạn thanh toán đơn DRAFT; sau đó sửa dòng trên đơn thử riêng                            | Header không làm mất dòng; thay dòng đúng danh sách; sau xác nhận không sửa nháp nữa         |
| SALE-04 | Yêu cầu: Chấp thuận, Từ chối có lý do, Hủy có lý do trên ba yêu cầu riêng                           | Đúng trạng thái APPROVED/REJECTED/CANCELLED; không ảnh hưởng tồn                             |
| SALE-05 | Hủy/từ chối yêu cầu đã có báo giá/đơn còn hiệu lực                                                  | Bị chặn; xử lý chứng từ con trước                                                            |
| SALE-06 | Báo giá: sửa DRAFT; ghi nhận đã gửi; bấm **Khách từ chối** có lý do; hủy DRAFT/SENT ở các bản riêng | Đúng trạng thái; sau SENT không sửa nháp                                                     |
| SALE-07 | Gửi báo giá đã hết hạn; chấp nhận ngoài khoảng hiệu lực                                             | Bị chặn; không tạo trạng thái chấp nhận sai ngày                                             |
| SALE-08 | Sau khi gửi báo giá, đổi giá cơ sở/bảng giá trên dữ liệu thử rồi xem báo giá cũ                     | Giá snapshot đã gửi không tự đổi; sửa giá thử xong phải khôi phục trước luồng chính          |
| SALE-09 | Tạo đơn từ báo giá chưa ACCEPTED hoặc của khách khác                                                | Backend từ chối                                                                              |
| SALE-10 | Khách C nhưng liên hệ/địa chỉ hoặc yêu cầu nguồn thuộc khách khác                                   | Bị chặn đúng tham chiếu                                                                      |
| SALE-11 | Dùng C0 tồn 0, xác nhận đơn thử lượng 10 với FULL_ONLY                                              | Xác nhận thất bại và rollback: đơn còn DRAFT, không giữ hàng một phần                        |
| SALE-12 | Sau khi nhập C0 lượng 3, xác nhận đơn thử lượng 10 với PARTIAL                                      | Đơn CONFIRMED; giữ 3, thiếu 7; không có trạng thái WAITING_STOCK                             |
| SALE-13 | Nhập thêm C0 rồi bấm **Bổ sung giữ hàng** bằng SALES/WAREHOUSE/MANAGER; bấm lại khi đủ              | Chỉ bổ sung phần thiếu; không giữ vượt hoặc giữ trùng                                        |
| SALE-14 | Mở Giữ hàng → chọn lượt ACTIVE → **Giải phóng giữ hàng**, nhập lý do                                | Giải phóng toàn bộ lượt; tồn vật lý không đổi, đang giữ giảm và khả dụng tăng                |
| SALE-15 | Giải phóng khi còn đợt giao cần lượng giữ đó                                                        | Bị chặn nếu làm thiếu giữ cho kế hoạch giao; hủy/xử lý đợt giao trước                        |
| SALE-16 | Hủy đơn riêng chưa xuất bằng SALES/MANAGER                                                          | Phải nhập lý do; xử lý đợt giao con trước; hủy thành công giải phóng phần giữ còn lại        |
| SALE-17 | ADMIN thử tạo/xác nhận/hoàn tất đơn hoặc giải phóng giữ hàng                                        | Không được vượt quyền; quyền xem không phải quyền workflow                                   |

## 10. Giao nhiều đợt, xuất kho và bàn giao

### 10.1. Luồng thành công của đơn A = 10

1. **MANAGER** mở chi tiết đơn → **Tạo đợt giao**; nguồn đơn đã điền sẵn. Giữ địa chỉ mặc định của đơn, chọn `demo.delivery01`, thêm đúng dòng A, lượng `4`. Lưu → PENDING.
2. Có thể sửa người giao/ngày/dòng khi PENDING. MANAGER xem **Người dùng** để lấy UUID của nhân viên DELIVERY nếu cần. SALES/WAREHOUSE không có quyền tra users thì dùng UUID do MANAGER cung cấp.
3. **WAREHOUSE** mở đợt → **Chuẩn bị hàng** → PREPARING. Bước này chưa giảm tồn vật lý.
4. **WAREHOUSE** → **Xuất kho giao hàng** → SHIPPED. A: tồn từ 20 xuống 16, đang giữ từ 10 xuống 6, khả dụng vẫn 10. Cột **Đã xuất** của đơn tăng 4; chưa phải đã giao thành công.
5. **DELIVERY** đăng nhập đúng người được phân công → Giao hàng → mở đợt → **Giao thành công**. Nhập Người nhận; để trống Thời điểm giao cho server lấy giờ hiện tại. Đợt DELIVERED; đơn PARTIALLY_DELIVERED.
6. Lập và xử lý đợt thứ hai A = `6` tương tự. Sau xuất: tồn A = 10, đang giữ = 0, khả dụng = 10. Sau bàn giao thành công đủ cả hai đợt: đơn DELIVERED.
7. Trên chi tiết đơn kiểm tra các tab **Mặt hàng**, **Đợt giao**, **Hóa đơn**, **Thông tin** theo quyền. Bấm mã đợt giao để mở đúng đợt.

| Mã     | Ca bổ sung                                                                          | Kết quả mong đợi                                                                                        |
| ------ | ----------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| DEL-01 | SALES/WAREHOUSE lập đợt từ màn Giao hàng, tự chọn nguồn; đổi nguồn và chọn lại dòng | Đúng đơn/dòng; số đợt và mã do backend cấp, không tự nhập                                               |
| DEL-02 | Lập các đợt có tổng lượng lớn hơn lượng chưa xuất của đơn hoặc chọn dòng đơn khác   | Bị chặn; không giao vượt đơn                                                                            |
| DEL-03 | Chọn người giao không phải DELIVERY ACTIVE                                          | Backend từ chối                                                                                         |
| DEL-04 | Lập kế hoạch khi thiếu giữ hàng, rồi thử xuất                                       | Có thể lập kế hoạch; xuất phải đủ tồn và reservation, thiếu thì bị chặn và không trừ tồn                |
| DEL-05 | Thử sửa đợt sau PREPARING hoặc xuất khi chưa Chuẩn bị hàng                          | Bị chặn/không có nút sai trạng thái                                                                     |
| DEL-06 | Hủy đợt thử ở PENDING/PREPARING, có lý do                                           | CANCELLED; chưa có xuất nên không giảm tồn; kiểm tra lại phần giữ và các đợt còn lại                    |
| DEL-07 | Nhân viên DELIVERY khác thử xử lý đợt không được phân công                          | Danh sách mặc định là việc của mình; không được xác nhận giao/thất bại cho người khác, kể cả biết URL   |
| DEL-08 | WAREHOUSE xác nhận giao thành công cho đợt SHIPPED thử riêng                        | Được phép theo API; MANAGER không tự thay quyền WAREHOUSE/DELIVERY ở bước bàn giao                      |
| DEL-09 | Nhập thời điểm giao tương lai, sai ISO hoặc trước ngày đơn                          | Bị chặn; ví dụ ISO đúng cấu trúc: `2026-11-17T09:00:00+07:00`, phải thay bằng thời điểm phù hợp thực tế |
| DEL-10 | Đợt SHIPPED riêng → **Giao thất bại**, nhập lý do                                   | FAILED; hàng đã xuất không tự quay lại tồn; không có retry/cancel để tự tạo lại hàng                    |
| DEL-11 | Thử xuất/giao lại đợt đã thực hiện; thử hủy sau SHIPPED                             | Không trừ tồn hay ghi bàn giao lần hai; không hủy đợt đã xuất bằng thao tác hủy trước xuất              |

Đợt FAILED cần đối soát riêng. Luồng trả hàng hiện chỉ nhận lượng của đợt DELIVERED; đừng dùng nó như nút tự hoàn kho cho mọi đợt giao thất bại.

## 11. Hóa đơn, số dư và công nợ

### 11.1. Luồng thành công

1. **MANAGER** mở đợt giao thành công thứ nhất ở mục 10 → **Lập hóa đơn từ đợt giao**. Chọn ngày hóa đơn không trước ngày giao, hạn thanh toán không trước ngày hóa đơn. Lưu DRAFT.
2. Hoặc **ACCOUNTANT** → **Hóa đơn** → **Tạo hóa đơn**, nhập UUID đợt DELIVERED do MANAGER cung cấp. Kế toán chưa có quyền tra màn Giao hàng nên nhập UUID thủ công là giới hạn quyền API hiện tại.
3. Mở hóa đơn nháp, kiểm tra khách/đơn/dòng/giá từ nguồn; chỉ sửa ngày ở nháp. Với bộ dữ liệu chuẩn, đợt 4 đơn vị có tổng `316800`.
4. Bấm **Phát hành** → ISSUED. Xem công nợ khách C và **Hóa đơn & số dư** trên đơn: đã lập hóa đơn `316800`, chưa lập `475200`, công nợ hóa đơn `316800`, đã thu `0`.
5. Tạo/phát hành hóa đơn cho đợt thứ hai 6 đơn vị: tổng `475200`. Tổng hai hóa đơn = `792000`; chưa lập = `0`; công nợ = `792000` khi chưa có thanh toán.
6. Bấm tab **Hóa đơn** trên đơn bán và mã hóa đơn để mở đúng hóa đơn. ACCOUNTANT thấy thông tin hóa đơn/số dư theo quyền, không cần có tab đợt giao.

| Mã     | Ca bổ sung                                                                                                         | Kết quả mong đợi                                                                                                                                                             |
| ------ | ------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| FIN-01 | Tạo hóa đơn từ đợt PENDING/PREPARING/SHIPPED/FAILED                                                                | Bị từ chối; chỉ nguồn DELIVERED hợp lệ                                                                                                                                       |
| FIN-02 | Lập hai hóa đơn chưa VOID cho cùng một đợt                                                                         | Lần thứ hai bị chặn; không nhân đôi công nợ                                                                                                                                  |
| FIN-03 | Ngày hóa đơn trước ngày giao hoặc hạn thanh toán trước ngày hóa đơn                                                | Bị chặn                                                                                                                                                                      |
| FIN-04 | Tạo nháp có ngày tương lai rồi thử Phát hành                                                                       | Có thể chuẩn bị nháp; phát hành trước ngày đó bị chặn                                                                                                                        |
| FIN-05 | Sửa ngày ở DRAFT; thử sửa sau ISSUED                                                                               | Nháp sửa được; sau phát hành không sửa nháp                                                                                                                                  |
| FIN-06 | Tạo hóa đơn nháp thử nhưng chưa phát hành                                                                          | Không cộng vào công nợ hóa đơn/tiền đã lập hóa đơn phát hành                                                                                                                 |
| FIN-07 | ACCOUNTANT/MANAGER bấm **Hủy hóa đơn** cho hóa đơn chưa có tiền thu, nhập lý do                                    | VOID; giữ lịch sử/lý do; không đổi tồn; loại khỏi công nợ                                                                                                                    |
| FIN-08 | Sau VOID, lập lại hóa đơn cùng đợt và phát hành                                                                    | Được phép; tổng phân bổ vẫn khớp nguồn, không cộng cả hóa đơn VOID                                                                                                           |
| FIN-09 | Dùng hóa đơn demo đã có tiền thu/phân bổ để thử hủy                                                                | Bị chặn; không hoàn tiền hoặc xóa allocation ngầm                                                                                                                            |
| FIN-10 | Dùng dữ liệu giao/hóa đơn thử trong quá khứ, có hạn thanh toán trước D và ngày hóa đơn hợp lệ; xem báo cáo quá hạn | Số dư chưa thu được tính quá hạn theo ngày; không nhất thiết phải chờ trạng thái lưu tự đổi. Chỉ có đợt giao hôm nay thì BLOCKED cho ca này, không ép hạn trước ngày hóa đơn |
| FIN-11 | SALES/ADMIN mở hóa đơn và tìm thao tác tạo/phát hành/hủy                                                           | Xem được theo quyền, không có quyền ghi các thao tác này                                                                                                                     |
| FIN-12 | SALES/MANAGER bấm **Hoàn tất đơn** DELIVERED nhưng còn thiếu hóa đơn hoặc còn tiền chưa thu                        | Backend từ chối, ví dụ `SALES_ORDER_NOT_PAID`; đơn không được COMPLETED sai điều kiện                                                                                        |
| FIN-13 | Hoàn tất đơn đã DELIVERED, xuất/giao đủ, không đợt treo/giữ hàng và đã xuất hóa đơn/thu đủ                         | COMPLETED nếu có fixture đáp ứng; thao tác lặp bị chặn                                                                                                                       |

**Giới hạn quan trọng:** FE/API chưa có ghi nhận hoặc đảo thanh toán. Với đơn mới có tổng tiền dương ở luồng chính, bạn chỉ đi được tới DELIVERED + ISSUED, rồi kiểm tra bị chặn khi chưa thu đủ. FIN-13 cần dữ liệu đã thanh toán sẵn; không có thì đánh dấu BLOCKED. Không tự sửa database hoặc coi việc nút Hoàn tất bị từ chối đúng là lỗi FE. Công nợ hóa đơn không bao gồm phần đơn chưa lập hóa đơn.

## 12. Trả hàng bán

**Luồng chính:** SALES mở đơn A đã giao thành công → **Tạo yêu cầu trả hàng**; nguồn đơn/khách có sẵn. Thêm đúng dòng A, lượng `2`, condition `RESALABLE`, lý do thử rõ ràng. Tạo xong REQUESTED. Bấm **Gửi phê duyệt** bằng SALES; yêu cầu trả vẫn REQUESTED, xuất hiện approval PENDING. MANAGER vào **Phê duyệt** xử lý approval → phiếu trả APPROVED. WAREHOUSE vào phiếu → **Nhận hàng trả** → RECEIVED. SALES/MANAGER → **Hoàn tất trả hàng** → COMPLETED.

Nếu chỉ có giao dịch luồng chính: A từ tồn 10 tăng lên 12 khi **Nhận hàng trả**; tạo/gửi duyệt/duyệt chưa tăng tồn. Hóa đơn và công nợ `792000` không tự giảm.

| Mã     | Ca bổ sung                                                                                  | Kết quả mong đợi                                                                                       |
| ------ | ------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| RET-01 | Thử trả vượt lượng giao thành công còn được trả; dùng dòng đơn khác hoặc contact khách khác | Backend từ chối; lượng ở SHIPPED/FAILED không được coi là đã giao thành công                           |
| RET-02 | Tạo hai yêu cầu trả cùng phần hàng còn lại                                                  | REQUESTED đã giữ hạn mức trả; tổng các yêu cầu còn hiệu lực không được vượt lượng được trả             |
| RET-03 | Tạo phiếu riêng trả A lượng 1, condition DAMAGED; duyệt/nhận/hoàn tất                       | Có lịch sử trả nhưng không tăng tồn bán được; tồn A vẫn 12 sau luồng này                               |
| RET-04 | Tương tự RET-03 với DEFECTIVE và OTHER trên các phiếu riêng                                 | Không tăng tồn bán được; không có phân loại lại lúc nhận                                               |
| RET-05 | MANAGER từ chối approval của phiếu riêng, có lý do                                          | Phiếu trả REJECTED; không cộng tồn; giải phóng hạn mức trả của phiếu đó                                |
| RET-06 | Hủy phiếu riêng ở REQUESTED/APPROVED/REJECTED bằng SALES/MANAGER                            | CANCELLED; không nhận hàng; approval đang chờ được hủy theo nguồn                                      |
| RET-07 | Nhận trước khi APPROVED, nhận lại sau RECEIVED hoặc hủy sau đã nhận                         | Bị chặn; không cộng tồn hai lần                                                                        |
| RET-08 | MANAGER tạo yêu cầu trả nhưng tìm nút Gửi phê duyệt                                         | Theo contract, gửi phê duyệt của trả hàng chỉ SALES; chuyển sang SALES để gửi                          |
| RET-09 | SALES rút approval PENDING của mình, sau đó gửi lại khi cần                                 | Phiếu trả vẫn REQUESTED; request cũ CANCELLED; gửi lại tạo request mới, không tạo hai PENDING cùng lúc |

FE hiện không có nút sửa phiếu trả sau khi tạo và không nhận trả một phần trong một phiếu. Nếu nhập sai trước nhận, hủy theo trạng thái hợp lệ rồi tạo phiếu đúng. Nhánh DAMAGED/DEFECTIVE/OTHER dùng phiếu riêng vì không nhập hai dòng trùng một dòng đơn trong cùng form.

## 13. Kiểm kê, điều chỉnh tồn và phê duyệt

### 13.1. Luồng kiểm kê thành công

1. Sau luồng trả RESALABLE chính, A đang có tồn 12 và không có giữ hàng. **WAREHOUSE** → **Kiểm kê & điều chỉnh** → **Tạo phiếu kiểm kê**.
2. Nhập lý do có prefix QA, thêm A với **Số lượng thực đếm = 11**. Lưu DRAFT. Backend chụp tồn hệ thống 12, chênh lệch -1; chưa thay đổi tồn.
3. Thử **Sửa nháp / thông tin**: sửa lý do riêng giữ snapshot cũ; khi thay dòng thì kiểm tra lại snapshot/dòng sau lưu. Bấm **Gửi phê duyệt** → PENDING_APPROVAL.
4. **MANAGER** → **Phê duyệt**, lọc loại STOCK_ADJUSTMENT và PENDING, chọn request có referenceId đúng phiếu → **Phê duyệt**. Phiếu kiểm kê APPROVED.
5. **WAREHOUSE hoặc MANAGER** mở phiếu → **Ghi sổ điều chỉnh**. Thành công POSTED; A còn 11, ledger có ADJUSTMENT_OUT lượng 1. Nếu chênh lệch bằng 0 thì không có biến động lượng để ghi.

| Mã     | Ca bổ sung                                                                                      | Kết quả mong đợi                                                                                    |
| ------ | ----------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| ADJ-01 | Phiếu thử có thực đếm cao hơn hệ thống; gửi/duyệt/ghi sổ                                        | Tồn tăng đúng chênh lệch, có ADJUSTMENT_IN                                                          |
| ADJ-02 | Thực đếm bằng 0, bằng tồn hiện tại; số âm hoặc quá 3 chữ số thập phân                           | 0 và bằng tồn là giá trị đầu vào hợp lệ khi đáp ứng ràng buộc giữ hàng; âm/quá độ chính xác bị chặn |
| ADJ-03 | MANAGER từ chối request kiểm kê riêng, nhập lý do                                               | Phiếu REJECTED, tồn không đổi; không có Ghi sổ điều chỉnh                                           |
| ADJ-04 | WAREHOUSE rút approval PENDING của mình                                                         | Approval CANCELLED; phiếu kiểm kê về DRAFT để sửa và gửi lại                                        |
| ADJ-05 | Hủy phiếu thử ở DRAFT/PENDING_APPROVAL/APPROVED/REJECTED                                        | CANCELLED; approval PENDING liên quan được hủy; tồn không đổi                                       |
| ADJ-06 | Sau snapshot và duyệt, thực hiện một giao dịch khác làm đổi tồn A, rồi ghi sổ phiếu snapshot cũ | 409 `STOCK_ADJUSTMENT_STALE`; tồn mới không bị ghi đè bằng số đếm cũ; hủy phiếu và kiểm kê lại      |
| ADJ-07 | Sản phẩm thử có tồn 3 và đang giữ 3, lập phiếu thực đếm 2 rồi duyệt/ghi sổ                      | Không được làm tồn thấp hơn lượng đang giữ; từ chối và giữ nguyên tồn/reservation                   |
| ADJ-08 | Ghi sổ trước APPROVED, ghi sổ lại POSTED hoặc sửa phiếu sau gửi duyệt                           | Bị chặn/không có nút sai trạng thái; không điều chỉnh tồn hai lần                                   |

### 13.2. Các ca chung cho màn Phê duyệt

| Mã     | Vai trò/thao tác                                                                    | Kết quả mong đợi                                                                              |
| ------ | ----------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| APP-01 | MANAGER mở request PENDING từ kiểm kê/trả hàng, duyệt hoặc từ chối                  | Request và đúng chứng từ nguồn đổi trạng thái đồng bộ                                         |
| APP-02 | SALES/WAREHOUSE mở Phê duyệt                                                        | Chỉ thấy request do chính mình gửi; không tự thấy toàn bộ chỉ vì cùng module                  |
| APP-03 | ADMIN xem tất cả request, tìm nút Phê duyệt/Từ chối/Rút yêu cầu                     | ADMIN có quyền xem toàn bộ nhưng không có các thao tác workflow này                           |
| APP-04 | Người gửi rút request của mình; MANAGER rút request đang chờ                        | Được phép; request CANCELLED; ảnh hưởng nguồn đúng loại chứng từ                              |
| APP-05 | Người khác biết ID request và truy cập URL, thử xử lý request không thuộc mình      | Không được vượt quyền xem/rút; backend vẫn kiểm tra quyền                                     |
| APP-06 | Duyệt/từ chối/rút một request đã xử lý hoặc hủy nguồn rồi xử lý request cũ          | Không xử lý lặp; không đưa chứng từ nguồn quay sai trạng thái                                 |
| APP-07 | Lọc loại, trạng thái, thời điểm ISO có múi giờ; thử timestamp không có giây/múi giờ | Lọc đúng; timestamp sai bị chặn; ví dụ cấu trúc `2026-11-17T00:00:00+07:00`                   |
| APP-08 | Lọc DISCOUNT_POLICY hoặc SALES_ORDER                                                | Xem/xử lý dữ liệu sẵn có nếu đủ điều kiện; FE chưa có luồng tạo approval mới cho hai loại này |

Không có nút **Tạo phê duyệt** độc lập. Request mới được tạo từ **Gửi phê duyệt** của phiếu kiểm kê/trả hàng. Phê duyệt đơn nhập nằm ngay trên **Đơn nhập hàng**, không đi qua màn này.

## 14. Tồn kho, biến động, dashboard và báo cáo

Các nhánh lỗi/phiếu thử riêng có thể làm thay đổi số liệu. Bảng sau chỉ đúng khi chạy **duy nhất luồng chính**, chưa chạy các nhánh phụ:

| Mốc của sản phẩm A         | Tồn vật lý | Đang giữ | Khả dụng |
| -------------------------- | ---------: | -------: | -------: |
| Mới tạo                    |          0 |        0 |        0 |
| Hai phiếu nhập đã ghi sổ   |         20 |        0 |       20 |
| Xác nhận đơn lượng 10      |         20 |       10 |       10 |
| Xuất đợt 4                 |         16 |        6 |       10 |
| Xuất đợt 6                 |         10 |        0 |       10 |
| Nhận trả RESALABLE lượng 2 |         12 |        0 |       12 |
| Ghi sổ kiểm kê thực đếm 11 |         11 |        0 |       11 |

Giao thành công chỉ xác nhận bàn giao; tồn đã giảm ở bước xuất. Nhận hàng trả mới làm tăng tồn loại bán lại được. Chiết khấu/tổng tiền/thuế phải đối chiếu theo snapshot chứng từ, không tự suy ra từ giá cơ sở hiện tại.

| Mã     | Màn/vai trò/thao tác                                                                      | Kết quả mong đợi                                                                                                                              |
| ------ | ----------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| RPT-01 | Tồn kho, vai trò SALES/WAREHOUSE/PURCHASING/MANAGER/ADMIN: tìm A, lọc danh mục, chọn dòng | Tồn/giữ/khả dụng khớp bảng và giao dịch thực tế; chi tiết cùng sản phẩm                                                                       |
| RPT-02 | Tồn kho hoặc Báo cáo tồn kho: lọc Cảnh báo tồn/Hết khả dụng = true, sau đó false          | true chỉ khả dụng ≤0; false là bỏ điều kiện này, không có nghĩa chỉ hàng khả dụng >0                                                          |
| RPT-03 | Biến động tồn kho bằng WAREHOUSE/MANAGER/ADMIN: lọc A, loại biến động và ngày             | Có RECEIPT, RESERVATION, RELEASE, DELIVERY, CUSTOMER_RETURN, ADJUSTMENT tương ứng; nguồn đúng; ngày màn này là ngày UTC                       |
| RPT-04 | MANAGER/ADMIN: Tổng quan, đổi khoảng ngày                                                 | Giá trị/số đơn bán thay theo ngày; công nợ, tồn thấp, chứng từ chờ là hiện trạng, không bị hiểu là lịch sử theo cùng khoảng                   |
| RPT-05 | Báo cáo bán hàng: khoảng chứa D, lọc khách C/A, nhóm day rồi month                        | Loại đơn DRAFT/CANCELLED; cộng giá trị đặt bán đã xác nhận; không phải tiền thu; lọc A chỉ cộng dòng A                                        |
| RPT-06 | Báo cáo mua hàng: lọc S/A và kỳ chứa ngày đặt                                             | Chỉ đơn APPROVED/PARTIALLY_RECEIVED/RECEIVED; giá trị đặt và lượng nhận lũy kế của đơn được chọn, không phải riêng lượng nhận xảy ra trong kỳ |
| RPT-07 | Báo cáo tồn kho bằng WAREHOUSE/MANAGER/ADMIN, lọc danh mục thử                            | Tổng và từng sản phẩm cùng phạm vi; hàng chưa có dòng tồn vẫn được xem là 0                                                                   |
| RPT-08 | Báo cáo công nợ bằng ACCOUNTANT/MANAGER/ADMIN: lọc C, asOfDate, overdueOnly               | Loại DRAFT/VOID và phần chưa lập hóa đơn; số dư khớp hóa đơn phát hành và thanh toán có sẵn                                                   |
| RPT-09 | Khách C → Công nợ; đơn → Hóa đơn & số dư; đối chiếu báo cáo công nợ                       | Cùng phạm vi phải khớp; trả hàng không tự giảm số dư; nếu `RECEIVABLE_PAYMENT_MISMATCH` thì ghi nhận cần đối soát                             |
| RPT-10 | Khoảng ngày không có dữ liệu; ngày đầu lớn hơn ngày cuối; thử ngày lịch không hợp lệ      | Khoảng rỗng là kết quả hợp lệ; dữ liệu ngày sai phải báo lỗi, không treo trang                                                                |

Báo cáo `asOfDate` dùng ngày hóa đơn/thanh toán nhưng trạng thái hiện tại của chứng từ; không coi đây là sổ lịch sử bất biến. Các loại biến động hiện trong bộ lọc không đồng nghĩa FE có nút tạo riêng cho từng loại, ví dụ SUPPLIER_RETURN.

## 15. Người dùng, vai trò cố định và kho mặc định

| Mã     | Vai trò/thao tác                                                                                                                     | Kết quả mong đợi                                                                                              |
| ------ | ------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------- |
| ADM-01 | ADMIN → Người dùng → Tạo người dùng; username `qa.1711a.sales`, họ tên, email riêng, mật khẩu tự đặt đạt policy, role SALES          | Tạo được ACTIVE; username 3–50 ký tự chữ/số/dấu chấm/gạch dưới/gạch ngang; họ tên tối thiểu 2 ký tự           |
| ADM-02 | Tạo trùng username/email/điện thoại; email sai; mật khẩu thiếu hoa/thường/số hoặc <12 ký tự                                          | Bị chặn, có lỗi rõ; không lưu bản ghi trùng                                                                   |
| ADM-03 | ADMIN sửa họ tên/email/phone/role của người dùng QA                                                                                  | Lưu đúng; username/mật khẩu không chỉnh qua form sửa thông tin                                                |
| ADM-04 | Đăng nhập người dùng QA ở phiên khác; ADMIN đổi trạng thái QA thành LOCKED/INACTIVE                                                  | Phiên bị thu hồi/không tiếp tục gọi nghiệp vụ; đăng nhập lại bị từ chối; ACTIVE lại thì có thể đăng nhập      |
| ADM-05 | Đổi role của người dùng QA rồi đăng nhập mới                                                                                         | Menu và quyền đúng role mới; không yêu cầu menu phiên cũ tự đổi ngay khi chưa tải lại/đăng nhập lại           |
| ADM-06 | ADMIN xem chính mình và tìm cách chọn LOCKED/INACTIVE                                                                                | Không được tự khóa/ngừng chính mình; không đổi role tài khoản quản trị đang dùng để thử nếu còn cần quản trị  |
| ADM-07 | MANAGER xem/lọc Người dùng; SALES/WAREHOUSE thử truy cập URL màn này                                                                 | MANAGER chỉ xem; ADMIN mới tạo/sửa/trạng thái; vai trò không được cấp xem thì bị chặn                         |
| ADM-08 | ADMIN → Vai trò hệ thống                                                                                                             | Bảy role cố định; không có tạo/sửa/xóa role tùy ý                                                             |
| ADM-09 | Kho mặc định: mọi role xem; MANAGER/ADMIN sửa thông tin thử rồi khôi phục                                                            | Chỉ một kho; không có tạo/xóa kho; các role khác không sửa được                                               |
| ADM-10 | **Cuối phiên test**, MANAGER tạm đổi kho INACTIVE, thử kiểm tra tồn khả dụng/ghi sổ hoặc xuất của chứng từ thử, rồi khôi phục ACTIVE | Những nghiệp vụ yêu cầu kho ACTIVE bị chặn; không phát sinh tồn sai; khôi phục trước khi chạy lại các ca khác |

Sau ADM-01 dùng tài khoản QA đó cho đổi/reset mật khẩu. Không có nút xóa người dùng; kết thúc test có thể ngừng hoạt động tài khoản thử. Không tự giả định form sửa người dùng là form đặt lại mật khẩu cho người khác.

## 16. Kiểm tra lỗi, quyền, phiên và thao tác đồng thời

| Mã     | Thao tác                                                                                        | Kết quả mong đợi                                                                                                          |
| ------ | ----------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| ERR-01 | Đăng nhập role không có quyền, dán trực tiếp URL màn hạn chế, ví dụ SALES → `/workspace/users`  | Thông báo không có quyền; không lấy dữ liệu trái phép bằng việc biết URL                                                  |
| ERR-02 | Mở chi tiết bằng UUID đúng cấu trúc nhưng không tồn tại; thử ID sai cấu trúc                    | Có lỗi rõ 404/validation tương ứng; vẫn có cách quay lại, không trắng trang                                               |
| ERR-03 | Tạm ngắt mạng trình duyệt hoặc dừng BE trong khi FE vẫn chạy; bấm Tải lại; thử lưu một form thử | Sau thời gian chờ có lỗi kết nối; form giữ dữ liệu; khôi phục kết nối và chủ động thử lại được                            |
| ERR-04 | Hai phiên độc lập sửa/ghi sổ/duyệt cùng chứng từ thử                                            | Không ghi sổ/duyệt hai lần; phiên sau thấy trạng thái mới hoặc lỗi xung đột rõ; tải lại trước khi quyết định thử lại      |
| ERR-05 | Khi backend từ chối do sai trạng thái/vượt lượng, sửa dữ liệu ngay trong dialog rồi gửi lại     | Lỗi cũ không làm mất form; kết quả thành công cập nhật danh sách/chi tiết                                                 |
| ERR-06 | Mở form gửi lý do rỗng cho hủy/từ chối/giải phóng                                               | Bị chặn; không có thao tác phá hủy không lưu lý do                                                                        |
| ERR-07 | Trong DevTools → Application, xem localStorage và cookies sau đăng nhập                         | LocalStorage chỉ có tùy chọn UI, không có token/mật khẩu; cookie phiên có HttpOnly; không chép giá trị cookie vào báo cáo |
| ERR-08 | Sau đăng xuất/reset/đổi mật khẩu, thử tải dữ liệu từ phiên cũ                                   | Phiên cũ không còn quyền; dữ liệu người khác không được tái dùng sau đổi tài khoản                                        |
| ERR-09 | Cuối phiên, tạm bỏ API_BASE_URL hoặc đặt URL sai định dạng trong cấu hình FE rồi khởi động lại  | Màn lỗi cấu hình rõ ràng, không ngầm gọi URL mặc định; khôi phục cấu hình và khởi động lại sau test                       |
| ERR-10 | URL đúng định dạng nhưng backend không chạy                                                     | Phân biệt lỗi kết nối với lỗi cấu hình; không hiển thị stack trace, database URL hoặc JWT secret trên UI                  |

Không cố tình gửi lại một thao tác ghi chỉ vì chưa thấy thông báo: tải lại và kiểm tra mã/trạng thái/tồn trước. Đối với lỗi 409, phân biệt **backend chặn đúng điều kiện** với **FE gửi sai payload hoặc hiển thị sai kết quả**.

## 17. Danh sách 33 màn để đối chiếu không bỏ sót

Đường dẫn dưới đây là route FE sau địa chỉ `http://127.0.0.1:3001`, không phải endpoint API. Chỉ mở bằng role có quyền. Mỗi màn áp dụng các ca chung ở mục 3 khi có control tương ứng, cộng ca nghiệp vụ được dẫn bên cạnh.

| #   | Màn                   | Route FE                                     | Mục kiểm thử     |
| --- | --------------------- | -------------------------------------------- | ---------------- |
| 1   | Kiểm tra giá áp dụng  | `/workspace/pricing-resolve`                 | 7                |
| 2   | Kiểm tra đủ hàng      | `/workspace/check-availability`              | Bổ sung bên dưới |
| 3   | Vai trò hệ thống      | `/workspace/roles`                           | 15               |
| 4   | Đơn bán hàng          | `/workspace/sales-orders`                    | 9–11             |
| 5   | Yêu cầu mua của khách | `/workspace/sale-requests`                   | 9                |
| 6   | Báo giá               | `/workspace/quotations`                      | 9                |
| 7   | Khách hàng            | `/workspace/customers`                       | 6, 11, 14        |
| 8   | Nhóm khách hàng       | `/workspace/customer-groups`                 | 6                |
| 9   | Chức vụ liên hệ       | `/workspace/positions`                       | 6                |
| 10  | Người liên hệ         | `/workspace/contacts?customerId=<ID_KHACH>`  | 6; mở từ khách   |
| 11  | Địa chỉ giao hàng     | `/workspace/addresses?customerId=<ID_KHACH>` | 6; mở từ khách   |
| 12  | Sản phẩm              | `/workspace/products`                        | 6                |
| 13  | Danh mục sản phẩm     | `/workspace/product-categories`              | 6                |
| 14  | Bảng giá              | `/workspace/price-lists`                     | 7                |
| 15  | Chính sách chiết khấu | `/workspace/discount-policies`               | 7                |
| 16  | Nhà cung cấp          | `/workspace/suppliers`                       | 8                |
| 17  | Đơn nhập hàng         | `/workspace/import-orders`                   | 8                |
| 18  | Phiếu nhập kho        | `/workspace/product-receipts`                | 8                |
| 19  | Tồn kho               | `/workspace/inventory`                       | 14               |
| 20  | Biến động tồn kho     | `/workspace/inventory-transactions`          | 14               |
| 21  | Giữ hàng              | `/workspace/stock-reservations`              | 9                |
| 22  | Kiểm kê & điều chỉnh  | `/workspace/stock-adjustments`               | 13               |
| 23  | Giao hàng             | `/workspace/deliveries`                      | 10               |
| 24  | Trả hàng bán          | `/workspace/sale-returns`                    | 12               |
| 25  | Hóa đơn               | `/workspace/invoices`                        | 11               |
| 26  | Phê duyệt             | `/workspace/approval-requests`               | 13               |
| 27  | Người dùng            | `/workspace/users`                           | 15               |
| 28  | Kho mặc định          | `/workspace/warehouse`                       | 15               |
| 29  | Tổng quan             | `/workspace/dashboard`                       | 14               |
| 30  | Báo cáo bán hàng      | `/workspace/reports-sales`                   | 14               |
| 31  | Báo cáo mua hàng      | `/workspace/reports-purchases`               | 14               |
| 32  | Báo cáo tồn kho       | `/workspace/reports-inventory`               | 14               |
| 33  | Báo cáo công nợ       | `/workspace/reports-receivables`             | 14               |

**Kiểm tra đủ hàng** dùng SALES/MANAGER/ADMIN → **Nhập dữ liệu kiểm tra** → Thêm dòng → chọn sản phẩm, nhập lượng → Xác nhận:

| Mã       | Ca kiểm tra                                                                     | Kết quả mong đợi                                                      |
| -------- | ------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| STOCK-01 | A có khả dụng 20, kiểm tra lượng 5                                              | Đủ hàng, thiếu 0; không tạo reservation và không đổi tồn              |
| STOCK-02 | C0 có khả dụng 0, kiểm tra lượng 5                                              | Không đủ, thiếu 5; đây là kết quả bình thường, không phải lỗi request |
| STOCK-03 | Kiểm tra A khi đã có giữ hàng, lượng lớn hơn khả dụng nhưng nhỏ hơn tồn vật lý  | Tính theo khả dụng; không coi lượng đã giữ là lượng tự do             |
| STOCK-04 | Nhiều sản phẩm; trùng sản phẩm; 0/âm; UUID không tồn tại hoặc sản phẩm INACTIVE | Nhiều dòng hợp lệ trả đúng từng dòng; dữ liệu sai bị chặn rõ          |

Ngoài 33 màn: `/login`, `/forgot-password`, `/reset-password/<TOKEN>` và `/workspace/account` ở mục 5. TOKEN phải là link reset thật; không dùng chuỗi mẫu để kết luận luồng reset thành công.

## 18. Những giới hạn không nên ghi nhầm là lỗi

| Giới hạn hiện tại                                                                                                  | Cách ghi kết quả                                                                                                   |
| ------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------ |
| Chưa có API/màn thanh toán, hoàn tiền, credit note hoặc đảo thanh toán                                             | Không tìm nút Thu tiền; hoàn tất đơn mới chưa thu đủ là BLOCKED ở nhánh thành công, còn nhánh từ chối đúng là PASS |
| Gửi báo giá chỉ ghi nhận trạng thái                                                                                | Không mong đợi tự gửi email, xuất PDF hoặc ký số hóa đơn                                                           |
| ACCOUNTANT không được đọc deliveries; SALES/WAREHOUSE không được đọc users                                         | Dùng UUID nguồn do người có quyền cung cấp; đừng ghi lỗi chỉ vì không có dropdown tra cứu                          |
| Lookup tối đa 100 bản ghi                                                                                          | Chọn UUID trực tiếp cho bản ghi ngoài 100; danh sách chính vẫn có phân trang                                       |
| Không tạo/xóa kho, không tạo/sửa role, không xóa người dùng/sản phẩm/khách/nhóm/danh mục bằng FE                   | Kiểm thử đúng các nút có thật; trạng thái là thao tác thay thế khi được hỗ trợ                                     |
| Không đảo phiếu nhập POSTED, không hủy đợt đã SHIPPED, không retry FAILED tự động                                  | Kiểm tra bị chặn; chưa có thao tác bù ngược đầy đủ trong FE                                                        |
| Trả hàng nhận cả phiếu, condition xác định lúc tạo; chỉ RESALABLE tăng tồn                                         | Không mong đợi nhận từng phần, tự đổi condition lúc nhận hoặc tự giảm công nợ                                      |
| Filter có enum DISCOUNT_POLICY/SALES_ORDER trong Phê duyệt nhưng không có luồng tạo approval mới cho chúng trên FE | Có thể dùng dữ liệu sẵn có; thiếu fixture thì BLOCKED cho nhánh đó                                                 |
| Báo cáo không phải lịch sử kế toán bất biến; cảnh báo tồn chỉ là khả dụng ≤0                                       | Đối chiếu đúng ý nghĩa; không yêu cầu ngưỡng đặt hàng lại, biểu đồ hoặc xuất Excel nếu không có control            |
| Không có sort cột/bulk action/import/export/upload tài liệu trong giao diện hiện tại                               | Không suy ra chức năng từ kiểu giao diện B2B; nếu cần thì ghi yêu cầu bổ sung                                      |

Nếu một chức năng **đã có nút và API hỗ trợ** nhưng không hoạt động theo các ca ở trên thì vẫn ghi FAIL; không dùng bảng giới hạn để bỏ qua lỗi thực tế.

## 19. Ghi kết quả và báo lỗi

Copy bảng này cho từng đợt test; một dòng cho mỗi mã ca hoặc biến thể. Ảnh lỗi không chứa mật khẩu, cookie/token, link reset hoặc nội dung file cấu hình bí mật.

| Mã ca        | Tài khoản/role | Mã chứng từ/sản phẩm QA    | Thực tế quan sát                                   | PASS/FAIL/BLOCKED/Chưa chạy | Ảnh/mã lỗi/ghi chú                   |
| ------------ | -------------- | -------------------------- | -------------------------------------------------- | --------------------------- | ------------------------------------ |
| Ví dụ BUY-05 | WAREHOUSE      | Mã phiếu QA của bạn        | Nhập vượt phần còn lại bị từ chối, tồn không đổi   | PASS                        | Ghi code lỗi thực tế                 |
| `FIN-13`     | SALES          | Đơn mới chưa có thanh toán | Chưa có dữ liệu thu đủ để test hoàn tất thành công | BLOCKED                     | Thiếu API thanh toán/fixture phù hợp |

Khi báo lỗi, ghi: **mã ca → role → màn/URL → mã chứng từ → trạng thái trước → các bước → mong đợi → thực tế → mã HTTP/code → tồn/số dư trước và sau nếu liên quan**. Mã hiển thị như `SO-…` giúp tìm trên UI; ID trong URL giúp người sửa tra đúng bản ghi.

Trước khi kết luận một đợt test đạt, kiểm tra:

- [ ] Đã đi luồng chính đến giao thành công và phát hành hóa đơn, đối chiếu tiền và tồn.
- [ ] Đã chạy các nhánh hủy, từ chối, thiếu hàng, giao thất bại trên chứng từ riêng.
- [ ] Đã thử trả hàng bán lại được và không bán lại được; đối chiếu tồn/công nợ.
- [ ] Đã kiểm kê tăng/giảm, rút/từ chối approval, stale snapshot và bảo vệ lượng đang giữ.
- [ ] Đã chạy cả 7 vai trò; không dùng riêng ADMIN hoặc MANAGER để kết luận toàn bộ quyền.
- [ ] Đã kiểm tra form, lỗi API, truy cập URL trái quyền, đăng xuất và mobile.
- [ ] Đã kiểm tra quản trị người dùng, kho mặc định và các báo cáo theo đúng ý nghĩa.
- [ ] Mọi ca còn thiếu đã được ghi BLOCKED/Chưa chạy; không có lỗi làm âm/vượt tồn, trùng ghi sổ hoặc sai công nợ chưa được xử lý.

Các bộ test tự động có sẵn ở `frontend/README.md` hỗ trợ hồi quy. Bộ browser live hiện kiểm tra đọc dữ liệu, mở/hủy form và hai form tính toán; nó không thay thế toàn bộ các ca ghi nghiệp vụ trong tài liệu này.
