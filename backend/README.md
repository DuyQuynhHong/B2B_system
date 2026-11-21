# Backend NestJS + Prisma

Backend triển khai Auth/Business và các nhóm chức năng trong blueprint 291 API, cùng hai thao tác platform duyệt/từ chối thanh toán subscription. Xem [danh sách API và cấu trúc xử lý](../docs/api-endpoints.md), [Auth/Business](../docs/api-auth-business.md) và [database](../docs/database-schema.md).

Input/output và response type của từng API: [contract đối chiếu v4](../docs/api-contracts-v4.md). Chính sách 9 role, guard và phạm vi dữ liệu: [auth-permissions.md](../docs/auth-permissions.md). Migration mới bổ sung role mặc định; đăng ký doanh nghiệp tạo các role trong cùng transaction.

Mỗi chức năng có module, controller, service, DTO body và DTO query trong `src/modules/<nhóm>/<chức-năng>/`. Controller gọi service trực tiếp; service xử lý transaction. Dependency được inject qua constructor và đăng ký/export rõ ràng trong module. Các phần dùng chung nằm trong `src/common/` và `src/modules/retail/`. Không dùng STT Excel để điều khiển code.

Chạy từ gốc repository: `npm.cmd run db:deploy`, `npm.cmd run build:api`, `npm.cmd run start:api`. Cấu hình `DATABASE_URL` trong `backend/.env`; các biến tùy chọn xem `.env.example`. Guard dùng bearer token dạng opaque và kiểm tra quyền, doanh nghiệp, chi nhánh. Tài khoản platform phải khai báo qua `PLATFORM_ADMIN_USER_IDS`.

Health: `GET /api/v1/health`. Swagger: `/api/docs` ngoài production. Reset mật khẩu hiện dùng file local, chưa gửi email thật. Xuất dữ liệu dùng CSV, bản in hóa đơn dùng HTML; thanh toán subscription được xác nhận thủ công.

Prisma có 42 bảng nghiệp vụ và hai bảng xác thực. Migration SQL bổ sung các ràng buộc và quyền cho luồng nghiệp vụ; không dùng `db push` thay migration. Kiểm tra style bằng `npm.cmd run format`, `npm.cmd run format:check`; chạy bộ kiểm tra sẵn có bằng `npm.cmd run test:api`.
