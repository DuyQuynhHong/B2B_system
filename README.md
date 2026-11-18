# B2B System

Hướng dẫn cho người sử dụng và kiểm thử: [Hướng dẫn sử dụng và kiểm thử toàn bộ FE](docs/frontend-user-testing-guide.md).

Monorepo dùng npm workspaces: `backend/` là NestJS API + Prisma/PostgreSQL; `frontend/` là Next.js App Router + Tailwind, Zustand/persist, TanStack Query, React Hook Form và Zod. Backend có Auth/Users, CRM, Catalog, Pricing, kho, mua/bán, giao/trả hàng, hóa đơn, phê duyệt, dashboard/báo cáo và công nợ. Chưa có API ghi nhận thanh toán.

Frontend: cấu hình `frontend/.env` theo [hướng dẫn](frontend/README.md), chạy `npm.cmd run dev:web` và mở <http://127.0.0.1:3001>. Thiếu `API_BASE_URL` sẽ hiện lỗi cấu hình. Thiết kế và quy ước chung tại [DESIGN.md](DESIGN.md).

## Chạy ở máy phát triển

Yêu cầu Node.js 22.13+ và PostgreSQL. Máy dùng Nest CLI để **generate** code cần Node 22.22.3+ hoặc 24.15+; bộ khung này được tạo thủ công, không phụ thuộc thao tác generate của CLI.

1. Chạy `npm.cmd install` tại thư mục gốc (PowerShell trên Windows dùng `npm.cmd` nếu `npm.ps1` bị chặn).
2. Sao chép `backend/.env.example` thành `backend/.env`, thay mật khẩu database và chỉnh `PORT` nếu cổng 3000 đã có ứng dụng khác. Không commit `.env`.
3. Chạy `npm.cmd run db:deploy`, rồi `npm.cmd run build:api`.
4. Chạy `npm.cmd run dev:api` để phát triển, hoặc `npm.cmd run start:api` sau khi build.
5. Kiểm tra `/api/v1/health`, `/api/v1/health/ready` và Swagger tại `/api/docs` (chỉ bật ngoài production).

Kiểm thử: `npm.cmd run test:api` cho unit/HTTP test. Test PostgreSQL được bật riêng bằng `RUN_DATABASE_TESTS=1`; chúng tạo fixture có UUID riêng và dọn sau khi chạy. Xem hướng dẫn từng feature bên dưới.
PR và commit lên `main` được GitHub Actions kiểm tra build/test backend tự động; job dùng URL database giả để generate Prisma Client, không kết nối database thật.

## Tài liệu

- [Kiến trúc và quy ước](docs/architecture.md)
- [Phân chia công việc hai người](docs/team-split.md)
- [Database schema](docs/database-schema.md)
- [API checklist v1](b2b_api_checklist_v1_aligned.xlsx)
- [Quy tắc format TypeScript/JavaScript](docs/code-style.md)
- [Tồn kho, phiếu nhập và yêu cầu mua hàng](docs/stock-receipts-sale-requests.md)
- [Báo giá, đơn bán, giữ hàng và giao hàng](docs/quotations-orders-reservations-deliveries.md)

Thay đổi schema bằng Prisma/migration được review. V1 chỉ vận hành một kho; cần cấu hình đúng kho mặc định trước khi làm nghiệp vụ nhập/xuất. Các feature mới dùng schema hiện có, không cần migration mới.
