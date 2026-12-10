# Kho tài liệu trợ lý iKiot

Mỗi file `.md` trong thư mục con là một bài hướng dẫn cho một tác vụ. Trợ lý chỉ trích nội dung từ các bài này khi trả lời câu hỏi "làm thế nào", vì vậy mọi câu phải đúng với giao diện hiện tại.

## Định dạng

```markdown
---
id: create-sales-order          # duy nhất, không đổi sau khi phát hành
title: Tạo đơn hàng
module: sales
href: /sales/orders/new         # route frontend; bộ kiểm tra đối chiếu với frontend/src/app
permissions: [orders.write]     # người hỏi phải có đủ các quyền này mới thấy bài
aliases: [lên đơn, đặt hàng]    # cách gọi khác, giúp tìm theo từ khóa
source: guide                   # guide | faq | metrics | policy (mặc định: faq nếu module là faq, còn lại guide)
status: draft                   # draft | approved
updated: 2026-12-08
---
Một câu tóm tắt bài.

## Các bước
...
## Lưu ý
...
```

- `source` cho Agent biết bài thuộc kho nào để tìm đúng chỗ: `guide` = cách thao tác trên màn hình, `faq` = vì sao hệ thống hoạt động như vậy, `metrics` = cách trợ lý tính các chỉ số, `policy` = quy trình nội bộ riêng của doanh nghiệp (doanh nghiệp tự thêm). Thêm kho mới chỉ cần thêm file và chạy lại chỉ mục, không cần huấn luyện lại mô hình.
- Mỗi heading `##` được cắt thành một đoạn riêng khi tạo chỉ mục. Viết mỗi đoạn sao cho đọc riêng vẫn hiểu.
- Dùng đúng tên menu và tên nút trên màn hình, in đậm: **Giao dịch → Chuyển kho**.
- Không đưa số liệu, tên khách hàng hay dữ liệu của doanh nghiệp cụ thể vào bài.
- Bài `draft` vẫn được dùng khi `KNOWLEDGE_INCLUDE_DRAFTS=true` (mặc định). Đặt `false` ở production sau khi đã duyệt xong các bài cần thiết.

## Kiểm tra trước khi commit

```sh
cd ai-service
python -m agent.corpus check --repo ..
```

Lệnh báo lỗi khi thiếu trường, trùng `id`, quyền không có trong `backend/src/common/authorization/permissions.ts` hoặc `href` không khớp route frontend.
