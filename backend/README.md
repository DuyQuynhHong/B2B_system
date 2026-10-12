# B2B backend database

Database: PostgreSQL `b2b_system`. Migrations: `prisma/migrations/20261012000000_init/` and `prisma/migrations/20261012010000_delivery_invoicing/`. Prisma ORM schema: `prisma/schema.prisma`. API contract: `../b2b_api_checklist_v1_aligned.xlsx`.

## Chạy trên máy mới

1. Cài Node.js tương thích Nest CLI hiện hành (22.22.3+ hoặc 24.15+) và PostgreSQL; tạo database rỗng `b2b_system`.
2. Trong thư mục `backend`, chạy `npm install`.
3. Tạo file `.env` từ `.env.example`, thay `YOUR_PASSWORD` bằng mật khẩu PostgreSQL của máy. File `.env` đã được gitignore. Nếu mật khẩu có ký tự đặc biệt, URL-encode phần mật khẩu.
4. Chạy `npm run db:deploy` để áp dụng migration.
5. Chạy `npm run db:generate` để tạo Prisma Client.
6. Chạy `npm run db:status` để kiểm tra lịch sử migration.

Không cần chạy `db:pull` khi cài trên máy mới: ORM schema đã được lưu trong repo. Lệnh đó chỉ dùng khi chủ động đồng bộ Prisma schema sau thay đổi database được kiểm soát.

Các CHECK constraint và unique index theo `lower(...)` nằm trong migration SQL; Prisma Schema Language chưa biểu diễn đầy đủ các đối tượng này. Khi sửa database, thêm migration mới và review SQL thay vì sửa trực tiếp bằng pgAdmin. `updated_at` được Prisma Client tự cập nhật qua `@updatedAt`.

Migration `delivery_invoicing` dừng nếu đã có hóa đơn, dòng hóa đơn hoặc thanh toán: không thể tự động chuyển phân bổ từ đơn bán sang từng hóa đơn mà không có quyết định nghiệp vụ. Trường hợp này cần lập mapping dữ liệu trước, tuyệt đối không xóa bản ghi cũ để ép migration chạy.

V1 dùng một kho mặc định. Trước khi chạy API nhập/xuất kho, tạo/cấu hình đúng một kho đang hoạt động; service phải báo lỗi khi không tìm thấy hoặc có nhiều hơn một kho. Không nên tạo kho mặc định với địa chỉ giả trong migration.

Nền database đã sẵn sàng cho bước tạo NestJS modules, DTO, service và API. Các quy tắc liên bảng (tổng tiền, số lượng đã giao/nhận, quyền role, state machine) vẫn phải được triển khai trong service transaction như mô tả trong `../docs/database-schema.md`.
