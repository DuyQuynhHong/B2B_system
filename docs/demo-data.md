# Bộ dữ liệu demo đồ án B2B

Kịch bản: doanh nghiệp phân phối văn phòng phẩm và vật tư cho doanh nghiệp, trường học, đại lý. Tên doanh nghiệp, liên hệ, mã số thuế có nhãn/prefix demo; email dùng miền `example.test`. Đây là dữ liệu giả lập, không phải thông tin khách hàng hay chứng từ thuế thật. VAT 10% chỉ dùng minh họa phép tính.

Bộ dữ liệu lấy **02/11/2026** làm mốc. Dữ liệu giao dịch trải dài khoảng 6 tháng; bảng giá hiện hành có thời gian hiệu lực bao quanh mốc này. Chạy lại không tự dịch ngày hoặc ghi đè dữ liệu đã chỉnh sửa.

## Quy mô

Tổng cộng **5.323 bản ghi trong 37 bảng nghiệp vụ**, bao gồm các dòng chi tiết:

| Nhóm | Số lượng |
|---|---:|
| Tài khoản / vai trò | 13 / 7 |
| Kho mặc định | 1 |
| Nhóm khách hàng / khách hàng | 4 / 36 |
| Liên hệ / địa chỉ | 73 / 73, mỗi loại gồm 1 bản ghi đã xóa mềm |
| Nhà cung cấp | 12 |
| Danh mục / sản phẩm | 8 / 72 |
| Bảng giá / dòng giá theo bậc số lượng | 10 / 2.100 |
| Chính sách chiết khấu | 14 |
| Đơn nhập / phiếu nhận hàng | 48 / 44 |
| Yêu cầu mua / báo giá / đơn bán | 72 / 60 / 54 |
| Đợt giao / hóa đơn | 54 / 33 |
| Thanh toán / phân bổ | 21 / 15 |
| Yêu cầu trả hàng / kiểm kê | 12 / 10 |
| Yêu cầu phê duyệt | 32 |
| Dòng tồn kho / giữ hàng / giao dịch kho | 72 / 216 / 612 |

Không seed refresh token hoặc token reset mật khẩu; chúng được sinh khi thực sự đăng nhập hoặc yêu cầu reset.

## Chạy và đăng nhập

Từ thư mục gốc:

```powershell
npm.cmd run db:deploy
npm.cmd run db:seed:demo
npm.cmd run start:api:demo
```

`db:seed:demo` build backend và nạp dữ liệu trong một transaction. Script khóa các lần seed đồng thời, giữ dữ liệu cũ, dùng UUID v4 ổn định, không tắt khóa ngoại/check constraint. Nếu bộ demo đã đủ thì chỉ đối soát, không tạo trùng hoặc đặt lại mật khẩu. Nếu bộ demo chỉ còn một phần, script dừng để tránh sửa nhầm dữ liệu.

File **`backend/.env.demo`** được tạo trên máy và đã gitignore:

- `DEMO_SEED_PASSWORD`: mật khẩu ngẫu nhiên dùng chung cho tài khoản demo; không được in ra log hoặc lưu trong Git. Có thể đặt biến môi trường này trước lần seed đầu để tự chọn mật khẩu đáp ứng policy.
- `DEMO_SEED_DATE`: mốc dữ liệu. Giữ nguyên sau lần seed đầu.
- `JWT_SECRET`, `FRONTEND_URL`: chỉ bổ sung cấu hình development còn thiếu để lệnh `start:api:demo` chạy được, không sửa `.env` của bạn.

API có prefix `/api/v1`. Mở Swagger tại `/api/docs` với host/port trong `.env` (mặc định `http://127.0.0.1:3000`). Đăng nhập bằng `POST /api/v1/auth/login`.

| Username | Role | Trạng thái |
|---|---|---|
| `demo.admin` | ADMIN | ACTIVE |
| `demo.manager` | MANAGER | ACTIVE |
| `demo.sales01`, `demo.sales02`, `demo.sales03` | SALES | ACTIVE |
| `demo.purchasing01`, `demo.purchasing02` | PURCHASING | ACTIVE |
| `demo.warehouse01`, `demo.warehouse02` | WAREHOUSE | ACTIVE |
| `demo.delivery01` | DELIVERY | ACTIVE |
| `demo.accountant01` | ACCOUNTANT | ACTIVE |
| `demo.sales.locked` | SALES | LOCKED, phục vụ test từ chối đăng nhập |
| `demo.sales.inactive` | SALES | INACTIVE, phục vụ test từ chối đăng nhập |

Mỗi mật khẩu được băm scrypt với salt riêng. Chạy lại seed không đổi tài khoản/mật khẩu đã có.

## Kịch bản để trình bày

- **Pricing:** khách `DEMO-KH-001` và `DEMO-KH-002` có bảng giá riêng; các nhóm có bảng giá riêng; bảng chung là phương án dự phòng. Thử cùng sản phẩm với số lượng 1, 10, 50 để thấy bậc giá thay đổi. Có chính sách theo nhóm/sản phẩm, phần trăm/số tiền, DRAFT/ACTIVE/INACTIVE/EXPIRED.
- **Nhập hàng:** `DEMO-PN-001` nhận đủ qua 2 phiếu; `DEMO-PN-022` nhận một phần. Có đơn nháp, chờ duyệt, đã duyệt, đã hủy; phiếu nháp/hủy không cộng tồn.
- **Bán hàng:** `DEMO-DH-004` giao một phần; `DEMO-DH-006` hoàn tất và đã thu đủ; `DEMO-DH-009` giao 2 đợt và có hóa đơn VOID được lập lại.
- **Thanh toán/công nợ:** `DEMO-DH-013` có hóa đơn thanh toán một phần; `DEMO-DH-022` có hóa đơn quá hạn; `DEMO-DH-031` có hóa đơn nháp không được tính công nợ. Đơn chưa xuất hóa đơn không được tính vào số dư hóa đơn.
- **Kho:** tồn đầu kỳ được tạo từ phiếu nhận POSTED; giữ hàng ACTIVE khớp `reserved_quantity`; đợt giao, hàng trả nguyên kiện và kiểm kê đã POSTED tạo giao dịch kho. Hàng trả DAMAGED/DEFECTIVE không cộng tồn bán được.
- **CRM/quyền:** mỗi khách có 2 liên hệ và 2 địa chỉ đang dùng, đúng 1 liên hệ chính/địa chỉ mặc định. Có khách/sản phẩm/nhà cung cấp ngừng hoạt động và user khóa/ngừng hoạt động để thử các nhánh từ chối.

Phần giao hàng, thanh toán, trả hàng, kiểm kê được seed trực tiếp vào database để chuẩn bị cho module tương ứng; có dữ liệu không đồng nghĩa mọi API của các module này đã triển khai. API công nợ hiện vẫn trả `503 CUSTOMER_RECEIVABLES_UNAVAILABLE` theo code hiện tại.

## Đối soát

```powershell
npm.cmd run db:check:demo
node --test backend/prisma/demo-data.test.mjs
```

`db:check:demo` đọc lại các bản ghi demo từ PostgreSQL, không ghi dữ liệu, kiểm tra quan hệ khách hàng/chứng từ, snapshot báo giá, tổng tiền/thuế/chiết khấu, số lượng nhận/giao, phân bổ thanh toán, tồn kho và tham chiếu phê duyệt.

Giá trị tham chiếu tại mốc dữ liệu:

- Số dư hóa đơn đã phát hành: **36.593.251,2000**.
- Trong đó quá hạn: **11.854.700,0000**.
- Tổng số đơn vị tồn: **31.708,000**; đang giữ: **703,000**. Đây là tổng kỹ thuật của nhiều đơn vị tính, không phải số lượng hàng cùng một đơn vị.

Không sửa script thành `TRUNCATE`, không bỏ constraint và không chạy script demo trên môi trường production. Sau khi sửa giao dịch để demo, kết quả đối soát có thể thay đổi; kiểm tra nguyên nhân thay vì seed ghi đè.
