# Kết quả hoàn thiện backend ngày 21/11/2026

Đã thực hiện lần lượt: quyền dữ liệu → audit → hợp đồng tích hợp FE → kiểm tra đồng thời/tải đọc → cấu hình staging. Kết quả dưới đây được chạy tại local; chưa triển khai lên máy chủ staging.

## Kết quả xác minh

| Hạng mục | Kết quả |
| --- | --- |
| Lint/Prettier và build TypeScript | Đạt |
| Bộ kiểm tra unit sẵn có | 19/19 đạt |
| Bộ kiểm tra PostgreSQL/Auth/Business sẵn có | 33/33 đạt |
| Chu trình hai chi nhánh và kiểm tra bổ sung | 107 request nghiệp vụ, 84 đối chiếu đạt; CSV được kiểm tra trực tiếp thêm |
| Tải đọc có xác thực | 120/120 HTTP 200, 10 worker; p50 113 ms, p95 215 ms, p99 243 ms; khoảng 72,79 request/s |
| Tranh mua một đơn vị tồn cuối | 10 đơn khác nhau thanh toán đồng thời: 1 thành công, 9 trả 409; tồn cuối 0, chỉ 1 payment |
| Chế độ production local | Readiness 200, Swagger 404, API được bảo vệ 401 khi chưa đăng nhập, header bảo mật/request ID/CORS đạt |
| Quyền runtime database | Được SELECT/INSERT audit, bị chặn UPDATE/DELETE audit, không đọc bảng migration/không tạo schema object |
| Phục hồi backup | pg_dump/pg_restore PostgreSQL 18; đối chiếu 46 bảng gồm bảng migration, đủ 8 migration; database và dump tạm đã xóa |
| Hợp đồng tích hợp | 296 operation, 201 schema, không có tham chiếu schema hỏng |
| Docker Compose | Đã build/chạy image local; API healthy tại cổng 3002, migrate exit 0; readiness/Swagger 200, API yêu cầu đăng nhập trả 401 |

Đo tải dùng dữ liệu fixture nhỏ trên máy phát triển và cùng máy phát request, không phải cam kết hiệu năng production. Các request tải chỉ đọc sản phẩm, tồn kho và báo cáo bán hàng. Kiểm tra riêng xác nhận API đọc vẫn trả 200 khi một kết nối khác giữ advisory lock ghi của doanh nghiệp.

## Đối chiếu nghiệp vụ

Nhập 20 đơn vị tại A với giá vốn 40.000đ; chuyển 12 sang B; bán 2 tại B với giá bán 100.000đ, giảm 10% và khuyến mãi 5.000đ: phải thu 175.000đ. Khách đưa 200.000đ, trả lại 25.000đ. Nhận lại 1 sản phẩm bán được và hoàn 87.500đ.

Tồn của luồng chính: A 8, B 11, toàn chuỗi 19; giá trị tồn 760.000đ. Doanh thu sau hoàn 87.500đ, lợi nhuận gộp 47.500đ. Quỹ B mở 500.000đ, thu thêm 10.000đ, chi 3.000đ: chốt 594.500đ, chênh lệch 0đ. Phép thử tranh mua dùng sản phẩm khác để không làm thay đổi các số đối chiếu của luồng chính.

Đã kiểm tra thanh toán/hoàn tiền gửi lặp chỉ tạo một bản ghi, nhận phiếu kho gửi lặp chỉ tăng tồn một lần, bán vượt tồn rollback payment, trả vượt số lượng bị từ chối, giao dịch lùi ngày trong kỳ đã chốt bị chặn, tài khoản chi nhánh không đọc chéo dữ liệu và không thể khóa quản lý cuối cùng.

Sale không nhận purchasePrice/costPrice trong sản phẩm và dòng đơn; CSV cũng bỏ cột giá vốn khi tài khoản chỉ được cấp quyền export. Kho thấy giá nhập. Chỉ có reports.profit vẫn chưa đủ để đọc báo cáo lợi nhuận khi thiếu data.profit.read. Sort theo trường giá vốn bị chặn nếu không có quyền đọc trường đó.

Audit có snapshot trước/sau, input đã lọc, actor và request ID khớp response HTTP. Giao dịch bị rollback không để lại audit thay đổi đã commit. Đã đối chiếu audit cập nhật doanh nghiệp và kiểm tra không đọc nhật ký của doanh nghiệp khác. Snapshot không lưu mật khẩu/hash/token. Dữ liệu fixture, plan tạm và database phục hồi đã được dọn sau nghiệm thu.

## Bàn giao và phạm vi còn lại

FE dùng [hướng dẫn tích hợp](frontend-handoff.md), [OpenAPI](integration/openapi.json), [Postman collection](integration/retail.postman_collection.json). Staging dùng [hướng dẫn vận hành](staging.md), Dockerfile và compose.staging.yml. CI đã bổ sung PostgreSQL 18, migration và integration suite; workflow trên GitHub chưa được chạy từ phiên local này.

Docker Desktop đã hoạt động và image đã được xác minh tại local. Dockerfile đã bổ sung tsconfig.base.json để build Prisma/TypeScript trong container. Dùng [hướng dẫn Docker local](docker-local.md) để chạy lại; cấu hình local mở Swagger, kết nối PostgreSQL trên Windows qua host.docker.internal và không có migration đang chờ áp dụng.

Cần host/domain/database/secrets thật để triển khai và nghiệm thu staging. Auth rate limiter hiện chỉ hỗ trợ một API instance; báo cáo/export giới hạn 10.000 bản ghi. Gửi email thật, giám sát/cảnh báo trên hosting và chính sách lưu trữ/retention audit cần tích hợp theo hạ tầng được chọn. Lượt build Docker có cảnh báo npm audit sau prune: 10 lỗ hổng (2 moderate, 8 high); cần phân tích dependency và mức ảnh hưởng trước khi public server, chưa được xử lý trong lượt xác minh Docker này.
