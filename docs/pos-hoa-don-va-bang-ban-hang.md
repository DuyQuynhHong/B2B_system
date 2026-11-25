# POS, hóa đơn và bảng bán hàng

## Các bước xử lý

- [x] Hoàn thiện thanh toán POS. API xác nhận tổng tiền, ghi nhận tiền mặt, xuất kho và lập hóa đơn trong cùng giao dịch. Trong lúc chờ, POS hiển thị toast xám có vòng xoay. Khi giao dịch thành công, toast xanh xuất hiện cùng bản xem trước hóa đơn và nút in F8.
- [x] Tự điền tiền khách đưa bằng số tiền cần trả. Thu ngân vẫn có thể nhập tiền thực nhận và dùng F4 để quay về chế độ tự điền. Khách bỏ trống được ghi trên hóa đơn với mã `KH_VANGLAI`.
- [x] Tách tồn tại chi nhánh và tồn toàn hệ thống. POS tiếp tục so số lượng mua với tồn khả dụng tại kho xuất, sau khi trừ số lượng đã giữ chỗ. Hai vùng POS kéo giãn được và khu mua nhanh tự xuống hàng khi vùng giỏ thu hẹp.
- [x] Dùng chung ô nhập tiền có dấu chấm phân nhóm nghìn và dấu phẩy thập phân. Giá trị lưu và gửi API vẫn dùng chuỗi số chuẩn. Áp dụng cho sản phẩm, combo, nhập hàng, công nợ nhà cung cấp, thu chi, két tiền, đơn hàng, POS, khuyến mãi và bộ lọc chi tiêu.
- [x] Trả số sản phẩm theo từng combo ngay từ API danh sách. Cho tên combo dài xuống hàng và giữ thanh cuộn ngang khi thiếu chiều rộng.
- [x] Bổ sung số điện thoại người tạo đơn nhập khi tài khoản có dữ liệu. Trong chi tiết, lấy tên và thời gian xác nhận, nhận hàng từ nhật ký giao dịch khi có.
- [x] Dùng chung khung bảng cho đơn hàng, hóa đơn và hoàn hàng. Trạng thái tải và bảng rỗng nằm dưới tiêu đề. Hàng hoàn hiển thị mã đơn gốc và tổng số lượng thực tế.
- [x] Bổ sung lọc hóa đơn theo giao tận nơi, lấy tại cửa hàng và mang về. API danh sách trả thông tin người bán và thanh toán. Chi tiết có hai thẻ, gồm danh sách sản phẩm và thông tin khách hàng, người bán, thanh toán. Migration bổ sung hóa đơn còn thiếu cho các đơn đã xác nhận và chuẩn hóa hóa đơn POS cũ.
- [x] Chạy định dạng và build frontend/backend. Áp dụng migration trên PostgreSQL local, chạy 32 kiểm thử API và 34 kiểm thử tích hợp. Kiểm tra bản build trên Edge với dữ liệu giả lập cho thao tác kéo vùng POS, ô tiền, toast, hóa đơn khách vãng lai và trạng thái bảng hóa đơn rỗng.

## Kịch bản kiểm tra

1. Chọn một chi nhánh, thêm sản phẩm còn hàng và đối chiếu tồn chi nhánh với tồn tổng. Tăng số lượng vượt tồn khả dụng của kho bán để kiểm tra thông báo lỗi.
2. Đổi đơn giá thành `10.000.000`, kiểm tra tiền khách đưa tự cập nhật. Nhập tiền thực nhận lớn hơn rồi kiểm tra tiền thừa. Mở form thêm khách hàng và chọn **Dùng khách vãng lai**.
3. Thanh toán và kiểm tra thứ tự toast xử lý, toast thành công và cửa sổ hóa đơn. Kiểm tra số lượng tồn đã giảm đúng và thử F8 để mở hộp thoại in.
4. Kéo vạch chia hai vùng POS để kiểm tra mua nhanh xuống hàng, bảng giỏ cuộn ngang và vùng thanh toán tiếp tục cuộn độc lập.
5. Đối chiếu số sản phẩm trong combo và thông tin phiếu nhập với dữ liệu chi tiết. Kiểm tra các bảng bán hàng ở trạng thái có dữ liệu và rỗng. Ở hóa đơn, thử cả ba bộ lọc hình thức nhận hàng và mở hai thẻ chi tiết.
