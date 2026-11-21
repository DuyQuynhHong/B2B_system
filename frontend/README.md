# B2B System Web

Frontend của B2B System được xây dựng bằng Next.js App Router và TypeScript.

## Chạy ứng dụng

Từ thư mục gốc của repository:

```powershell
npm.cmd install
npm.cmd run dev:web
```

Frontend đọc cấu hình từ `frontend/.env`. Có thể tạo file này từ mẫu:

```powershell
Copy-Item frontend/.env.example frontend/.env
```

Mặc định frontend chạy tại [http://localhost:3000](http://localhost:3000) và kết nối API tới
`http://localhost:8080/api/v1`. Đổi `PORT` trong `frontend/.env` khi cần dùng cổng khác.

## Kiểm tra

```powershell
npm.cmd run build:web
npm.cmd run format:check
```
