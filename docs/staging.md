# Chạy staging

Bộ cấu hình này dành cho **một API instance**, một PostgreSQL riêng và reverse proxy HTTPS. Auth rate limit đang lưu trong bộ nhớ process; cần shared rate limiter trước khi tăng nhiều instance. Các thao tác ghi được serialize theo doanh nghiệp để bảo vệ tồn kho/thanh toán; cần đánh giá lại theo tải thực tế trước khi mở rộng.

## Chuẩn bị môi trường

Tạo database staging riêng, tài khoản migration owner và tài khoản runtime không sở hữu schema/table, không phải superuser. Đặt mật khẩu qua secret manager. Sao chép `.env.staging.example` thành `.env.staging.local`; file đích đã bị Git bỏ qua. Không dùng connection local development cho staging. Container dùng hostname DB truy cập được qua mạng, không dùng localhost trừ khi DB cùng container.

Đặt `DATABASE_URL` bằng runtime role, `MIGRATION_DATABASE_URL` bằng owner role. Bật TLS và cấu hình CA phù hợp nhà cung cấp. Đặt `FRONTEND_URL` đúng origin. `TRUST_PROXY_HOPS=1` chỉ dùng khi có đúng một proxy tin cậy và cổng API không truy cập trực tiếp từ Internet; mặc định 0. Proxy phải ghi đè forwarded headers, giới hạn body 6 MB, chuyển tiếp request ID response và xử lý HTTPS/HSTS ở biên.

Sau khi backup và kiểm tra đúng database đích:

```powershell
docker compose --env-file .env.staging.local -f compose.staging.yml build
docker compose --env-file .env.staging.local -f compose.staging.yml run --rm migrate
# Owner chạy runtime-grants.sql qua psql, thay retail_app bằng role đã tạo:
psql -v runtime_role=retail_app -f backend/prisma/runtime-grants.sql
docker compose --env-file .env.staging.local -f compose.staging.yml up -d api
```

`psql` nhận host/user/database qua PGHOST/PGUSER/PGDATABASE và mật khẩu qua PGPASSFILE hoặc cơ chế secret của môi trường. Không đưa password vào dòng lệnh hay tài liệu. Chạy lại grants sau các migration bổ sung bảng; script không cấp quyền mặc định lên bảng tương lai.

Compose chờ migration kết thúc thành công trước khi khởi động API theo [cơ chế depends_on chính thức](https://docs.docker.com/compose/how-tos/startup-order/). Runtime image chạy user node, filesystem chỉ đọc, không chứa `.env` hay dev dependencies. Migration image dùng riêng với quyền owner; không dùng image này làm API runtime. Chưa có registry/host/domain được chỉ định nên cấu hình không đồng nghĩa đã triển khai lên máy chủ thật.

## Kiểm tra sau triển khai

`GET /api/v1/health` kiểm tra process; `GET /api/v1/health/ready` kiểm tra truy cập bảng mới nhất, trả 503 nếu DB/schema không sẵn sàng. Hai route public không trả connection string hoặc lỗi SQL. Readiness không thay thế `prisma migrate status`; chạy `npm.cmd run db:status` với connection owner trước release.

Login bằng doanh nghiệp staging, kiểm tra bốn vai trò, phạm vi hai chi nhánh, JSON/CSV che giá vốn cho sale, thanh toán retry cùng key, tồn kho và audit. Swagger bị tắt khi NODE_ENV=production; FE dùng OpenAPI đã xuất. Log HTTP chỉ ghi method/path/status/thời gian/requestId, không ghi query/body/token. Giám sát tỷ lệ 5xx, p95, pool DB, lock wait và dung lượng audit. Thiết lập cảnh báo từ nền tảng hosting.

Kiểm tra tải đọc, dùng tài khoản staging và token qua biến môi trường:

```powershell
$env:LOAD_BASE_URL = 'https://api-staging.example.com'
$env:LOAD_PATHS = '/api/v1/products,/api/v1/inventory'
$env:LOAD_REQUESTS = '200'
$env:LOAD_CONCURRENCY = '10'
npm.cmd run api:load
```

Đặt LOAD_TOKEN bằng secret của môi trường. Script chỉ gửi GET, báo status/p50/p95/p99/throughput và exit khác 0 nếu có request lỗi. Báo cáo/xuất dữ liệu hiện giới hạn 10.000 bản ghi; lọc khoảng ngày trước khi gọi, không coi đo tải dữ liệu nhỏ là SLA production.

## Backup và phục hồi

Dùng backup tự động/PITR của PostgreSQL hosting cho vận hành. Trước migration, tạo thêm logical snapshot bằng `pg_dump -Fc --file=<backup-path>` qua cấu hình PG* và lưu ngoài server, mã hóa theo cơ chế lưu trữ. Dùng công cụ cùng major version với server. Định kỳ phục hồi vào **database phục hồi riêng trống** bằng `pg_restore --no-owner --no-privileges --exit-on-error --dbname=<restore_database> <backup-path>` rồi kiểm tra migrations, số liệu và readiness; tuyệt đối không dùng database đang chạy làm đích diễn tập. Xem [pg_dump PostgreSQL 18](https://www.postgresql.org/docs/18/app-pgdump.html).

Khi release lỗi, rollback image API chỉ khi schema còn tương thích. Migration có dữ liệu không rollback tự động; dùng forward fix hoặc restore theo kế hoạch phục hồi đã diễn tập. Không dùng prisma migrate reset ở staging/production.

Audit là append-only ở lớp API. `runtime-grants.sql` thu hồi UPDATE/DELETE/TRUNCATE bảng audit và quyền bảng migration của runtime role; owner vẫn có thể quản trị. Trường branchId trong audit là phạm vi của người thao tác; thao tác của quản lý toàn chuỗi có branchId null, target nằm trong snapshot. Snapshot giới hạn 200 phần tử/4.000 ký tự/12 tầng và loại thông tin xác thực; audit chưa có policy archive/retention tự động.
