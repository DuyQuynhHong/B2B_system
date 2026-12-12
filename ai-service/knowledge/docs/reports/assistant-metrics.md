---
id: assistant-metrics
title: Cách trợ lý tính các chỉ số
module: reports
source: metrics
href: /reports
permissions: []
aliases: [cách tính, công thức, định nghĩa chỉ số, hết hàng là gì, sắp hết hàng là gì, tỉ lệ hủy, gợi ý nhập hàng, tồn khả dụng, dự báo hết hàng, tốc độ bán]
status: approved
updated: 2026-12-12
---
Các con số trợ lý trả lời đều lấy từ API iKiot; bài này giải thích cách trợ lý phân loại và tính từ số liệu đó.

## Tồn khả dụng, hết hàng và sắp hết hàng
Tồn khả dụng của một dòng tồn kho bằng số lượng tồn trừ số lượng đang được giữ cho đơn hàng.
Một dòng được coi là hết hàng khi tồn khả dụng nhỏ hơn hoặc bằng 0.
Một dòng được coi là sắp hết hàng khi tồn khả dụng lớn hơn 0 và còn dưới 10.
Mỗi dòng tồn kho là một sản phẩm tại một kho, nên một sản phẩm có thể hết ở kho này nhưng còn ở kho khác.
Khi hỏi mặt hàng nào sắp hết hoặc đã hết, trợ lý liệt kê từng mặt hàng kèm số còn lại, nhóm theo kho.

## Gợi ý nhập hoặc chuyển kho
Trợ lý chỉ gợi ý nhập hoặc chuyển kho khi câu hỏi hỏi cần nhập gì hoặc nên nhập bao nhiêu.
Nếu một kho khác còn dư hàng, nghĩa là sau khi chuyển kho đó vẫn còn ít nhất 10 và không thấp hơn mức đặt hàng lại của chính nó, trợ lý gợi ý chuyển kho từ kho dư nhiều nhất.
Nếu không kho nào dư, trợ lý gợi ý nhập thêm đủ để tồn khả dụng đạt 10, hoặc gấp đôi mức đặt hàng lại nếu con số đó lớn hơn.

## Dự báo hàng sắp hết trong những ngày tới
Khi hỏi hàng nào có thể hết trong một số ngày tới, trợ lý tính tốc độ bán của từng dòng tồn từ các phiếu xuất bán trong 28 ngày gần nhất.
Tốc độ bán mỗi ngày bằng tổng số lượng đã bán chia cho số ngày có dữ liệu.
Số ngày còn bán được bằng tồn khả dụng chia cho tốc độ bán; dòng nào hết trước mốc được hỏi thì được liệt kê, mặc định là 7 ngày.
Dòng chưa bán được trong 28 ngày qua không được dự báo vì chưa có tốc độ bán.
Khi được hỏi cần nhập bao nhiêu, trợ lý cộng thêm số lượng cần để đủ bán đến hết mốc đó.

## Tra tồn một sản phẩm
Khi hỏi một sản phẩm còn bao nhiêu, trợ lý tìm sản phẩm theo tên hoặc mã, kể cả khi gõ không dấu, rồi cộng tồn khả dụng ở các kho tài khoản được xem.
Nếu tên đã gõ khớp với hơn một sản phẩm, trợ lý liệt kê các sản phẩm khớp để bạn hỏi lại đúng tên.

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
