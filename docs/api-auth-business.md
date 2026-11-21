# API Auth và Business

Đã triển khai 12 endpoint đầu tiên của blueprint v3 (STT 1–12), chạy trên NestJS + Prisma + PostgreSQL. Base path: `/api/v1`. Swagger ở `/api/docs` ngoài production.

## Endpoint

| STT | Method | Path | Quyền | Kết quả |
| --- | --- | --- | --- | --- |
| 1 | POST | /auth/register-business | Public, rate limit | 201: doanh nghiệp, chủ, địa điểm chính, trial và phiên đăng nhập |
| 2 | POST | /auth/login | Public, rate limit | 200: access/refresh token và người dùng |
| 3 | POST | /auth/refresh | Refresh token, rate limit | 200: thay cặp token, cặp cũ hết hiệu lực |
| 4 | POST | /auth/logout | Bearer | 200: thu hồi phiên hiện tại |
| 5 | GET | /auth/me | Bearer | 200: một đối tượng người dùng, không phân trang |
| 6 | POST | /auth/change-password | Bearer, rate limit | 200: đổi mật khẩu, thu hồi tất cả phiên |
| 7 | POST | /auth/forgot-password | Public, rate limit | 202: chấp nhận yêu cầu, không tiết lộ tài khoản tồn tại |
| 8 | POST | /auth/reset-password | Reset token, rate limit | 200: đặt mật khẩu, thu hồi tất cả phiên |
| 9 | GET | /business | business.read | 200: doanh nghiệp từ phiên hiện tại |
| 10 | PATCH | /business | business.update | 200: cập nhật tên/mã số thuế |
| 11 | GET | /business/usage | business.usage.read | 200: số chi nhánh, kho, sản phẩm và nhân viên |
| 12 | GET | /business/limits | business.limits.read | 200: snapshot giới hạn gói và tình trạng hiệu lực |

Response dùng `{ success: true, data: ... }`; lỗi dùng `{ success: false, statusCode, code, message, details? }`. Các POST ngoài register trả HTTP 200, riêng forgot trả 202. DTO từ chối field ngoài đặc tả. Các response Auth có `Cache-Control: no-store`.

## Đăng ký và đăng nhập

Ví dụ body đăng ký; thay mật khẩu bằng giá trị riêng trước khi sử dụng:

```json
{
  "businessName": "Cửa hàng Demo",
  "username": "owner",
  "password": "Replace with your own password!",
  "fullName": "Chủ cửa hàng",
  "email": "owner@example.com"
}
```

`phone`, `taxCode` tùy chọn. Backend tự sinh business code dạng `BIZ_<16 ký tự hex>` và trả lại trong `user.business.code` của session đăng ký. Username chuẩn hóa chữ thường, 3–100 ký tự chữ/số/dấu chấm/gạch dưới/gạch ngang. Mật khẩu dài 12–128 ký tự và không bị trim.

Đăng ký chạy trong một transaction, tạo Business, bốn role mặc định, tài khoản MANAGER quản lý toàn chuỗi, Branch MAIN, Warehouse MAIN, BusinessSetting và trial 14 ngày. MANAGER được cấp toàn bộ quyền nghiệp vụ và không gắn một chi nhánh cố định. Snapshot gói lấy từ SubscriptionPlan TRIAL phía server; client không tự chọn role, tenant, quota hoặc thời hạn dùng thử. Gói TRIAL ban đầu có 1 chi nhánh, 2 kho, 1000 sản phẩm, 5 nhân viên. Xem [chính sách role](auth-permissions.md).

Username hoặc email đã tồn tại ở bất kỳ doanh nghiệp nào sẽ bị từ chối với lỗi `ACCOUNT_EXISTS`.

Body đăng nhập chỉ gồm `username`, `password`. Backend tìm các tài khoản có username tương ứng và xác thực mật khẩu; đăng nhập thành công khi chỉ có đúng một tài khoản khớp. Nếu không có hoặc có nhiều tài khoản khớp, trả cùng lỗi `INVALID_CREDENTIALS`. Business code chỉ là mã do backend tự sinh, không gửi trong request đăng ký.

## Phiên và phân quyền

- Access token và refresh token là chuỗi opaque ngẫu nhiên 256-bit, không phải JWT. Gửi access token qua `Authorization: Bearer <accessToken>`.
- Database chỉ lưu SHA-256 của token. Access token sống tối đa 15 phút; refresh có thời hạn tuyệt đối 30 ngày kể từ lúc cấp phiên, không kéo dài khi refresh.
- Refresh thay cả hai token; cùng một refresh token chỉ có một request thành công kể cả khi gửi đồng thời. Phiên đã thu hồi hoặc hết hạn không được refresh.
- Guard mặc định yêu cầu xác thực. Chỉ các endpoint gắn Public (và health) được truy cập ẩn danh. Mỗi request kiểm tra lại User, Business, Role đang ACTIVE và permission hiện tại.
- BusinessId và UserId lấy từ phiên, không lấy từ body/query/header tenant tự khai. API Business không có route đọc tenant tùy ý bằng ID.
- Logout thu hồi phiên hiện tại. Đổi hoặc reset mật khẩu thu hồi mọi phiên và vô hiệu hóa reset token còn lại của người dùng.
- Mật khẩu dùng scrypt có salt riêng, N=32768, r=8, p=1. Không trả password hash hoặc token hash trong response.

Rate limit hiện lưu trong bộ nhớ từng tiến trình, theo IP và action: đăng ký 5/giờ, login 30/15 phút, refresh 120/15 phút, forgot 5/giờ, reset và change-password 10/15 phút. Chưa có distributed limiter cho nhiều instance; proxy phải được cấu hình phù hợp trước khi triển khai thật.

## Đặt lại mật khẩu ở môi trường phát triển

Body forgot: `{ "businessCode": "CUAHANG_DEMO", "email": "owner@example.com" }`. Khi delivery sẵn sàng, tài khoản có/không tồn tại đều trả cùng `202` và `{ success: true, data: { accepted: true } }`. Token không có trong HTTP response.

`PASSWORD_RESET_DELIVERY=file` ghi thư vào `backend/.local/password-reset/*.json` khi chạy qua npm workspace. File chứa email và reset URL, được Git bỏ qua; không phải email đã gửi. Link dùng FRONTEND_URL; frontend reset-password chưa được dựng. Token hết hạn sau 30 phút và chỉ dùng một lần. Yêu cầu mới vô hiệu hóa token cũ.

Body reset: `{ "token": "<token từ thư local>", "newPassword": "<mật khẩu mới>" }`.

Môi trường production mặc định delivery disabled và từ chối chế độ file. Chưa tích hợp dịch vụ email thật; forgot-password trả 503 khi chưa có delivery phù hợp. Không gửi thư ra bên ngoài trong các bài test.

## Business và gói

PATCH `/business` chỉ nhận `name`, `taxCode`; `taxCode: null` để bỏ mã số thuế. Không cho đổi Business code, tenant ID hay status qua endpoint này. Body trống và tên null bị từ chối.

Usage đếm mọi bản ghi của tenant, kể cả INACTIVE. Limits đọc snapshot trong Subscription, không lấy quota hiện tại từ plan để tính lại gói cũ. Kết quả có `active` và trạng thái hết hạn theo thời gian. Các API tạo chi nhánh, kho, sản phẩm và nhân viên đã kiểm tra quota ở lớp nghiệp vụ.

## Chạy và kiểm tra

```powershell
npm.cmd run db:deploy
npm.cmd run build:api
npm.cmd run start:api
```

Chạy `npm.cmd run test:api` cho unit test và Swagger wiring; `npm.cmd run test:db` cho constraint và HTTP integration test trên database local. Fixture HTTP dùng mã doanh nghiệp UUID riêng và được dọn sau test; fixture constraint được rollback. Migration seed giữ lại gói TRIAL và danh mục permission cho các module, không tạo tài khoản demo.

Contract hiện tại của các module: [api-contracts-v4.md](api-contracts-v4.md). Workbook/VPP gốc được giữ nguyên.
