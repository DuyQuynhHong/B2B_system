# Auth, guard và quyền API

Mọi API mặc định đi qua AuthGuard: kiểm tra bearer token, phiên còn hạn/chưa thu hồi, tài khoản/doanh nghiệp/role đang hoạt động, rồi kiểm tra đủ các permission khai báo bằng `@RequirePermissions`. Quyền ở class và method được cộng lại. Chỉ các route gắn `@Public()` được bỏ qua xác thực; refresh và reset vẫn tự kiểm tra credential riêng. Token hiện là opaque token có hash trong database, không phải JWT.

`common/auth.decorators.ts` chứa decorator dùng chung. `common/authorization/permissions.ts` là danh mục permission có kiểu TypeScript và quyền mặc định của role. Controller khai báo permission; role tùy chỉnh của doanh nghiệp cũng dùng cơ chế này, không bị chặn chỉ vì tên role khác các role mặc định.

| Role | Phạm vi mặc định |
| --- | --- |
| MANAGER — Quản lý | Toàn chuỗi, toàn quyền nghiệp vụ; bảo vệ quản lý cuối cùng |
| BRANCH_MANAGER — Quản lý chi nhánh | Đơn hàng, POS, nhân viên và tồn kho của chi nhánh được quản lý |
| WAREHOUSE_MANAGER — Quản lý kho | Nhập hàng, chuyển kho và kiểm kê tại kho được quản lý |
| WAREHOUSE — Nhân viên kho | Nghiệp vụ tồn kho, nhập hàng và chuyển kho tại địa điểm phân công |
| SALES — Nhân viên bán hàng | Khách hàng, đơn bán, POS, thu tiền, hóa đơn, lập phiếu hoàn và chốt tiền ở chi nhánh được phân công |

MANAGER có phạm vi toàn chuỗi và `branchId = null`. Các vai trò còn lại được giới hạn theo chi nhánh hoặc kho được giao. Vai trò tùy chỉnh dùng phạm vi đã cấu hình trên tài khoản. Backend đọc vai trò và quyền hiện hành từ database khi xử lý request.

PlatformAccessGuard bảo vệ controller quản trị nền tảng bằng `@RequirePlatformAdmin()`, sau khi AuthGuard xác thực. PLATFORM_ADMIN không phải role doanh nghiệp có thể tự tạo: tài khoản phải nằm trong `PLATFORM_ADMIN_USER_IDS`. Service platform vẫn kiểm tra lại quyền nền tảng khi gọi trực tiếp.

Repository áp dụng `businessId` và phạm vi chi nhánh từ principal. Nhân viên kho quản lý giao hàng trong chi nhánh. Thay role, chuyển chi nhánh hoặc reset mật khẩu thu hồi phiên liên quan. Không cho cấp role có permission vượt quyền của người cấp; chỉ MANAGER được cấp và quản lý MANAGER. Không thể vô hiệu hóa hoặc đổi role của quản lý hoạt động cuối cùng.

API đổi role nhận `roleId` bắt buộc và `branchId` tùy chọn để đổi role/phạm vi trong cùng transaction. Cấp MANAGER tự đặt phạm vi toàn chuỗi; chuyển sang role nhân viên phải có chi nhánh. API cập nhật thông tin user thông thường không nhận roleId/branchId để tránh đi vòng qua kiểm tra đổi quyền.

Đăng ký doanh nghiệp tạo năm vai trò mặc định trong cùng transaction và cấp vai trò MANAGER cho tài khoản đầu tiên. Migration `20261205180000_remove_accountant_role` bỏ vai trò hệ thống Kế toán, cập nhật vai trò dự phòng dùng khi bàn giao quản lý và thu hồi phiên cũ của tài khoản từng trực tiếp giữ vai trò Kế toán. Tài khoản đang hoạt động được tạm ngừng để quản lý chọn quyền phù hợp rồi kích hoạt lại.

Ma trận từng API, input và output: [api-contracts-v4.md](api-contracts-v4.md).

## Quyền dữ liệu và audit

`DataVisibilityService` lọc các trường giá vốn và lợi nhuận trong JSON và CSV theo `data.cost.read` và `data.profit.read`. Mặc định, quản lý toàn chuỗi có cả hai quyền. Quản lý địa điểm và nhân viên kho có quyền xem giá vốn. API báo cáo lợi nhuận yêu cầu đồng thời `reports.profit` và `data.profit.read`. Hash xác thực luôn được loại khỏi dữ liệu trả về.

`audit.read` mặc định thuộc MANAGER. Nhật ký ghi trong transaction của từng thao tác ghi, có action theo tên chức năng, actor, resource, input đã lọc và snapshot trước/sau. Auth đăng ký/đăng nhập/đăng xuất/đổi hoặc reset mật khẩu và cập nhật doanh nghiệp cũng được ghi; password/token không được lưu trong snapshot. HTTP request ID dùng AsyncLocalStorage và trả ở header `X-Request-Id`. Cấu hình runtime có hướng dẫn trong [staging.md](staging.md).
