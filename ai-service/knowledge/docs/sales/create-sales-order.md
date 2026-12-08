---
id: create-sales-order
title: Tạo đơn hàng giao tận nơi hoặc khách tới lấy
module: sales
href: /sales/orders/new
permissions: [orders.write]
aliases: [tạo đơn, lên đơn, đặt hàng cho khách, tạo đơn giao hàng, đơn mới]
status: approved
updated: 2026-12-08
---
Tạo đơn bán có giao hàng hoặc khách hẹn tới lấy tại cửa hàng. Bán và thu tiền ngay tại quầy thì dùng màn hình Bán tại quầy.

## Các bước
1. Vào **Đơn hàng → Tạo đơn hàng**.
2. Tìm sản phẩm theo mã, tên hoặc quét mã vạch rồi thêm vào đơn và nhập số lượng.
3. Ở **Thông tin đơn hàng**, chọn **Loại khách hàng**: **Khách có sẵn** để chọn từ danh sách, hoặc **Khách mới / vãng lai** để nhập họ tên và số điện thoại. Khách mới được thêm vào hệ thống khi tạo đơn.
4. Chọn **Nơi bán** (chi nhánh) rồi chọn **Nguồn hàng** (kho xuất). Mặc định là tồn tại chi nhánh bán; cả đơn xuất từ nguồn hàng đã chọn.
5. Chọn **Hình thức giao**: **Giao tận nơi** (nhập người nhận, số điện thoại và địa chỉ) hoặc **Nhận tại cửa hàng**. Có thể nhập thời gian khách hẹn giao và mức ưu tiên.
6. Nhập phí giao hàng, giảm giá cả đơn và tiền cọc nếu có, kiểm tra tổng tiền rồi bấm **Tạo đơn**.

## Lưu ý
- Có thể mở nhiều đơn cùng lúc bằng các tab **Thêm đơn mới**.
- Cột tồn trong đơn là tồn khả dụng, đã trừ hàng đang được giữ cho đơn khác.
- **Nhân viên giao hàng** không bắt buộc khi tạo đơn; có thể phân công sau ở chi tiết đơn.
- Số tiền trên màn hình là tạm tính. Hệ thống tính lại khi tạo đơn.

## Lỗi thường gặp
- "Thêm ít nhất một mặt hàng vào đơn": đơn chưa có sản phẩm.
- "Chọn nguồn hàng (kho)": phải chọn nơi bán trước, sau đó mới chọn được nguồn hàng.
- "Số điện thoại hợp lệ phải từ 9 đến 15 chữ số": kiểm tra lại số của khách hoặc người nhận.
