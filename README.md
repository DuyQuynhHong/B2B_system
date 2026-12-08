# DH Kiot

DH Kiot là hệ thống quản lý bán lẻ theo chuỗi. Mỗi doanh nghiệp quản lý nhiều chi nhánh và kho. Frontend dùng Next.js và backend dùng NestJS, Prisma, PostgreSQL.

Năm vai trò mặc định gồm **Quản lý toàn chuỗi**, **Quản lý chi nhánh**, **Quản lý kho**, **Nhân viên bán hàng** và **Nhân viên kho**. Nhân viên và quản lý địa điểm làm việc trong phạm vi được phân công. Quản trị nền tảng dùng cấu hình riêng.

## Chạy backend

```powershell
npm.cmd ci
npm.cmd run db:deploy
npm.cmd run build:api
npm.cmd run test:api
npm.cmd run start:api
```

Cấu hình kết nối trong `backend/.env`, tham khảo `backend/.env.example`. Health mặc định: `http://127.0.0.1:3000/api/v1/health`. Swagger: `http://127.0.0.1:3000/api/docs` ngoài production.

## Tài liệu hiện tại

- [Chạy frontend DH Kiot](frontend/README.md).
- [Backend và kết quả nghiệm thu chuỗi](backend/README.md).
- [AI Service Python và pgvector](ai-service/README.md).
- [Database, ràng buộc và migration](docs/database-schema.md).
- [Auth/Business](docs/api-auth-business.md).
- [Input/output từng API](docs/api-contracts-v4.md).
- [Role, permission và phạm vi dữ liệu](docs/auth-permissions.md).
- [Quy ước code](docs/code-style.md).
- [Bàn giao tích hợp FE và dữ liệu demo](docs/frontend-handoff.md).
- [Cấu hình staging và phục hồi](docs/staging.md).
- [Chạy backend bằng Docker local](docs/docker-local.md).
- [Kết quả nghiệm thu backend ngày 21/11/2026](docs/backend-readiness-2026-11-21.md).

`docs/reference/` giữ nguyên diagram và các blueprint gốc, kể cả các phiên bản trước để đối chiếu. [Review ban đầu](docs/review-huong-moi.md) là tài liệu lịch sử thiết kế; trạng thái hiện tại nằm trong các tài liệu ở trên. Các file trong Downloads không bị sửa.

`.agents/` chứa hướng dẫn thiết kế UI/UX. Git bỏ qua các tệp môi trường cục bộ và thư mục dependency.

## Kiểm tra style

```powershell
npm.cmd run format
npm.cmd run format:check
```
