# Nối frontend với backend thật

## Các bước

1. Xác định toàn bộ luồng đang dùng `useMockApiQuery`, `useMockApiMutation` hoặc `NEXT_PUBLIC_MOCK_API_URL`.
2. Đối chiếu từng resource với controller backend dưới prefix `/api/v1`.
3. Chuyển auth, workspace, dashboard, reports, cashbook và users sang `apiClient` dùng `NEXT_PUBLIC_API_URL`.
4. Xóa lớp gọi mock và biến môi trường mock khỏi frontend.
5. Thêm script workspace để chạy frontend bằng Next.js.
6. Chạy format, typecheck và build.

## Mapping đã nối

| Frontend | Backend |
| --- | --- |
| Auth | `/api/v1/auth/*` |
| Dashboard | `GET /api/v1/dashboard/overview` |
| Reports | `GET /api/v1/reports/sales` |
| Cashflow | `GET /api/v1/cashbook/summary` |
| Staffs | `GET /api/v1/users` |
| Products | `GET/POST/PATCH /api/v1/products` |
| Suppliers | `GET/POST/PATCH /api/v1/suppliers` |
| Purchases | `GET/POST/PATCH /api/v1/purchases` |
| Orders | `GET/POST/PATCH /api/v1/orders` |
| Deliveries | `GET/POST/PATCH /api/v1/deliveries` |
| Inventory | `GET /api/v1/inventory` |

## Chạy frontend

```powershell
npm.cmd install
npm.cmd run dev:web
```

Frontend cần `frontend/.env`:

```env
NEXT_PUBLIC_API_URL=http://localhost:8080/api/v1
NEXT_PUBLIC_API_TIMEOUT_MS=10000
PORT=3000
```
