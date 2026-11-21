# Chạy backend bằng Docker trên Windows

Docker Desktop phải báo Engine running; `docker version` phải hiện cả Client và Server.
Chạy các lệnh dưới đây tại gốc repository. API container dùng PostgreSQL đang chạy trên Windows;
không tạo database khác và không chuyển database vào Docker.

## Cấu hình lần đầu

Tạo `.env.docker.local` ở gốc, đối chiếu các giá trị kết nối trong `backend/.env`:

```dotenv
DATABASE_URL=postgresql://USER:PASSWORD@host.docker.internal:5432/b2b_system?schema=public
MIGRATION_DATABASE_URL=postgresql://USER:PASSWORD@host.docker.internal:5432/b2b_system?schema=public
FRONTEND_URL=http://localhost:3001
API_PORT=3002
DATABASE_POOL_SIZE=5
TRUST_PROXY_HOPS=0
PLATFORM_ADMIN_USER_IDS=
```

Thay USER/PASSWORD bằng cấu hình local thật, giữ cách encode password của URL gốc.
Nếu file đã được tạo thì dùng lại, không ghi đè thông tin đang có. File này đã bị Git bỏ qua và bị
loại khỏi Docker build context. Không dùng tài khoản database local này cho server thật; cấu hình
staging có tài khoản migration/runtime riêng trong [staging.md](staging.md).

`host.docker.internal` trỏ từ container tới máy Windows theo
[hướng dẫn Docker Desktop](https://docs.docker.com/desktop/features/networking/#i-want-to-connect-from-a-container-to-a-service-on-the-host).
`localhost` bên trong container trỏ tới chính container. PostgreSQL Windows cần đang hoạt động và
chấp nhận kết nối từ Docker Desktop.

## Khởi động và kiểm tra

```powershell
docker compose --env-file .env.docker.local -f compose.staging.yml -f compose.local.yml up -d --build
docker compose --env-file .env.docker.local -f compose.staging.yml -f compose.local.yml ps -a
```

Service migrate phải kết thúc với exit code 0; service api phải báo healthy. Migration chỉ áp dụng
các migration chưa chạy, không reset database. Bản local dùng development để mở Swagger; email reset
password vẫn tắt. Khi sửa source, chạy lại lệnh `up -d --build`; container không tự theo dõi code.

- API: http://localhost:3002/api/v1
- Swagger: http://localhost:3002/api/docs
- Readiness: http://localhost:3002/api/v1/health/ready

## Xem log và dừng

```powershell
docker compose --env-file .env.docker.local -f compose.staging.yml -f compose.local.yml logs --tail 100 api
docker compose --env-file .env.docker.local -f compose.staging.yml -f compose.local.yml down
```

Lệnh down chỉ dừng/xóa container và network của project retail-local. PostgreSQL trên Windows vẫn
chạy. Khi có server thật, dùng cấu hình staging, PostgreSQL và domain của server theo tài liệu triển
khai; không dùng host.docker.internal để kết nối database trên máy cá nhân từ server.
