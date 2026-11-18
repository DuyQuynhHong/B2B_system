# B2B Workspace frontend

Next.js App Router + TypeScript + Tailwind CSS, theo phương án B: danh sách và chi tiết cạnh nhau. Dùng npm workspaces và lockfile chung ở gốc.

Hướng dẫn thao tác và checklist kiểm thử theo từng vai trò: [Hướng dẫn sử dụng và kiểm thử FE](../docs/frontend-user-testing-guide.md).

## Cấu hình và chạy

1. Tạo `frontend/.env` từ `frontend/.env.example`.
2. Đặt `API_BASE_URL` bằng URL backend thực tế, **gồm `/api/v1`**. URL trong ví dụ chỉ để tham khảo; ứng dụng không có fallback.
3. Chạy `npm.cmd install` từ gốc nếu chưa cài dependency.
4. Chạy `npm.cmd run dev:web`, mở <http://127.0.0.1:3001>.

Thiếu/sai URL sẽ hiện màn lỗi cấu hình. Biến này chỉ đọc phía server, không dùng `NEXT_PUBLIC_API_BASE_URL`. Thay URL cần khởi động lại Next. Không sao chép bí mật backend sang frontend. Để link đặt lại mật khẩu trỏ đúng FE, cấu hình `FRONTEND_URL` của backend theo địa chỉ FE triển khai.

Production: `npm.cmd run build:web`, sau đó `npm.cmd run start:web`. Dùng HTTPS vì cookie phiên production có cờ Secure. Dev/start bind loopback 127.0.0.1.

## Kiến trúc

- `src/app`: page/layout là Server Component. Page chọn component/route, không gọi API.
- `src/components/workspace.tsx`: client boundary cho workspace. `auth-form.tsx`, `providers.tsx` và error boundary là các boundary còn lại; không thêm `use client` vào mọi file.
- `src/lib/api/client.ts`: transport browser duy nhất; `src/hooks/use-api.ts`: TanStack Query cho query/mutation, hủy request và invalidation.
- `src/app/api/backend/[...path]/route.ts` + `src/lib/api/proxy.ts`: BFF same-origin đến URL cố định từ env; token trong cookie HttpOnly, tự refresh access token, chống ghi từ origin khác.
- `src/stores/workspace-store.ts`: Zustand/persist lưu sidebar và số dòng trong localStorage. Menu mobile là state tạm. Không lưu credentials, token, đơn hàng hoặc cache API trong localStorage.
- `src/lib/features.ts`: màn, trường form, filter, quyền và action theo API. ADMIN không ngầm vượt workflow.
- `src/lib/mappers.ts`: các hàm map response/form/payload/label/decimal chung.
- `src/lib/schemas.ts`: React Hook Form + Zod; UUID, ngày, decimal, phần trăm, số điện thoại VN, mật khẩu, trùng dòng và thứ tự ngày.
- `src/components/resource-form.tsx`: form nhiều dòng và action dialog. PATCH chỉ gửi dirty; xóa nullable gửi null; sửa ghi chú không thay dòng hàng. Bảng giá dùng PUT riêng để thay dòng.
- `src/components/ui.tsx`: control cùng khuôn, modal giữ focus, lỗi có mã/chi tiết và không làm mất giá trị form.

## Màn hình

- Đăng nhập, quên/đặt lại/đổi mật khẩu, tài khoản, đăng xuất.
- CRM: khách, nhóm, chức vụ, liên hệ/địa chỉ theo khách, công nợ khách.
- Catalog: sản phẩm, danh mục, trạng thái và tồn sản phẩm.
- Pricing: bảng giá/bậc số lượng, chiết khấu, kiểm tra giá áp dụng.
- Mua hàng: nhà cung cấp, đơn nhập/gửi/duyệt/hủy, phiếu nhập/ghi sổ.
- Kho: tồn/đang giữ/khả dụng, biến động, giữ/giải phóng hàng, kiểm kê/phê duyệt/ghi sổ, kiểm tra đủ hàng.
- Bán hàng: yêu cầu khách, báo giá, đơn trực tiếp/từ báo giá, giữ hàng, giao nhiều đợt, tổng hợp hóa đơn/số dư.
- Giao hàng: lập từ đơn, chuẩn bị/xuất/giao/thất bại/hủy; trả hàng/duyệt/nhận/hoàn tất.
- Hóa đơn: tạo từ đợt giao, sửa nháp, phát hành/hủy, xem số dư.
- Phê duyệt, dashboard và bốn báo cáo; người dùng, vai trò cố định và kho mặc định.

Backend kiểm tra lại quyền, lượng còn nhận/giao/trả, trạng thái và transaction. Lỗi 400/401/403/404/409/5xx hiện ở form/dialog/error block; lỗi mutation thêm toast. Không tự retry mutation để tránh ghi trùng.

## Giới hạn API

- Chưa có Payments API: chỉ xem số dư, không ghi nhận thanh toán/hoàn tiền.
- ACCOUNTANT tạo hóa đơn nhưng chưa được tra deliveries: nhập UUID do người có quyền cung cấp.
- SALES/WAREHOUSE chưa được tra users để gán người giao: có ô UUID thủ công. MANAGER chọn được DELIVERY/ACTIVE.
- Lookup tải tối đa 100 bản ghi; có thể nhập UUID ngoài trang lookup. Danh sách chính phân trang server.
- Gửi báo giá chỉ ghi nhận trạng thái, không gửi email/PDF. Cảnh báo tồn là khả dụng ≤ 0, chưa có ngưỡng đặt lại.
- Báo cáo mua là giá trị đặt và lượng nhận lũy kế của đơn được lọc. Công nợ chỉ tính hóa đơn phát hành; as-of không phải sổ lịch sử bất biến.
- Không gọi GET detail cho categories/groups/positions/contacts/addresses vì backend không có; chỉnh từ dòng danh sách.

## Kiểm tra

Từ gốc repository:

```powershell
npm.cmd run format
npm.cmd run format:check
npm.cmd run typecheck:web
npm.cmd run test:web
npm.cmd run build:web
npm.cmd run test:browser:web
```

Lần đầu browser test: `npm.cmd exec -w @b2b/web -- playwright install chromium`.
Test tự chạy mock API ở 4318 và FE ở 3001, yêu cầu hai cổng trống. URL chỉ ghi đè trong tiến trình test, không sửa .env. Fixture không dùng Prisma/database và không chứa tài khoản thật. Không dùng mock server cho triển khai. Kiểm tra này không thay thế kiểm thử tích hợp với backend/PostgreSQL thật.

### Kiểm thử với backend thật đang chạy

`playwright.live.config.ts` không khởi động mock hoặc seed dữ liệu. Cần chạy API/FE trước, đặt `API_BASE_URL` của FE trỏ đến API thật và có sẵn các tài khoản demo được mô tả trong `docs/demo-data.md`.

Từ gốc repository, nạp mật khẩu demo vào **tiến trình kiểm thử**, không in ra terminal:

```powershell
$env:LIVE_FRONTEND_URL = 'http://127.0.0.1:3001'
node --env-file=backend/.env.demo node_modules/@playwright/test/cli.js test --config frontend/playwright.live.config.ts
```

Tám case kiểm tra bảy vai trò, các màn được cấp quyền, chi tiết có dữ liệu, mở/hủy form tạo, bố cục đơn bán desktop/mobile và gửi hai form tính giá/kiểm tra đủ hàng. Chỉ phát sinh phiên đăng nhập/đăng xuất; không lưu form chứng từ, ghi sổ, điều chỉnh tồn, seed hoặc migration. Trace và ảnh chụp tự động bị tắt để tránh lưu credentials; ảnh đơn bán được chụp riêng vào thư mục kết quả đã gitignore.

Kết quả gần nhất và cách chạy API khi cổng 3000 bị chiếm: [kiểm tra FE với backend thật](../docs/frontend-live-smoke.md).
