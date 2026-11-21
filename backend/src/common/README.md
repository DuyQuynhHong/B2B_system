# Helper dùng lại

Thư mục này giữ response interceptor, exception filter, Swagger decorators, phân trang, lỗi HTTP, validation và query thời gian độc lập với database/identity cũ.

Response dữ liệu và phân trang tương thích cấu trúc gợi ý trong blueprint v3. Helper cũ còn hỗ trợ `{ success: true, message }`; cần chốt giữ biến thể này hay thống nhất `{ success: true, data }` trước khi viết API mới.

`businessDate` và query ngày đang dùng múi giờ Việt Nam; cần điều chỉnh nếu Business có múi giờ riêng.

`auth.decorators.ts` khai báo Public, RequirePermissions, RequirePlatformAdmin và CurrentPrincipal. Các guard được đăng ký tập trung trong IdentityModule. `authorization/permissions.ts` chứa permission có kiểu TypeScript và quyền mặc định của 9 role; không có STT Excel hoặc danh sách role hardcode trong từng service. Tenant/branch scope và transaction do lớp nghiệp vụ/repository xử lý. Xem [auth và phân quyền](../../../docs/auth-permissions.md).

`responses/` chứa envelope output, entity response an toàn, cấu trúc lồng nhau và lỗi dùng chung. File `*.response.ts` ở từng module đặt tên output cho từng API và tái sử dụng các cấu trúc này. `ApiData`, `ApiFile`, `ApiErrors` chỉ mô tả Swagger; interceptor tạo envelope JSON thực tế. Xem [contract v4](../../../docs/api-contracts-v4.md).
