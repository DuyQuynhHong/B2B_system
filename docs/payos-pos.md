# Thanh toán payOS tại quầy

Điền `PAYOS_CLIENT_ID`, `PAYOS_API_KEY` và `PAYOS_CHECKSUM_KEY` trong `backend/.env`. Lấy cả ba giá trị từ cùng một kênh thanh toán payOS dành riêng cho doanh nghiệp và giữ khóa ở backend.

Khi cấu hình lần đầu, hệ thống lưu liên kết với doanh nghiệp duy nhất trong database. Nếu database đã có giao dịch QR payOS của đúng một doanh nghiệp, migration giữ liên kết với doanh nghiệp đó.

Các điểm bán thuộc cùng tổ chức đứng tên payOS có thể dùng chung kênh qua danh sách `pos_payos_merchant`. Mỗi dòng cho phép một doanh nghiệp iKiot dùng kênh. Quản trị viên thêm riêng các doanh nghiệp đã xác nhận. Đơn hàng, quyền truy cập, tồn kho và hóa đơn vẫn theo từng doanh nghiệp và kho xuất. Các doanh nghiệp mới cần được thêm vào danh sách.

Áp dụng migration bằng `npm run db:deploy` rồi khởi động lại API. Đăng ký URL HTTPS công khai của API kèm đường dẫn `/api/v1/pos/payos/webhook` trong trang quản trị payOS. `FRONTEND_URL` hiện có xác định trang quay về.

Mỗi lần tạo QR giữ hàng trong 10 phút. API dùng chung mã giao dịch khi gửi lại yêu cầu và xác minh trạng thái với payOS trước khi ghi thanh toán, trừ tồn và xuất hóa đơn. Nếu thu được một phần hoặc sai số tiền, luồng hiển thị trạng thái cần đối soát và giữ giao dịch để kiểm tra. Mã đã hết hạn hoặc bị hủy được giải phóng tồn sau khi xác nhận chưa nhận tiền.

Màn hình bán tại quầy theo dõi từng đơn qua WebSocket tại `/api/v1/pos/payos/socket`. Reverse proxy trước frontend cần chuyển tiếp WebSocket Upgrade trên đường dẫn này. Khi kết nối hoặc kết nối lại, tab đọc trạng thái một lần để đồng bộ. Khi nhận thông báo cập nhật, tab đọc API trạng thái để lấy hóa đơn. Nút **Kiểm tra** vẫn dùng được khi kết nối realtime gián đoạn.
