# Phân công hai người — API v1

Phân theo bounded context để mỗi người sở hữu thư mục và PR riêng; số API là ước lượng khối lượng, không thay cho độ khó nghiệp vụ. Đối chiếu với `../b2b_api_checklist_v1_aligned.xlsx` (153 API).

| Người | Thư mục sở hữu | Nhóm API | Số API |
|---|---|---|---:|
| A | `identity/` | Auth (kể cả refresh/logout), role cố định, Users | 11 |
| A | `crm/` | Customers, Contacts, Addresses, Customer groups, Positions | 20 |
| A | `pricing/` | Price lists, Discount policies, Pricing | 14 |
| A | `sales/` | Sale requests, Quotations, Sales orders | 26 |
| A | `approvals/` | Approvals | 5 |
| **A** | | | **76** |
| B | `catalog/` | Products, Categories | 10 |
| B | `procurement/` | Suppliers, Import orders, Product receipts | 18 |
| B | `inventory/` | Warehouse, Inventory, Reservations, Stock adjustments | 16 |
| B | `fulfillment/` | Deliveries, Sale returns | 16 |
| B | `billing/` | Invoices, Payments | 12 |
| B | `reporting/` | Dashboard, Reports | 5 |
| **B** | | | **77** |

## Thứ tự để làm song song

1. A làm Auth/Roles/Users và CRM; B làm Catalog/Suppliers và thiết lập kho. Cùng thống nhất `users`, `products`, `customers`, `warehouses` là ID UUID trước khi tích hợp.
   Riêng role là enum `ADMIN | MANAGER | SALES | PURCHASING | WAREHOUSE | DELIVERY | ACCOUNTANT`, không có `roleId`; A chịu trách nhiệm hợp đồng refresh-token rotation và thu hồi phiên.
2. A làm Pricing/Sale requests/Quotations; B làm Import orders/Receipts/Inventory. Hai bên chốt quy ước tiền, số lượng và transaction trước khi viết Sales orders.
3. A làm Sales orders/Approvals; B làm Reservations/Deliveries/Returns/Billing. Giao điểm phải thống nhất trước: giữ hàng của đơn, dòng giao tham chiếu dòng đơn, hóa đơn tham chiếu đợt giao `DELIVERED`, thanh toán phân bổ theo `invoiceId`.
4. B làm Dashboard/Reports sau khi dữ liệu giao dịch ổn; A hỗ trợ review các phép tính công nợ và đơn bán. Đổi đầu việc nếu một bên bị lệch tải thực tế.

Không chỉnh cùng một file trong lúc làm song song. `src/app.module.ts`, `src/common/`, `src/database/`, `prisma/schema.prisma`, migration và checklist là phần dùng chung: một người mở PR, người kia review trước khi merge. Mỗi feature branch chạy `npm run build:api` và `npm run test:api` từ gốc; merge qua PR thay vì push thẳng `main`.
