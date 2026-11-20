# Backend NestJS + Prisma

Giữ lại NestJS bootstrap, cấu hình host/port/CORS, Swagger, ValidationPipe, response interceptor, exception filter, helper lỗi, phân trang và validation chung.

Hiện có health API và 12 API Auth/Business. Health `GET /api/v1/health` trả `{ success: true, data: { status: 'ok' } }`; Swagger ở `/api/docs` ngoài production. Xem [hướng dẫn Auth/Business](../docs/api-auth-business.md).

Đã gỡ toàn bộ module B2B, auth guard/identity, schema, migration và seed cũ. Mô hình mới có 42 bảng nghiệp vụ, Prisma schema, migration SQL và PrismaService được inject qua NestJS. Xem [thiết kế database](../docs/database-schema.md).

Build và test từ gốc: `npm.cmd run build:api`, `npm.cmd run test:api`. Kiểm tra database local: `npm.cmd run test:db`. Chạy: `npm.cmd run start:api`. Cần DATABASE_URL trong `backend/.env`; chưa cần JWT_SECRET vì chưa triển khai auth.

`db:generate`, `db:deploy`, `db:status` dùng Prisma cho schema mới. Không còn script Python khởi tạo database. Các CHECK/domain/generated column và trigger nằm trong migration SQL; không dùng `db push` thay cho migration.

Guard mặc định yêu cầu phiên đăng nhập và kiểm tra permission; API Business lấy tenant từ phiên. Đã có đăng ký, đăng nhập, refresh/logout, đổi/reset mật khẩu và Business/usage/limits. Các API Role/User/Branch/Warehouse và nghiệp vụ bán hàng chưa triển khai. Password reset hiện dùng hộp thư file local ngoài production; chưa tích hợp email thật.

Xem [review hướng mới](../docs/review-huong-moi.md) trước khi thiết kế schema và triển khai module mới.
