# Bàn giao API cho frontend

Backend NestJS phục vụ quản lý chuỗi cửa hàng. FE có thể triển khai độc lập dựa vào hợp đồng trong `integration/openapi.json`. Import `integration/retail.postman_collection.json` vào Postman để xem các nhóm chức năng và body mẫu; thay các giá trị `REPLACE_ME`, UUID và ngày mẫu trước khi gửi. Collection không chạy tuần tự tự động và không chứa token thật.

## Chạy và lấy hợp đồng

Từ gốc repository: `npm.cmd run db:deploy`, `npm.cmd run build:api`, `npm.cmd run start:api`. API mặc định là `http://localhost:3000/api/v1`; Swagger ở `http://localhost:3000/api/docs` trong development. Sau khi sửa DTO/controller, chạy `npm.cmd run api:export` để cập nhật cả hai file tích hợp.

Đặt `FRONTEND_URL` trong `backend/.env` đúng origin của FE. API trả `X-Request-Id`; dùng mã này khi báo lỗi để đối chiếu nhật ký. FE không cần gửi mã request.

## Đăng nhập và quyền

`POST /auth/login` nhận `username`, `password`. Kết quả trong `data` gồm `accessToken`, `refreshToken`, thời hạn và `user`. Các API được bảo vệ nhận `Authorization: Bearer <accessToken>`. Đây là token opaque; không decode như JWT.

FE dùng `user.permissions` từ login hoặc `GET /auth/me` để hiện thao tác. Backend vẫn kiểm tra quyền trên mọi request. Khi login hoặc đăng ký thành công, lưu toàn bộ session gồm `accessToken`, `refreshToken` và `user` vào `localStorage`. FE chủ động refresh trước khi access token hết hạn; khi gặp 401, dùng một request refresh duy nhất cho các request đang chờ, thay cả hai token bằng cặp mới rồi thử lại một lần. Refresh thất bại thì xóa session và đưa người dùng về đăng nhập. Không tự refresh khi gặp 403. Sau đổi mật khẩu hoặc đổi vai trò/chi nhánh, đăng nhập lại.

| Vai trò mặc định | Phạm vi | Giá vốn | Lợi nhuận |
| --- | --- | --- | --- |
| MANAGER — Quản lý | Toàn chuỗi | Có | Có |
| WAREHOUSE — Nhân viên kho | Chi nhánh được phân công | Có | Không |
| SALES — Nhân viên sale | Chi nhánh được phân công | Không | Không |
| ACCOUNTANT — Kế toán | Chi nhánh được phân công | Có | Có |

Quyền dữ liệu tương ứng là `data.cost.read`, `data.profit.read`. Các trường nhạy cảm sẽ **bị bỏ khỏi JSON và cột CSV**, gồm cả trường lồng nhau; FE không hiển thị chúng thành số 0. Quyền `reports.profit` phải đi kèm `data.profit.read` để gọi báo cáo lợi nhuận. `audit.read` mặc định dành cho quản lý. Tài khoản quản trị nền tảng được cấu hình bằng allowlist riêng, không phải vai trò nghiệp vụ thứ năm.

`branchId: null` của quản lý nghĩa là toàn chuỗi. Các tài khoản chi nhánh không thể mở rộng phạm vi bằng cách thay branchId/warehouseId trong request. Danh sách chi nhánh/kho của `GET /pos/context` đã được lọc theo tài khoản.

## Dữ liệu và lỗi

Response thành công có dạng `{"success":true,"data":...}`. API danh sách có phân trang thêm `meta: {page,limit,total,totalPages}`; xem từng operation để phân biệt danh sách phân trang và mảng. CSV/HTML là nội dung file trực tiếp. Không ép mọi response thành JSON.

Lỗi có dạng `{"success":false,"statusCode":409,"code":"...","message":"..."}`. Lỗi DTO có thêm `details`. FE dựa vào `code` để xử lý nghiệp vụ; dùng message làm thông tin hỗ trợ. 400: dữ liệu sai; 401: phiên không hợp lệ; 403: thiếu quyền/phạm vi/gói; 404: không tìm thấy trong phạm vi cho phép; 409: trạng thái hoặc dữ liệu xung đột; 429: giới hạn request. Hiển thị lỗi theo từng thao tác và cho phép người dùng tải lại dữ liệu khi gặp xung đột.

Tiền và số lượng Decimal trả dưới dạng **chuỗi** để giữ chính xác. Dùng thư viện decimal khi tính tại FE; số tiền cuối cùng do BE tính. UUID là ID tài nguyên. Timestamp có timezone/UTC; ngày nghiệp vụ dùng `Asia/Ho_Chi_Minh`. Bộ lọc `from/to` phụ thuộc DTO của từng API; không gửi bộ query chung cho tất cả controller. Trường chưa được phép trong DTO bị từ chối.

Với API có `idempotencyKey`, FE tạo một UUID cho một thao tác nghiệp vụ. Retry do mất mạng phải gửi lại cùng key và cùng nội dung. Thao tác mới phải dùng key mới. Không tự retry hàng loạt mutation khi chưa biết kết quả.

## Các luồng tích hợp trước

1. Login → `auth/me` → `pos/context` → danh sách sản phẩm/khách hàng.
2. Tạo đơn POS → thêm/sửa mặt hàng → khách hàng/khuyến mãi/chiết khấu theo quyền → tính đơn → thanh toán → xem hóa đơn.
3. Kho tạo phiếu nhập → thêm chi tiết → xác nhận/nhận hàng; chuyển kho nguồn → nhận tại kho đích. Tồn khả dụng do BE kiểm tra.
4. Trả hàng → xác nhận → kho nhận lại → kế toán hoàn tiền → đối chiếu báo cáo và chốt quỹ.
5. Quản lý xem `GET /audit-logs` theo actor/action/resource/khoảng ngày; không có API sửa/xóa nhật ký.

Các route và field cụ thể của mỗi bước nằm trong OpenAPI và `api-contracts-v4.md`. Excel là tài liệu nghiệp vụ tham chiếu; code không dùng số dòng Excel để định tuyến.

## Dữ liệu demo tùy chọn

Khởi động API development, đặt `DEMO_BASE_URL` theo cổng API và `DEMO_PASSWORD` tối thiểu 12 ký tự rồi chạy `npm.cmd run api:seed-demo`. Script tạo một doanh nghiệp trial với business code tự sinh, tài khoản `manager`, một sản phẩm, một khách hàng và một nhà cung cấp qua API thật. Không có mật khẩu mặc định; không ghi password/token ra log. Script không chạy khi `NODE_ENV=production`.

Chức năng gửi email thật hiện chưa bật. Development dùng file delivery; staging/production tắt reset password qua email cho đến khi tích hợp nhà cung cấp.
