---
id: faq-stock-did-not-change
title: Vì sao tồn kho chưa thay đổi
module: faq
href: /inventory/stock
permissions: [inventory.read]
aliases: [tồn không tăng, tồn không giảm, nhập rồi mà không thấy hàng, chuyển kho chưa thấy hàng, tồn sai]
status: approved
updated: 2026-12-08
---
Tồn kho chỉ thay đổi ở một số bước nhất định của từng nghiệp vụ. Nếu số tồn chưa đổi, kiểm tra phiếu đã tới bước đó chưa.

## Nhập hàng
Tồn chỉ tăng khi phiếu nhập được nhận hàng và chốt (**Nhận hàng và chốt phiếu**). Tạo đơn nhập hoặc xác nhận giao hàng chưa làm tăng tồn. Nếu chốt thiếu hàng, chỉ phần thực nhận được cộng vào tồn.

## Chuyển kho
Tồn nơi gửi giảm khi bấm **Xuất hàng**. Tồn nơi nhận chỉ tăng khi nơi nhận bấm **Xác nhận đã nhận hàng**. Trong lúc phiếu **Đang vận chuyển**, hàng không nằm trong tồn của nơi nào.

## Hoàn hàng
Tồn chỉ thay đổi khi kiểm hàng hoàn (**Nhận hàng**), không thay đổi lúc tạo đơn hoàn.

## Kiểm kê
Phiếu điều chỉnh chỉ thay đổi tồn sau khi được **Duyệt điều chỉnh**. Phiếu đang **Chờ duyệt** chưa có hiệu lực.

## Tồn khả dụng thấp hơn số trên kệ
Hàng đã được giữ cho các đơn đã xác nhận nhưng chưa xuất không được tính vào tồn khả dụng.
