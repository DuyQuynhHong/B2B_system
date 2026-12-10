---
id: assistant-metrics
title: Cách trợ lý tính các chỉ số
module: reports
source: metrics
href: /reports
permissions: []
aliases: [cách tính, công thức, định nghĩa chỉ số, hết hàng là gì, sắp hết hàng là gì, tỉ lệ hủy, gợi ý nhập hàng, tồn khả dụng]
status: approved
updated: 2026-12-10
---
Các con số trợ lý trả lời đều lấy từ API iKiot; bài này giải thích cách trợ lý phân loại và tính từ số liệu đó.

## Tồn khả dụng, hết hàng và sắp hết hàng
Tồn khả dụng của một dòng tồn kho bằng số lượng tồn trừ số lượng đang được giữ cho đơn hàng.
Một dòng được coi là hết hàng khi tồn khả dụng nhỏ hơn hoặc bằng 0.
Một dòng được coi là sắp hết hàng khi tồn khả dụng lớn hơn 0 và không vượt quá mức đặt hàng lại của dòng đó.
Mỗi dòng tồn kho là một sản phẩm tại một kho, nên một sản phẩm có thể hết ở kho này nhưng còn ở kho khác.

## Gợi ý nhập hoặc chuyển kho
Nếu một kho khác còn dư hàng, nghĩa là tồn khả dụng ở kho đó cao hơn mức đặt hàng lại của chính nó, trợ lý gợi ý chuyển kho từ kho dư nhiều nhất.
Nếu không kho nào dư, trợ lý gợi ý nhập thêm đủ để tồn khả dụng lên gấp đôi mức đặt hàng lại.
Nếu sản phẩm chưa đặt mức đặt hàng lại, trợ lý chỉ báo cần nhập mà không gợi ý số lượng.

## Khách hàng mua nhiều nhất
Xếp hạng khách hàng dựa trên giá trị các đơn hoàn thành trong kỳ.
Khách lẻ không có tài khoản khách hàng được báo riêng và không đưa vào bảng xếp hạng.
Phần trăm đóng góp của nhóm đứng đầu bằng tổng giá trị của nhóm đó chia cho tổng giá trị của mọi khách trong kỳ.

## Đơn theo trạng thái và tỉ lệ hủy
Trợ lý đếm số đơn và giá trị đơn theo từng trạng thái trong kỳ.
Tỉ lệ hủy bằng số đơn đã hủy chia cho tổng số đơn trong kỳ.

## Vì sao lãi gộp thay đổi
Trợ lý so sánh kỳ được hỏi với kỳ liền trước có cùng độ dài.
Thay đổi lãi gộp được tách thành ba phần: doanh thu bán hàng, doanh thu ghi giảm do trả hàng, và giá vốn sau khi thu hồi hàng trả.

## Giá trị tồn kho
Giá trị tồn kho hiện tại được cộng theo từng kho.
Khi hỏi giá trị tồn tại một ngày trong quá khứ mà dữ liệu toàn chuỗi quá lớn, trợ lý trả giá trị hiện tại hoặc theo từng kho thay vì đoán.
