# Thành phần dùng chung cho API

`main.ts` đăng ký `ValidationPipe`, `ApiExceptionFilter` và `ApiResponseInterceptor` cho toàn ứng dụng. Controller không cần đăng ký lại chúng hoặc tự bọc response.

- `http-errors.ts`: tạo HTTP exception có `code` và `message`. Dùng helper phù hợp như `notFound`, `conflict`, hoặc `httpError` khi module có bảng mã lỗi riêng.
- `api-messages.ts`: chỉ chứa message chung về xác thực, phân quyền, validation và lỗi hệ thống. Message nghiệp vụ ở module sở hữu nghiệp vụ đó; không cần gom mọi chuỗi vào `common`.
- `api-exception.filter.ts`: thống nhất lỗi thành `{ success: false, statusCode, code, message }`; lỗi validation có thêm `details`. Lỗi không được xử lý trả 500 với message an toàn và được ghi log.
- `api-response.interceptor.ts`: trả `{ success: true, data }`; `PaginatedResult` có thêm `meta`; kết quả chỉ chứa `message` trả `{ success: true, message }`.
- `paginated-result.ts`: `paginate` tạo kết quả phân trang cho interceptor.
- `prisma-errors.ts`: nhận diện lỗi Prisma thật và đọc constraint từ metadata Prisma/PostgreSQL adapter. Service hoặc repository chỉ chuyển các lỗi database đã biết sang lỗi nghiệp vụ; lỗi lạ phải được throw tiếp. Không dùng một message chung để che mọi lỗi database.
- `api-response.decorators.ts`: `ApiData` và `ApiMessage` mô tả envelope trong Swagger. Đây là tài liệu, không thay đổi response hay HTTP status; POST thực hiện tác vụ trả 200 vẫn cần `@HttpCode(200)`, POST tạo tài nguyên trả 201.
- `auth.guard.ts`: kiểm tra access token, phiên hiện tại và trạng thái tài khoản trước khi gắn user vào request. Role guard kiểm tra quyền sau bước này.

DTO dùng validator để báo lỗi đầu vào. Chỉ thêm catch trong service/repository khi cần chuyển lỗi cụ thể hoặc dọn dẹp tài nguyên. Lỗi cấu hình lúc khởi động dùng `Error` thông thường vì không thuộc HTTP request.

API công nợ hiện chưa triển khai xong phần tính số dư: khách hàng tồn tại nhận `503 CUSTOMER_RECEIVABLES_UNAVAILABLE`, khách hàng không tồn tại nhận `404 CUSTOMER_NOT_FOUND`. Cần hoàn thiện sau khi tích hợp Payment; không trả số liệu giả hoặc coi như không có công nợ.

`request-validation.ts` dùng chung pagination, ngày lịch và số lượng decimal cho các feature mới. `ApiData(model, { array: true })` mô tả mảng không phân trang; `{ list: true }` mô tả danh sách có `meta`. `isPrismaTransactionConflict` nhận diện cả P2034 và lỗi raw SQL P2010 mang SQLSTATE 40001/40P01 để service trả 409 đúng ngữ cảnh.

`businessDate` xác định ngày nghiệp vụ Việt Nam; `IsTimestamp` yêu cầu timestamp có giây và timezone rõ ràng. Với danh sách dòng chứng từ, dùng `IsObject({ each: true })` cùng `ValidateNested` để không cho mảng lồng nhau vượt validation. Các luồng bán/giao mới dùng `database/prisma-write.service.ts` để thực thi transaction và chuyển các lỗi Prisma đã biết sang HTTP exception chung.
