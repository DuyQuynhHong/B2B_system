# Hệ thống quản lý chuỗi cửa hàng

Backend dùng NestJS + Prisma + PostgreSQL. Mỗi doanh nghiệp quản lý một chuỗi gồm nhiều chi nhánh và kho. Database có 42 bảng nghiệp vụ, hai bảng xác thực và một bảng nhật ký thao tác.

Bốn role mặc định: **Quản lý toàn chuỗi**, **Nhân viên kho**, **Nhân viên sale**, **Kế toán**. Dữ liệu nhân viên được giới hạn theo chi nhánh; Quản lý có phạm vi toàn chuỗi. Quản trị nền tảng dùng cấu hình riêng.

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

- [Backend và kết quả nghiệm thu chuỗi](backend/README.md).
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

`.agents/` được giữ nguyên để thiết kế UI/UX. Frontend hiện chưa có ứng dụng để chạy; phần code B2B cũ đã được dọn. Các file môi trường cục bộ và dependency được Git bỏ qua.

## Kiểm tra style

```powershell
npm.cmd run format
npm.cmd run format:check
```
