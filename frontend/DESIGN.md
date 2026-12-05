# DH Kiot — Giao diện xác thực

## Mục tiêu

Giao diện xác thực cho hệ thống quản lý nội bộ: tối giản, rõ ràng, hiện đại và phù hợp
với môi trường công sở. Nền trắng là chủ đạo, nội dung và trạng thái phải dễ đọc.

## Hướng giao diện

- Bố cục: phương án B — desktop chia hai vùng, ngữ cảnh sản phẩm bên trái và form tập
  trung bên phải; mobile chỉ giữ phần tác vụ chính.
- Dáng: flat, sáng, biên mảnh, góc bo vừa; không gradient, glass hoặc đổ bóng trang trí.
- Màu: slate cho cấu trúc và chữ, blue cho hành động chính, red/emerald cho trạng thái.
- Typography: sans-serif hệ thống, phân cấp bằng cỡ chữ và độ đậm thay vì hiệu ứng.
- Khoảng cách: thoáng, form tối đa khoảng 28rem, vùng bấm tối thiểu 44px.

## Component và hành vi

- Button/Input dùng component dùng chung; trạng thái focus rõ và hỗ trợ bàn phím.
- Form dùng React Hook Form và Zod; lỗi trường hiển thị sát input.
- Lỗi API hiển thị bằng banner trong form, có tiêu đề và thông điệp có thể xử lý.
- Loading dùng spinner có `motion-reduce`; nút bị vô hiệu hóa khi đang gửi.
- Icon dùng Lucide, không dùng emoji làm icon giao diện.

## Luồng auth

- `/`: đăng nhập; thành công chuyển tới `/dashboard`.
- `/forgot-password`: gửi yêu cầu đặt lại và hiển thị xác nhận an toàn.
- `/reset-password/[token]`: đặt mật khẩu mới từ token trên route.
- `/account/security`: đổi mật khẩu; thành công thu hồi phiên và quay về đăng nhập.
- Session client lưu bằng Zustand persist; server state người dùng nằm trong React Query.
- API đi qua fetch wrapper, lấy base URL từ env, chuẩn hóa lỗi và refresh token một lần.

## Khung workspace

- Desktop dùng sidebar trắng cố định rộng 16rem cạnh vùng nội dung xám, không có viền dọc.
- Sidebar chỉ hiển thị route đã hoạt động; mục đang chọn dùng nền xanh nhạt và chữ xanh.
- Dưới `lg`, sidebar thành drawer trượt từ trái, đóng bằng lớp phủ, Escape hoặc chọn route.
- Header hiển thị tên màn, người dùng và đăng xuất; sidebar không lặp lại khối tài khoản.

## CRM

- Danh sách khách hàng dùng bảng trên desktop và danh sách dòng trên mobile dưới `sm`.
- Chi tiết khách hàng chia bốn tab: tổng quan, người liên hệ, địa chỉ và công nợ.
- Tạo/sửa dùng dialog; mã khách hàng chỉ nhập khi tạo và bị khóa khi chỉnh sửa.
- Nhóm khách hàng và chức vụ là danh mục gọn, tìm kiếm và chỉnh sửa ngay trong dialog.
- Query từng tài nguyên có key riêng; mutation chỉ invalidate danh sách hoặc chi tiết liên quan.
