# B2B Workspace

## Thiết kế đã duyệt

- Người dùng chọn **phương án B — danh sách và chi tiết cạnh nhau** ngày 14/11/2026.
- Nền tảng Next.js App Router + TypeScript + Tailwind CSS.
- Bộ mặt Clean, nền sáng, màu nhấn chàm `#4f46e5`, font Inter tự host.
- Tham chiếu gốc: `design-preview/wireframe.html?v=b&mau=mau`.
- Sidebar 216px, cột danh sách 272px khi mở chi tiết trên desktop; dưới 1100px xem từng trang riêng.
- Menu theo module API thực tế; thứ tự nhóm ưu tiên công việc của vai trò đang đăng nhập.

## Hợp đồng component dùng chung

| Thành phần      | Quy ước                                                                                        |
| --------------- | ---------------------------------------------------------------------------------------------- |
| Nút             | Outline mặc định, primary cho thao tác chính, danger cho hủy/xóa, icon button cho thao tác phụ |
| Form            | Nhãn phía trên, dấu bắt buộc đỏ, input nền trắng, lỗi trường ngay dưới input                   |
| Bảng            | Tiền/số lượng căn phải, phân trang phía server, không sắp xếp nếu API chưa hỗ trợ              |
| Nhãn trạng thái | Một bảng chung trong `frontend/src/lib/mappers.ts`; có chữ, không chỉ màu                      |
| Modal           | Native dialog giữ focus, Escape đóng, lỗi API giữ nguyên dữ liệu nhập                          |
| Rỗng/tải/lỗi    | Empty theo ngữ cảnh, loading riêng, lỗi có mã và chi tiết backend                              |
| Typography      | Inter 400/500/600, nội dung 14px, tên trang 20px, input mobile 16px                            |
| Spacing         | 4/8/12/16/20/24/32/40px; lề desktop 24px, mobile 16px                                          |

Màu/font: `frontend/src/app/tokens.css` và `globals.css`; font nạp ở server layout.
Giữ focus hiển thị cho bàn phím. Chưa bật dark mode.

## Luồng và nguồn dữ liệu

- Khách + liên hệ → yêu cầu mua → báo giá → đơn bán → giữ hàng → đợt giao → hóa đơn theo đợt.
- Đơn trực tiếp hoặc từ báo giá đã chấp nhận; giá cuối cùng và trạng thái do backend quyết định.
- Nhà cung cấp → đơn nhập → gửi duyệt → phê duyệt → phiếu nhập → ghi sổ tăng tồn.
- Kiểm kê → phê duyệt → ghi sổ; trả hàng → phê duyệt → nhận → hoàn tất.
- Chỉ RESALABLE tăng tồn bán được; không tự hoàn tiền/giảm công nợ.
- Tách “Đã xuất” và “Giao thành công”; công nợ không gồm phần chưa lập hóa đơn.

## Trạng thái triển khai

Các màn đọc dữ liệu qua hook TanStack Query, không chứa seed/demo trong runtime ứng dụng.
Danh sách, chi tiết, tạo/sửa, workflow theo registry `frontend/src/lib/features.ts` đối chiếu controller/DTO.
Fixture chỉ ở `frontend/tests/mock-api.mjs` cho kiểm thử độc lập.
Giới hạn backend và hướng dẫn chạy: `frontend/README.md`.
