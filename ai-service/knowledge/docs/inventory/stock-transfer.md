---
id: stock-transfer
title: Chuyển kho giữa các kho và chi nhánh
module: inventory
href: /exchange/exports
permissions: [stock-transfers.write]
aliases: [chuyển kho, chuyển hàng, điều chuyển, xuất hàng sang chi nhánh, yêu cầu chuyển hàng, yêu cầu nhận hàng]
status: approved
updated: 2026-12-08
---
Chuyển hàng từ một kho hoặc chi nhánh sang nơi khác trong cùng doanh nghiệp.

## Tạo phiếu chuyển
1. Vào **Giao dịch → Chuyển kho**, bấm **Tạo yêu cầu chuyển kho**.
2. Chọn **Kho / Chi nhánh gửi** và **Kho / Chi nhánh nhận**.
3. Tìm hàng tại nơi gửi, nhập số lượng và giá chuyển cho từng dòng, rồi bấm tạo phiếu.
4. Mở phiếu, bấm **Lưu phiếu** khi còn chỉnh sửa, rồi **Chốt phiếu** khi đã đủ hàng.

## Xuất và nhận hàng
1. Tại nơi gửi, bấm **Xuất hàng** (hoặc **Giao hàng**). Tồn khả dụng ở nơi gửi giảm khi xuất hàng và phiếu chuyển sang **Đang vận chuyển**.
2. Tại nơi nhận, mở phiếu, nhập **SL thực nhận** rồi bấm **Xác nhận đã nhận hàng**. Phiếu chuyển sang **Đã nhận hàng** và tồn kho nơi nhận được cập nhật.

## Trạng thái phiếu
**Nháp / Đang soạn** → **Đã chốt** → **Đang vận chuyển** → **Đã nhận hàng**. Phiếu có thể bị **Đã hủy** bằng **Hủy yêu cầu**.

## Lỗi thường gặp
- "Vượt tồn khả dụng tại nơi gửi": số lượng chuyển lớn hơn tồn khả dụng của nơi gửi.
- "Giá chuyển không được cao hơn giá bán": giảm giá chuyển xuống bằng hoặc thấp hơn giá bán.
