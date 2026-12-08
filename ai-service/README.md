# iKiot AI Service

Dịch vụ Python nằm trong thư mục `ai-service/` của `B2B_system`. FastAPI nhận yêu cầu chat qua gateway. Service dùng token hiện tại để xác minh phiên bằng `GET /auth/me`, rồi gọi API NestJS theo phạm vi của phiên đăng nhập. Dịch vụ dùng container riêng và chỉ kết nối SQL tới PostgreSQL/pgvector riêng của AI.

## Chạy bằng Docker

Chạy các lệnh Docker từ thư mục `ai-service/`. Mặc định OpenAI và thao tác ghi đều tắt. Xem [bộ kiểm thử Chrome và cấu hình OpenAI giới hạn](qa/README.md).

1. Tạo `.env` từ `.env.example`. Đặt `IKIOT_API_URL` tới API NestJS mà container truy cập được và `AI_DB_PASSWORD` ngẫu nhiên.
2. Chạy `docker compose up -d --build --wait`. Kiểm tra `http://127.0.0.1:8400/health/ready`.
3. Dùng token iKiot có vai trò quản lý để gọi các API dưới đây. Container chỉ công bố cổng trên loopback. PostgreSQL vector chỉ nằm trong mạng Docker.

| API | Vai trò |
| --- | --- |
| `POST /api/v1/management-assistant/questions` | Router cho hướng dẫn, số liệu và khởi tạo đề nghị giao lại |
| `POST /api/v1/management-assistant/delivery-reassignments/preview` | Xem trước bằng `orderCode` và `assignedTo` |
| `POST /api/v1/management-assistant/delivery-reassignments/confirm` | Xác nhận bằng `id` của bản xem trước |

Hướng dẫn chung nằm trong `knowledge/guides.json`. Câu hướng dẫn đầu tiên tạo những embedding còn thiếu theo phiên bản tài liệu và mô hình. Tìm kiếm dùng cosine của pgvector sau khi lọc quyền. Tra từ khóa là nhánh dự phòng. Có thể cấu hình `OPENAI_RESPONSE_MODEL` để LLM chọn câu diễn giải từ nội dung hướng dẫn đã truy xuất. Số liệu lấy từ API iKiot. Tồn kho tổng quan đếm dòng theo sản phẩm và địa điểm, doanh thu và lãi gộp dùng báo cáo chính thức, và số chi nhánh lấy từ danh sách đang hoạt động.

Khi kiểm thử cục bộ trên PostgreSQL chưa cài pgvector, tạo database AI mới và đặt `AI_VECTOR_BACKEND=pgarray`. Chế độ này tính cosine chính xác bằng SQL trên mảng PostgreSQL. Docker Compose dùng pgvector. Chọn một định dạng vector cho từng database.

## Kiểm thử và chuyển lưu lượng

Bản triển khai chỉ đọc dùng [Compose ghi đè cho production](deploy/compose.production.yml). Đặt `IKIOT_GATEWAY_NETWORK` theo tên mạng Docker đang dùng của gateway, rồi chạy lệnh sau từ `ai-service/`. Gateway truy cập FastAPI qua `ikiot-python-readonly:8000`.

```sh
docker compose -f compose.yml -f deploy/compose.production.yml up -d --build --wait
```

Trong môi trường cách ly, bật `ENABLE_DELIVERY_ACTIONS=true`. Bản xem trước chỉ nằm trong database AI, giới hạn 5 phút và gắn với doanh nghiệp, người dùng và token đang dùng. Phiên khác hoặc bản xem trước cũ bị từ chối. Cùng một lần giao chỉ phát một yêu cầu ghi từ Python. Nếu kết quả của một yêu cầu ghi không xác định, kiểm tra đơn trên iKiot trước khi xử lý tiếp.

API phân công NestJS hiện tại nhận `assignedTo` và không nhận phiên bản vận đơn mong đợi. Python kiểm tra lại phiên bản ngay trước khi gọi API. Một phân công thủ công xen đúng giữa hai cuộc gọi vẫn có thể thay đổi đơn trước khi API ghi. Giữ `ENABLE_DELIVERY_ACTIONS=false` khi chạy với dữ liệu thật cho tới khi có API nghiệp vụ kiểm tra phiên bản và ghi trong cùng giao dịch.

Đặt route gateway khung chat trỏ tới Python sau khi kiểm thử. Giữ route đăng nhập, trang nghiệp vụ và tùy chọn báo cáo hằng ngày ở NestJS. Có thể bật `LEGACY_READ_FALLBACK` trong giai đoạn chuyển đổi để câu hỏi ngoài nhóm hiện được Python hỗ trợ chuyển về Agent cũ. `IKIOT_API_URL` khi bật dự phòng phải trỏ thẳng tới NestJS, tránh vòng lặp qua gateway.
