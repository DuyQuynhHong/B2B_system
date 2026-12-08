---
id: counter-sale
title: Bán tại quầy và thanh toán ngay
module: sales
href: /check-out
permissions: [pos.write]
aliases: [bán tại quầy, pos, thu ngân, bán lẻ tại cửa hàng, tính tiền, quét mã vạch, qr payos]
status: approved
updated: 2026-12-08
---
Bán hàng tại cửa hàng, khách trả tiền và nhận hàng ngay.

## Các bước
1. Mở màn hình **Bán tại quầy**, chọn chi nhánh bán hàng và **Kho xuất hàng**.
2. Tìm sản phẩm bằng mã, tên hoặc quét mã vạch (phím tắt **F2**) để thêm vào giỏ hàng.
3. Chọn khách hàng nếu cần; để trống là khách vãng lai.
4. Áp dụng khuyến mãi hoặc **Giảm giá toàn đơn** (theo số tiền hoặc phần trăm).
5. Chọn phương thức thanh toán. Với tiền mặt, nhập **Tiền khách đưa** (bấm **Đủ tiền (F4)** nếu khách đưa vừa đủ), hệ thống tính tiền thừa. Với payOS, bấm **Tạo mã QR (F9)** để khách quét.
6. Bấm **Thanh toán (F9)**.

## Lưu ý
- Có thể mở nhiều hóa đơn cùng lúc bằng **Thêm hóa đơn**.
- Không thêm được sản phẩm khi chưa chọn kho xuất hàng hoặc khi kho bán không đủ tồn.
- Thanh toán QR cần doanh nghiệp đã cấu hình payOS.

## Lỗi thường gặp
- "Tài khoản chưa được cấp quyền bán tại quầy": vai trò của tài khoản thiếu quyền bán hàng tại quầy. Quản lý cấp thêm ở **Nhân viên → Phân quyền**.
- "Tiền khách đưa chưa đủ để thanh toán": số tiền nhập nhỏ hơn số khách cần trả.
