# Auth, guard và quyền API

Mọi API mặc định đi qua AuthGuard: kiểm tra bearer token, phiên còn hạn/chưa thu hồi, tài khoản/doanh nghiệp/role đang hoạt động, rồi kiểm tra đủ các permission khai báo bằng `@RequirePermissions`. Quyền ở class và method được cộng lại. Chỉ các route gắn `@Public()` được bỏ qua xác thực; refresh và reset vẫn tự kiểm tra credential riêng. Token hiện là opaque token có hash trong database, không phải JWT.

`common/auth.decorators.ts` chứa decorator dùng chung. `common/authorization/permissions.ts` là danh mục permission có kiểu TypeScript và quyền mặc định của role. Controller khai báo permission; role tùy chỉnh của doanh nghiệp cũng dùng cơ chế này, không bị chặn chỉ vì tên role khác các role mặc định.

| Role | Phạm vi mặc định |
| --- | --- |
| MANAGER — Quản lý | Toàn chuỗi, toàn quyền nghiệp vụ; bảo vệ quản lý cuối cùng |
| WAREHOUSE — Nhân viên kho | Nhà cung cấp, mua/nhập hàng, tồn kho, chuyển kho, kiểm kê, nhận hoàn và giao hàng tại chi nhánh; không thu/hoàn tiền |
| SALES — Nhân viên sale | Khách hàng, đơn bán, POS, thu tiền, hóa đơn, lập phiếu hoàn và chốt tiền; không duyệt hoàn tiền hoặc tự giảm giá thủ công |
| ACCOUNTANT — Kế toán | Thanh toán, sổ quỹ, hóa đơn, hoàn tiền và báo cáo trong phạm vi chi nhánh |

MANAGER có phạm vi toàn chuỗi và `branchId = null`. Ba role nhân viên mặc định bắt buộc có `branchId`. Role tùy chỉnh có thể thuộc một chi nhánh hoặc toàn doanh nghiệp theo cấu hình; permission vẫn được kiểm tra. Role và permission được đọc lại từ database trên mỗi request, không tin role từ body/query hoặc thông tin cũ trong token.

PlatformAccessGuard bảo vệ controller quản trị nền tảng bằng `@RequirePlatformAdmin()`, sau khi AuthGuard xác thực. PLATFORM_ADMIN không phải role doanh nghiệp có thể tự tạo: tài khoản phải nằm trong `PLATFORM_ADMIN_USER_IDS`. Service platform vẫn kiểm tra lại quyền nền tảng khi gọi trực tiếp.

Repository áp dụng `businessId` và phạm vi chi nhánh từ principal. Nhân viên kho quản lý giao hàng trong chi nhánh. Thay role, chuyển chi nhánh hoặc reset mật khẩu thu hồi phiên liên quan. Không cho cấp role có permission vượt quyền của người cấp; chỉ MANAGER được cấp và quản lý MANAGER. Không thể vô hiệu hóa hoặc đổi role của quản lý hoạt động cuối cùng.

API đổi role nhận `roleId` bắt buộc và `branchId` tùy chọn để đổi role/phạm vi trong cùng transaction. Cấp MANAGER tự đặt phạm vi toàn chuỗi; chuyển sang role nhân viên phải có chi nhánh. API cập nhật thông tin user thông thường không nhận roleId/branchId để tránh đi vòng qua kiểm tra đổi quyền.

Đăng ký doanh nghiệp tạo 4 role mặc định trong cùng transaction và cấp tài khoản đầu tiên vào MANAGER. Migration `20261121010000_four_business_roles` chuyển OWNER/ADMIN → MANAGER, CASHIER → SALES, PURCHASING/DELIVERY → WAREHOUSE; bỏ phạm vi chi nhánh của MANAGER và thu hồi phiên cũ để đăng nhập theo quyền mới. Các migration trước vẫn được giữ như lịch sử database. Role hệ thống không sửa trực tiếp qua API; API role tùy chỉnh vẫn được giữ cho nhu cầu mở rộng.

Ma trận từng API, input và output: [api-contracts-v4.md](api-contracts-v4.md).

## Quyền dữ liệu và audit

`DataVisibilityService` được inject vào interceptor global và CSV export. `data.cost.read` cho phép nhận purchasePrice/averageCost/unitCost/costPrice/stockValue/salesCost/recoveredCost; `data.profit.read` cho phép nhận các trường lợi nhuận. Không đủ quyền thì bỏ hẳn field/cột, kể cả dữ liệu lồng nhau. Quản lý và Kế toán có cả hai; kho chỉ có quyền cost; sale không có quyền nào. API báo cáo lợi nhuận yêu cầu đồng thời `reports.profit` và `data.profit.read`. Hash xác thực luôn bị loại.

`audit.read` mặc định thuộc MANAGER. Nhật ký ghi trong transaction của từng thao tác ghi, có action theo tên chức năng, actor, resource, input đã lọc và snapshot trước/sau. Auth đăng ký/đăng nhập/đăng xuất/đổi hoặc reset mật khẩu và cập nhật doanh nghiệp cũng được ghi; password/token không được lưu trong snapshot. HTTP request ID dùng AsyncLocalStorage và trả ở header `X-Request-Id`. Cấu hình runtime có hướng dẫn trong [staging.md](staging.md).
