# Hệ thống quản lý bán lẻ đa doanh nghiệp

Repository đã reset code FE và nghiệp vụ BE ngày 20/11/2026 để chuyển từ B2B sang SaaS bán lẻ nhiều doanh nghiệp, chi nhánh và kho.

- `.agents/` được giữ nguyên để tiếp tục thiết kế UI/UX.
- `backend/` chỉ giữ khung NestJS, validation, response/lỗi, phân trang, Swagger và health API. Chưa triển khai nghiệp vụ mới, đăng nhập hoặc kết nối database.
- Code frontend cũ đã xóa. Thư mục còn lại có thể chứa dependency và cấu hình môi trường cục bộ được bỏ qua bởi Git; không có ứng dụng FE để chạy.
- [Review mô hình và 291 API](docs/review-huong-moi.md) là tài liệu đối chiếu cho hướng mới.
- Hai file đầu vào được giữ nguyên tại `docs/reference/`; các file trong Downloads không bị sửa.

## Chạy phần backend còn giữ

```powershell
npm.cmd ci
npm.cmd run build:api
npm.cmd run test:api
npm.cmd run start:api
```

Mặc định: `http://127.0.0.1:3000/api/v1/health`; Swagger: `http://127.0.0.1:3000/api/docs` khi không ở production. Các biến tùy chọn nằm trong `backend/.env.example`.

## Kiểm tra style

```powershell
npm.cmd run format
npm.cmd run format:check
```

Quy ước tại [docs/code-style.md](docs/code-style.md).

## Phần đã dọn

Đã xóa tài liệu và Postman B2B cũ, hai checklist Excel B2B ở gốc, `DESIGN.md`, `design-preview/` và script nghiệp vụ cũ trong `tools/` theo xác nhận của người dùng. Giữ `docs/code-style.md`, bản review mới, hai file nguồn trong `docs/reference/` và `tools/inspect_vpp.py` để đọc mô hình Visual Paradigm.

Các file code đã xóa có thể khôi phục từ Git commit `93caf4f`. Không reset Git, không tạo commit mới và không thay đổi dữ liệu database bên ngoài repository.
