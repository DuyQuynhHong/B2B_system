---
id: receive-purchase
title: Nhận hàng và chốt phiếu nhập
module: procurement
href: /exchange/imports
permissions: [purchases.complete]
aliases: [nhận hàng, chốt phiếu nhập, nhập kho, hàng về, nhận thiếu hàng, số lượng thực nhận]
status: approved
updated: 2026-12-08
---
Ghi nhận hàng nhà cung cấp giao tới, cập nhật tồn kho và công nợ.

## Các bước
1. Vào **Giao dịch → Danh sách đơn nhập**, mở phiếu cần xử lý.
2. Nếu cần đổi mặt hàng hoặc số lượng, sửa rồi bấm **Cập nhật phiếu** trước khi giao hàng.
3. Bấm **Xác nhận giao hàng** khi nhà cung cấp đang giao. Phiếu chuyển sang **Đang vận chuyển**.
4. Khi hàng tới, nhập **Số lượng thực nhận** cho từng dòng rồi bấm **Nhận hàng và chốt phiếu**. Phiếu chuyển sang **Đã nhận hàng**.

## Nhận thiếu hàng
Nếu số thực nhận nhỏ hơn số đặt, hệ thống hỏi **Chốt phiếu nhập thiếu hàng?**. Khi xác nhận, tồn kho và công nợ nhà cung cấp cập nhật theo số thực nhận, phiếu đóng ngay và phần còn thiếu không được nhập kho hay tính công nợ. Muốn nhận phần thiếu sau, tạo đơn nhập mới.

## Lưu ý
- Số lượng thực nhận là số nguyên từ 1 tới số lượng đặt.
- Phiếu chưa nhận hàng có thể **Hủy đơn**.
