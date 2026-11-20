# Helper dùng lại

Thư mục này giữ response interceptor, exception filter, Swagger decorators, phân trang, lỗi HTTP, validation và query thời gian độc lập với database/identity cũ.

Response dữ liệu và phân trang tương thích cấu trúc gợi ý trong blueprint v3. Helper cũ còn hỗ trợ `{ success: true, message }`; cần chốt giữ biến thể này hay thống nhất `{ success: true, data }` trước khi viết API mới.

`businessDate` và query ngày đang dùng múi giờ Việt Nam; cần điều chỉnh nếu Business có múi giờ riêng. Những helper này không thực hiện phân quyền, kiểm tra tenant hoặc xử lý transaction.
