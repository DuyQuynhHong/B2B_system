# Kiểm thử khung chat iKiot cục bộ

## Chạy ở chế độ chỉ đọc

Từ thư mục `ai-service/`, tạo `.env` từ `.env.example`, điền `IKIOT_API_URL` trỏ thẳng tới NestJS cục bộ và mật khẩu PostgreSQL riêng cho AI. Dùng `docker compose up -d --build --wait`. Compose mặc định tắt OpenAI, thao tác giao lại và chuyển sang Agent cũ. Các hướng dẫn dùng tra cứu từ khóa khi OpenAI tắt.

Để dùng lại đúng bốn câu mẫu đã duyệt, chọn overlay thay vì thay đổi cấu hình mặc định. Overlay chỉ cho phép gửi tới OpenAI: embedding của các đoạn trong kho tài liệu, embedding của bốn câu mẫu, và yêu cầu chọn câu trích dẫn cho bốn câu mẫu, với mọi câu được đưa ra đều lấy từ kho tài liệu. Planner bị tắt. Overlay từ chối chạy nếu kho tài liệu khác với mã băm trong `approved-corpus.sha256`; sau khi duyệt thay đổi, cập nhật bằng `python -m agent.corpus hash > qa/approved-corpus.sha256`.

```powershell
docker compose -f compose.yml -f qa/compose.approved-openai.yml up -d --build --wait
```

Đặt `OPENAI_API_KEY` và, nếu muốn thử phần Diễn giải AI, đặt `OPENAI_RESPONSE_MODEL` trong môi trường cục bộ. Không lưu khóa vào Git. Bộ kiểm thử danh sách cho phép dùng transport giả lập và không gọi OpenAI.

## Chạy Chrome và đối chiếu NestJS

1. Dùng bản sao dữ liệu cục bộ. Chuẩn bị `ragquanly`, một nhân viên và một quản lý khác doanh nghiệp. Quản lý khác cần có số chi nhánh khác và không trùng tên chi nhánh dùng để thử ranh giới dữ liệu. NestJS phải sẵn sàng ở `127.0.0.1:3002`, Next.js ở `localhost:3000` và khung chat trỏ tới Python.
2. Mở phiên Chrome riêng với `--remote-debugging-port=9237` và `--user-data-dir` trỏ tới một hồ sơ kiểm thử riêng. Dùng Node.js 22 trở lên.
3. Nạp `IKIOT_QA_ACCOUNTS` từ môi trường chạy kiểm thử. Giá trị là JSON với các khóa `manager`, `staff` và `otherManager`; mỗi tài khoản có `username` và `password`. Không dùng tài khoản đang vận hành hoặc ghi mật khẩu vào repo.
4. Chạy lệnh sau. Có thể đặt `IKIOT_QA_REPORT` để chọn đường dẫn báo cáo JSON.

```powershell
node qa/browser.cjs 9237
```

`cases.json` giữ 20 câu nghiệp vụ và cách đối chiếu. Báo cáo ghi phản hồi, nguồn, mã HTTP và giá trị dự kiến từ NestJS khi có. Mục `gap` đánh dấu chức năng chưa đáp ứng kỳ vọng. Nếu thất bại đăng nhập hoặc vượt ranh giới phân quyền, lệnh trả mã lỗi. Các câu số liệu dùng bộ dữ liệu mẫu và kỳ báo cáo từ 01/11/2026 đến 07/12/2026. Bài kiểm thử báo cáo số liệu từ API đang chạy, vì vậy các giá trị thay đổi theo bản sao dữ liệu.
