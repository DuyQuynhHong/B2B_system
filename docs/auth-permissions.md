# Auth, guard và quyền API

Mọi API mặc định đi qua AuthGuard: kiểm tra bearer token, phiên còn hạn/chưa thu hồi, tài khoản/doanh nghiệp/role đang hoạt động, rồi kiểm tra đủ các permission khai báo bằng `@RequirePermissions`. Quyền ở class và method được cộng lại. Chỉ các route gắn `@Public()` được bỏ qua xác thực; refresh và reset vẫn tự kiểm tra credential riêng. Token hiện là opaque token có hash trong database, không phải JWT.

`common/auth.decorators.ts` chứa decorator dùng chung. `common/authorization/permissions.ts` là danh mục permission có kiểu TypeScript và quyền mặc định của role. Controller khai báo permission; role tùy chỉnh của doanh nghiệp cũng dùng cơ chế này, không bị chặn chỉ vì tên role khác các role mặc định.

| Role | Phạm vi mặc định |
| --- | --- |
| OWNER | Toàn doanh nghiệp, toàn quyền nghiệp vụ; bảo vệ chủ sở hữu cuối cùng |
| ADMIN | Quản trị nghiệp vụ và nhân sự; không được cấp hoặc quản lý OWNER |
| MANAGER | Quản lý vận hành tại chi nhánh được phân công; không quản trị role, gói thuê bao hoặc cấu hình toàn doanh nghiệp |
| WAREHOUSE | Tồn kho, chuyển kho, kiểm kê, nhận nhập/nhận hoàn; không thu/hoàn tiền |
| PURCHASING | Nhà cung cấp và lập/xác nhận đơn nhập; kho phụ trách hoàn tất nhận hàng |
| SALES | Khách hàng, đơn bán, hóa đơn và lập phiếu hoàn; không duyệt hoàn tiền |
| CASHIER | POS, thu tiền và chốt tiền chi nhánh; không tự duyệt hoàn tiền |
| ACCOUNTANT | Thanh toán, sổ quỹ, hóa đơn, hoàn tiền và báo cáo trong phạm vi chi nhánh |
| DELIVERY | Chỉ các lượt giao được phân công: xem, bắt đầu, hoàn thành, báo lỗi |

OWNER phải có phạm vi toàn doanh nghiệp. MANAGER và các role nhân viên mặc định bắt buộc có `branchId`. Role tùy chỉnh có thể thuộc một chi nhánh hoặc toàn doanh nghiệp theo cấu hình; permission vẫn được kiểm tra. Role và permission được đọc lại từ database trên mỗi request, không tin role từ body/query hoặc thông tin cũ trong token.

PlatformAccessGuard bảo vệ controller quản trị nền tảng bằng `@RequirePlatformAdmin()`, sau khi AuthGuard xác thực. PLATFORM_ADMIN không phải role doanh nghiệp có thể tự tạo: tài khoản phải nằm trong `PLATFORM_ADMIN_USER_IDS`. Service platform vẫn kiểm tra lại quyền nền tảng khi gọi trực tiếp.

Repository áp dụng `businessId` và phạm vi chi nhánh từ principal. Nhân viên giao hàng còn bị giới hạn `assignedTo` của Delivery. Thay role, chuyển chi nhánh hoặc reset mật khẩu thu hồi phiên liên quan. Không cho cấp role có permission vượt quyền của người cấp; chỉ OWNER được cấp và quản lý OWNER.

API đổi role nhận `roleId` bắt buộc và `branchId` tùy chọn để đổi role/phạm vi trong cùng transaction. Cấp OWNER tự đặt phạm vi toàn doanh nghiệp; chuyển sang role nhân viên phải có chi nhánh. API cập nhật thông tin user thông thường không nhận roleId/branchId để tránh đi vòng qua kiểm tra đổi quyền.

Đăng ký doanh nghiệp tạo 9 role mặc định trong cùng transaction. Migration `20261121000000_default_roles` thêm role còn thiếu cho doanh nghiệp hiện có, không đổi role tùy chỉnh trùng mã. Các role hệ thống không sửa trực tiếp qua API; có thể tạo role tùy chỉnh và cấp các permission được phép.

Ma trận từng API, input và output: [api-contracts-v4.md](api-contracts-v4.md).
