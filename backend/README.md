# Backend nền tảng

Giữ lại NestJS bootstrap, cấu hình host/port/CORS, Swagger, ValidationPipe, response interceptor, exception filter, helper lỗi, phân trang và validation chung.

API duy nhất hiện tại là `GET /api/v1/health`, trả `{ success: true, data: { status: 'ok' } }`. Endpoint này chỉ kiểm tra tiến trình; không chứng minh database sẵn sàng. Swagger ở `/api/docs` ngoài production.

Đã gỡ toàn bộ module B2B, auth guard/identity, Prisma client/service, schema, migration và seed cũ. Chưa có API nghiệp vụ mới. Chưa có xác thực hoặc cô lập tenant; phải bổ sung trước khi đưa dữ liệu nghiệp vụ vào hệ thống.

Build và test từ gốc: `npm.cmd run build:api`, `npm.cmd run test:api`. Chạy: `npm.cmd run start:api`. Không cần DATABASE_URL hay JWT_SECRET cho khung hiện tại.

Các file môi trường cục bộ cũ được giữ nguyên; `.env.example` chỉ liệt kê cấu hình còn sử dụng. Không chạy các lệnh migrate/seed/demo cũ.

Xem [review hướng mới](../docs/review-huong-moi.md) trước khi thiết kế schema và triển khai module mới.
