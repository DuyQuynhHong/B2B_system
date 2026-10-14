# Kiến trúc backend v1

## Monorepo

```text
package.json                 npm workspaces + một package-lock ở gốc
backend/                     @b2b/api — NestJS, Prisma, PostgreSQL
  prisma/                    Schema và migration (nguồn sự thật của database)
  src/config/                Kiểm tra môi trường
  src/database/              PrismaModule / PrismaService
  src/common/                Quy ước HTTP chung
  src/health/                Endpoint mẫu và test mẫu
  src/modules/               Các bounded context rỗng để nhóm triển khai
frontend/                    @b2b/web — chỉ giữ chỗ, chưa chọn framework
```

Giữ `backend/` thay vì di chuyển dữ liệu Prisma sang thư mục khác. `generated/`, `dist/`, `dist-test/`, `node_modules/` và `.env` không được commit. Không tạo package `shared` khi chưa có mã thực sự được cả hai ứng dụng dùng; tránh chia sẻ trực tiếp Prisma models với frontend.

## Quy ước viết tính năng

Mỗi nhóm nghiệp vụ thêm controller, DTO, service và test bên trong module của mình. Ví dụ `src/modules/sales/quotations/` có `quotations.controller.ts`, `quotations.service.ts`, `dto/` và các file `*.test.ts`. Controller xử lý HTTP/role/DTO; service giữ state machine và transaction; Prisma chỉ được gọi ở service hoặc lớp lưu trữ rõ ràng. Không đưa business logic vào controller.

- Prefix API là `/api/v1`; controller trả **dữ liệu thuần**, interceptor bọc `{ success: true, data }`. Không tự bọc lần thứ hai. Endpoint tải file/204 cần cơ chế bỏ qua interceptor riêng trước khi triển khai.
- Lỗi nghiệp vụ dùng `HttpException` với `code` trong response object; filter chuẩn hóa ErrorResponse. Không đưa SQL lỗi, stack trace hay mật khẩu vào response.
- Dùng DTO class với `class-validator`, `class-transformer` và Swagger decorators. ValidationPipe đang bật `transform`, `whitelist`, `forbidNonWhitelisted`, nhưng **không** bật chuyển kiểu ngầm; các query/path number phải khai báo chuyển kiểu rõ.
- Tiền và số lượng lấy từ PostgreSQL `numeric`/Prisma `Decimal`, tính bằng Decimal, trả chuỗi. Không dùng `number` JavaScript để cộng tiền.
- Luồng kho, giữ hàng, giao hàng, hóa đơn, thanh toán và phê duyệt cần Prisma transaction. Mọi truy vấn trong transaction phải dùng cùng transaction client. Khóa/điều kiện cập nhật phải chống gọi lặp và xử lý đồng thời.
- Migration mới phải được thêm cùng thay đổi `schema.prisma` và tài liệu; không sửa migration đã chạy. Mỗi PR thay đổi schema cần người còn lại review.
- Role là enum cố định trong `users.role`; `GET /roles` trả danh sách enum, không có endpoint tạo/sửa role. Identity sở hữu refresh-token lifecycle; bảng `refresh_tokens` lưu hash, không lưu token gốc.
- Catalog đã có guard fail-closed ở cấp controller. Khi triển khai Identity, guard xác thực toàn cục phải xác minh access token, đọc trạng thái user hiện tại và gắn `request.user = { id, role, status }` trước khi vào Catalog; không tin role/status chỉ lấy từ request body/header hoặc JWT cũ. `GET` cần user `ACTIVE`; các thao tác tạo/sửa cần `MANAGER` hoặc `ADMIN`.
- Endpoint danh sách trả `PaginatedResult`, interceptor chung chuyển thành `{ success:true, data:[...], meta:{page,limit,total,totalPages} }`. Các controller còn lại vẫn trả dữ liệu thuần như trước.
- Tất cả API mới phải có DTO, quyền truy cập, Swagger và test ít nhất cho happy path, sai trạng thái, sai quyền và trường hợp gọi lặp. Checklist API v1 là hợp đồng; khác biệt cần sửa checklist trong cùng PR.

Các module hiện là **khung rỗng**. Không được hiểu việc import module trong `AppModule` là tính năng hoặc phân quyền đã tồn tại. Swagger chỉ bật ngoài production; auth/role guard phải được triển khai trước khi mở các API nghiệp vụ.
