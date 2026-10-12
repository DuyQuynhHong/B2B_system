# B2B backend database

Database: PostgreSQL `b2b_system`. Initial migration: `prisma/migrations/20261012000000_init/migration.sql`. Prisma ORM schema: `prisma/schema.prisma`.

## Chạy trên máy mới

1. Cài Node.js 22.12+ và PostgreSQL; tạo database rỗng `b2b_system`.
2. Trong thư mục `backend`, chạy `npm install`.
3. Tạo file `.env` từ `.env.example`, thay `YOUR_PASSWORD` bằng mật khẩu PostgreSQL của máy. File `.env` đã được gitignore. Nếu mật khẩu có ký tự đặc biệt, URL-encode phần mật khẩu.
4. Chạy `npm run db:deploy` để áp dụng migration.
5. Chạy `npm run db:generate` để tạo Prisma Client.
6. Chạy `npm run db:status` để kiểm tra lịch sử migration.

Không cần chạy `db:pull` khi cài trên máy mới: ORM schema đã được lưu trong repo. Lệnh đó chỉ dùng khi chủ động đồng bộ Prisma schema sau thay đổi database được kiểm soát.

Các CHECK constraint và unique index theo `lower(...)` nằm trong migration SQL; Prisma Schema Language chưa biểu diễn đầy đủ các đối tượng này. Khi sửa database, thêm migration mới và review SQL thay vì sửa trực tiếp bằng pgAdmin. `updated_at` được Prisma Client tự cập nhật qua `@updatedAt`.

Nền database đã sẵn sàng cho bước tạo NestJS modules, DTO, service và API. Các quy tắc liên bảng (tổng tiền, số lượng đã giao/nhận, quyền role, state machine) vẫn phải được triển khai trong service transaction như mô tả trong `../docs/database-schema.md`.
