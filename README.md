# B2B System

Monorepo dùng npm workspaces: `backend/` là NestJS API + Prisma/PostgreSQL; `frontend/` mới giữ chỗ, chưa có giao diện. Bộ khung hiện chỉ có health check, chưa có API nghiệp vụ hay cơ chế đăng nhập.

## Chạy ở máy phát triển

Yêu cầu Node.js 22.12+ và PostgreSQL. Máy dùng Nest CLI để **generate** code cần Node 22.22.3+ hoặc 24.15+; bộ khung này được tạo thủ công, không phụ thuộc thao tác generate của CLI.

1. Chạy `npm.cmd install` tại thư mục gốc (PowerShell trên Windows dùng `npm.cmd` nếu `npm.ps1` bị chặn).
2. Sao chép `backend/.env.example` thành `backend/.env`, thay mật khẩu database và chỉnh `PORT` nếu cổng 3000 đã có ứng dụng khác. Không commit `.env`.
3. Chạy `npm.cmd run db:deploy`, rồi `npm.cmd run build:api`.
4. Chạy `npm.cmd run dev:api` để phát triển, hoặc `npm.cmd run start:api` sau khi build.
5. Kiểm tra `/api/v1/health`, `/api/v1/health/ready` và Swagger tại `/api/docs` (chỉ bật ngoài production).

Kiểm thử: `npm.cmd run test:api`. Chỉ có test khung health hiện tại; test nghiệp vụ sẽ do từng người bổ sung cùng tính năng của mình.
PR và commit lên `main` được GitHub Actions kiểm tra build/test backend tự động; job dùng URL database giả để generate Prisma Client, không kết nối database thật.

## Tài liệu

- [Kiến trúc và quy ước](docs/architecture.md)
- [Phân chia công việc hai người](docs/team-split.md)
- [Database schema](docs/database-schema.md)
- [API checklist v1](b2b_api_checklist_v1_aligned.xlsx)

Không sửa database trực tiếp bằng pgAdmin: thay schema Prisma và thêm migration được review. V1 chỉ vận hành một kho; hiện cần tạo một kho thực tế trước khi làm nghiệp vụ nhập/xuất.
