# Backend NestJS + Prisma

Backend triển khai Auth/Business và các nhóm chức năng trong blueprint 291 API, cùng hai thao tác platform duyệt/từ chối thanh toán subscription. Xem [danh sách API và cấu trúc xử lý](../docs/api-contracts-v4.md), [Auth/Business](../docs/api-auth-business.md) và [database](../docs/database-schema.md).

Input/output và response type của từng API: [contract đối chiếu v4](../docs/api-contracts-v4.md). Chính sách 4 role, guard và phạm vi dữ liệu: [auth-permissions.md](../docs/auth-permissions.md). Migration mới bổ sung role mặc định; đăng ký doanh nghiệp tạo các role trong cùng transaction.

Mỗi chức năng có module, controller, service, DTO body và DTO query trong `src/modules/<nhóm>/<chức-năng>/`. Controller gọi service trực tiếp; service xử lý transaction. Dependency được inject qua constructor và đăng ký/export rõ ràng trong module. Các phần dùng chung nằm trong `src/common/` và `src/modules/retail/`. Không dùng STT Excel để điều khiển code.

Chạy từ gốc repository: `npm.cmd run db:deploy`, `npm.cmd run build:api`, `npm.cmd run start:api`. Cấu hình `DATABASE_URL` trong `backend/.env`; các biến tùy chọn xem `.env.example`. Guard dùng bearer token dạng opaque và kiểm tra quyền, doanh nghiệp, chi nhánh. Tài khoản platform phải khai báo qua `PLATFORM_ADMIN_USER_IDS`.

Health: `GET /api/v1/health`. Swagger: `/api/docs` ngoài production. Reset mật khẩu hiện dùng file local, chưa gửi email thật. Xuất dữ liệu dùng CSV, bản in hóa đơn dùng HTML; thanh toán subscription được xác nhận thủ công.

Prisma có 42 bảng nghiệp vụ, hai bảng xác thực và một bảng audit. Migration SQL bổ sung các ràng buộc và quyền cho luồng nghiệp vụ; không dùng `db push` thay migration. Kiểm tra style bằng `npm.cmd run format`, `npm.cmd run format:check`; chạy bộ kiểm tra sẵn có bằng `npm.cmd run test:api`.

Hướng dẫn nối FE, contract và request mẫu: [frontend-handoff.md](../docs/frontend-handoff.md). Cấu hình staging, runtime role, readiness và backup: [staging.md](../docs/staging.md). API đã bổ sung lọc giá vốn/lợi nhuận theo quyền và `GET /api/v1/audit-logs`. Migration mới được deploy trước khi chạy API. Đọc danh sách/báo cáo dùng snapshot nhất quán và không lấy advisory lock ghi; thao tác ghi vẫn giữ khóa theo doanh nghiệp.

Chạy bằng Docker trên Windows: [docker-local.md](../docs/docker-local.md). Bản local dùng cổng 3002, có Swagger và dùng PostgreSQL hiện có trên Windows. Runtime image đã build thành công và container được kiểm tra healthy.

Luồng xử lý: controller nhận DTO và kiểm tra quyền → service chức năng mở transaction → Prisma/PostgreSQL → interceptor tạo envelope response. Role Quản lý (`MANAGER`) có phạm vi toàn chuỗi; Nhân viên kho (`WAREHOUSE`), Nhân viên sale (`SALES`) và Kế toán (`ACCOUNTANT`) được phân công chi nhánh. Đăng ký chuỗi tạo tài khoản Quản lý đầu tiên. Quyền giảm giá thủ công thuộc Quản lý, thu tiền POS thuộc sale, hoàn tiền thuộc Quản lý/Kế toán.

Nghiệm thu bộ 4 role ngày 21/11/2026: 76 request HTTP và 64 kiểm tra đối chiếu đều qua. Nhập 20 sản phẩm tại A, chuyển 12 sang B, bán 2 và hoàn 1 tại B; tồn cuối A: 8, B: 11, toàn chuỗi: 19; giá trị tồn 760.000đ, doanh thu sau hoàn 87.500đ, lợi nhuận gộp 47.500đ, quỹ B cuối kỳ 594.500đ và chênh lệch 0đ. Đã kiểm tra gửi lặp, giới hạn chi nhánh và bảo vệ Quản lý cuối cùng. Bản tóm tắt này thay cho log JSON chứa dữ liệu nghiệm thu tạm.

Lượt nghiệm thu sau khi bổ sung quyền dữ liệu/audit đạt 107 request nghiệp vụ và 84 đối chiếu, cùng 120 request tải đọc thành công. Có kiểm tra 10 đơn tranh mua một sản phẩm cuối, quyền runtime, production local và phục hồi backup. Xem [báo cáo hoàn thiện backend](../docs/backend-readiness-2026-11-21.md) để biết số liệu và giới hạn triển khai.
