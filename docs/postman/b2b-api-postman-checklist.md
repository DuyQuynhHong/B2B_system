# B2B System - danh sach API de test Postman

Tai lieu nay duoc tao tu toan bo controller trong `backend/src`, batch API hien co.
Prefix chung cua moi endpoint la `/api/v1`.

## 1. Cau hinh Postman

### Environment

```text
baseUrl = http://localhost:3000/api/v1
accessToken =
refreshToken =
```

Moi API o cac nhom co danh dau Auth yeu cau header:

```text
Authorization: Bearer {{accessToken}}
Content-Type: application/json
```

Swagger khi backend chay o development:

```text
http://localhost:3000/api/docs
```

Chay backend:

```powershell
npm.cmd run dev:api
```

Hoac:

```powershell
npm.cmd run db:seed:demo
npm.cmd run start:api:demo
```

Mat khau tai khoan demo nam trong `backend/.env.demo`, trong bien `DEMO_SEED_PASSWORD`.
Khong commit hoac gui file nay trong yeu cau/bug report.

Ten tai khoan demo:

```text
admin
manager
sales01, sales02, sales03
purchasing01, purchasing02
warehouse01, warehouse02
delivery01
accountant01
sales.locked
sales.inactive
```

### Dang nhap

`POST {{baseUrl}}/auth/login`

```json
{
  "username": "admin",
  "password": "<DEMO_SEED_PASSWORD>"
}
```

Lay `accessToken` va `refreshToken` tu response. Luong response thanh cong chung:

```json
{
  "success": true,
  "data": {}
}
```

Danh sach dung:

```json
{
  "success": true,
  "data": [],
  "meta": {
    "page": 1,
    "limit": 20,
    "total": 0,
    "totalPages": 0
  }
}
```

Loi dung:

```json
{
  "success": false,
  "statusCode": 400,
  "code": "VALIDATION_ERROR",
  "message": "Validation failed",
  "details": []
}
```

## 2. Health

Khong can dang nhap.

| Method | Endpoint | Mo ta |
|---|---|---|
| GET | `/health` | API process dang chay |
| GET | `/health/ready` | Database san sang |

## 3. Authentication

| Method | Endpoint | Auth | Mo ta |
|---|---|---|---|
| POST | `/auth/login` | Khong | Dang nhap; tra access token va refresh token |
| GET | `/auth/me` | Bearer | Lay user hien tai |
| POST | `/auth/change-password` | Bearer | Doi mat khau; thu hoi session hien tai |
| POST | `/auth/logout` | Bearer | Thu hoi refresh family |
| POST | `/auth/forgot-password` | Khong | Yeu cau gui link dat lai mat khau |
| POST | `/auth/reset-password/:token` | Khong | Dat lai mat khau bang token |
| POST | `/auth/refresh` | Khong | Xoay access/refresh token |

Change password:

```json
{
  "currentPassword": "OldPassword123",
  "newPassword": "NewPassword123"
}
```

Forgot password:

```json
{
  "email": "admin@example.com"
}
```

Reset password:

```json
{
  "newPassword": "NewPassword123"
}
```

Refresh/logout:

```json
{
  "refreshToken": "{{refreshToken}}"
}
```

## 4. Identity va roles

| Method | Endpoint | Roles |
|---|---|---|
| GET | `/roles` | Moi role dang nhap |
| GET | `/users` | ADMIN, MANAGER |
| GET | `/users/:id` | ADMIN, MANAGER |
| POST | `/users` | ADMIN |
| PATCH | `/users/:id` | ADMIN |
| PATCH | `/users/:id/status` | ADMIN |

Create user:

```json
{
  "username": "sales-test",
  "password": "StrongPassword123",
  "fullName": "Nhan Vien Test",
  "email": "sales-test@example.com",
  "phone": "0900000000",
  "role": "SALES",
  "status": "ACTIVE"
}
```

## 5. CRM

### Customer groups

| Method | Endpoint | Roles |
|---|---|---|
| GET | `/customer-groups` | SALES, MANAGER, ADMIN |
| POST | `/customer-groups` | SALES, MANAGER, ADMIN |
| PATCH | `/customer-groups/:id` | SALES, MANAGER, ADMIN |

### Positions

| Method | Endpoint | Roles |
|---|---|---|
| GET | `/positions` | SALES, MANAGER, ADMIN |
| POST | `/positions` | SALES, MANAGER, ADMIN |
| PATCH | `/positions/:id` | SALES, MANAGER, ADMIN |

### Customers

| Method | Endpoint | Roles |
|---|---|---|
| GET | `/customers` | SALES, ACCOUNTANT, MANAGER, ADMIN |
| GET | `/customers/:id` | SALES, ACCOUNTANT, MANAGER, ADMIN |
| POST | `/customers` | SALES, MANAGER, ADMIN |
| PATCH | `/customers/:id` | SALES, MANAGER, ADMIN |
| PATCH | `/customers/:id/status` | MANAGER, ADMIN |
| GET | `/customers/:id/receivables` | SALES, ACCOUNTANT, MANAGER, ADMIN |

### Customer contacts

| Method | Endpoint | Roles |
|---|---|---|
| GET | `/customers/:customerId/contacts` | SALES, MANAGER, ADMIN |
| POST | `/customers/:customerId/contacts` | SALES, MANAGER, ADMIN |
| PATCH | `/customers/:customerId/contacts/:id` | SALES, MANAGER, ADMIN |
| DELETE | `/customers/:customerId/contacts/:id` | SALES, MANAGER, ADMIN |

### Customer addresses

| Method | Endpoint | Roles |
|---|---|---|
| GET | `/customers/:customerId/addresses` | SALES, MANAGER, ADMIN |
| POST | `/customers/:customerId/addresses` | SALES, MANAGER, ADMIN |
| PATCH | `/customers/:customerId/addresses/:id` | SALES, MANAGER, ADMIN |
| DELETE | `/customers/:customerId/addresses/:id` | SALES, MANAGER, ADMIN |

## 6. Catalog

### Product categories

| Method | Endpoint | Roles |
|---|---|---|
| GET | `/product-categories` | SALES, PURCHASING, WAREHOUSE, MANAGER, ADMIN |
| POST | `/product-categories` | MANAGER, ADMIN |
| PATCH | `/product-categories/:id` | MANAGER, ADMIN |
| PATCH | `/product-categories/:id/status` | MANAGER, ADMIN |

### Products

| Method | Endpoint | Roles |
|---|---|---|
| GET | `/products` | SALES, PURCHASING, WAREHOUSE, MANAGER, ADMIN |
| GET | `/products/:id` | SALES, PURCHASING, WAREHOUSE, MANAGER, ADMIN |
| POST | `/products` | MANAGER, ADMIN |
| PATCH | `/products/:id` | MANAGER, ADMIN |
| PATCH | `/products/:id/status` | MANAGER, ADMIN |
| GET | `/products/:id/inventory` | SALES, PURCHASING, WAREHOUSE, MANAGER, ADMIN |

## 7. Pricing

### Price lists

| Method | Endpoint | Roles |
|---|---|---|
| GET | `/price-lists` | SALES, MANAGER, ADMIN |
| GET | `/price-lists/:id` | SALES, MANAGER, ADMIN |
| POST | `/price-lists` | MANAGER, ADMIN |
| PATCH | `/price-lists/:id` | MANAGER, ADMIN |
| PUT | `/price-lists/:id/items` | MANAGER, ADMIN |
| PATCH | `/price-lists/:id/status` | MANAGER, ADMIN |

### Discount policies

| Method | Endpoint | Roles |
|---|---|---|
| GET | `/discount-policies` | SALES, MANAGER, ADMIN |
| GET | `/discount-policies/:id` | SALES, MANAGER, ADMIN |
| POST | `/discount-policies` | MANAGER, ADMIN |
| PATCH | `/discount-policies/:id` | MANAGER, ADMIN |
| PATCH | `/discount-policies/:id/status` | MANAGER, ADMIN |

### Resolve pricing

| Method | Endpoint | Roles |
|---|---|---|
| POST | `/pricing/resolve` | SALES, MANAGER, ADMIN |

```json
{
  "customerId": "UUID",
  "priceDate": "2026-11-05",
  "items": [
    {
      "productId": "UUID",
      "quantity": "10.000"
    }
  ]
}
```

## 8. Procurement

### Suppliers

| Method | Endpoint | Roles |
|---|---|---|
| GET | `/suppliers` | PURCHASING, MANAGER, ADMIN |
| GET | `/suppliers/:id` | PURCHASING, MANAGER, ADMIN |
| POST | `/suppliers` | PURCHASING, MANAGER, ADMIN |
| PATCH | `/suppliers/:id` | PURCHASING, MANAGER, ADMIN |
| PATCH | `/suppliers/:id/status` | MANAGER, ADMIN |

### Import orders

| Method | Endpoint | Roles |
|---|---|---|
| GET | `/import-orders` | PURCHASING, WAREHOUSE, MANAGER, ADMIN |
| GET | `/import-orders/:id` | PURCHASING, WAREHOUSE, MANAGER, ADMIN |
| POST | `/import-orders` | PURCHASING, MANAGER, ADMIN |
| PATCH | `/import-orders/:id` | PURCHASING, MANAGER, ADMIN |
| POST | `/import-orders/:id/submit` | PURCHASING |
| POST | `/import-orders/:id/approve` | MANAGER |
| POST | `/import-orders/:id/cancel` | PURCHASING, MANAGER |

Create:

```json
{
  "supplierId": "UUID",
  "orderDate": "2026-11-03",
  "expectedDate": "2026-11-10",
  "note": "Giao hang buoi sang",
  "items": [
    {
      "productId": "UUID",
      "quantity": "10.125",
      "unitPrice": "12500.5000"
    }
  ]
}
```

Submit/approve:

```json
{
  "note": "Chap nhan yeu cau"
}
```

Cancel:

```json
{
  "reason": "Nha cung cap huy don"
}
```

### Product receipts

| Method | Endpoint | Roles |
|---|---|---|
| GET | `/product-receipts` | WAREHOUSE, PURCHASING, MANAGER, ADMIN |
| GET | `/product-receipts/:id` | WAREHOUSE, PURCHASING, MANAGER, ADMIN |
| POST | `/product-receipts` | WAREHOUSE |
| PATCH | `/product-receipts/:id` | WAREHOUSE |
| POST | `/product-receipts/:id/post` | WAREHOUSE |
| POST | `/product-receipts/:id/cancel` | WAREHOUSE, MANAGER |

Create:

```json
{
  "importOrderId": "UUID",
  "receivedDate": "2026-11-05",
  "note": "Kiem tra nguyen kien",
  "items": [
    {
      "importOrderItemId": "UUID",
      "quantity": "10.125",
      "note": null
    }
  ]
}
```

Post khong can body. Cancel:

```json
{
  "reason": "Phieu nhap khong dung hang"
}
```

## 9. Warehouse va inventory

| Method | Endpoint | Roles |
|---|---|---|
| GET | `/warehouse` | Authenticated |
| PATCH | `/warehouse` | MANAGER, ADMIN |
| GET | `/inventory` | SALES, WAREHOUSE, PURCHASING, MANAGER, ADMIN |
| GET | `/inventory/:productId` | SALES, WAREHOUSE, PURCHASING, MANAGER, ADMIN |
| POST | `/inventory/check-availability` | SALES, MANAGER, ADMIN |
| GET | `/inventory-transactions` | WAREHOUSE, MANAGER, ADMIN |

Availability:

```json
{
  "items": [
    {
      "productId": "UUID",
      "quantity": "5.000"
    }
  ]
}
```

Warehouse update:

```json
{
  "code": "MAIN",
  "name": "Kho trung tam",
  "address": "Dia chi kho",
  "status": "ACTIVE"
}
```

## 10. Inventory adjustments

| Method | Endpoint | Roles |
|---|---|---|
| GET | `/stock-adjustments` | WAREHOUSE, MANAGER, ADMIN |
| GET | `/stock-adjustments/:id` | WAREHOUSE, MANAGER, ADMIN |
| POST | `/stock-adjustments` | WAREHOUSE |
| PATCH | `/stock-adjustments/:id` | WAREHOUSE |
| POST | `/stock-adjustments/:id/submit-approval` | WAREHOUSE |
| POST | `/stock-adjustments/:id/post` | WAREHOUSE, MANAGER |
| POST | `/stock-adjustments/:id/cancel` | WAREHOUSE, MANAGER |

Create:

```json
{
  "reason": "Kiem ke cuoi ky",
  "items": [
    {
      "productId": "UUID",
      "actualQuantity": "20.000"
    }
  ]
}
```

## 11. Stock reservations

| Method | Endpoint | Roles |
|---|---|---|
| GET | `/stock-reservations` | SALES, WAREHOUSE, MANAGER, ADMIN |
| GET | `/stock-reservations/:id` | SALES, WAREHOUSE, MANAGER, ADMIN |
| POST | `/stock-reservations/:id/release` | SALES, WAREHOUSE, MANAGER |

Release:

```json
{
  "reason": "Don hang khong con phat sinh"
}
```

## 12. Sale requests cua khach hang

| Method | Endpoint | Roles |
|---|---|---|
| GET | `/sale-requests` | SALES, MANAGER, ADMIN |
| GET | `/sale-requests/:id` | SALES, MANAGER, ADMIN |
| POST | `/sale-requests` | SALES, MANAGER, ADMIN |
| PATCH | `/sale-requests/:id` | SALES, MANAGER, ADMIN |
| POST | `/sale-requests/:id/submit` | SALES |
| POST | `/sale-requests/:id/approve` | SALES, MANAGER |
| POST | `/sale-requests/:id/reject` | SALES, MANAGER |
| POST | `/sale-requests/:id/cancel` | SALES, MANAGER |

Create:

```json
{
  "requestedByContactId": "UUID",
  "requestedDate": "2026-11-05",
  "note": "Nhu cau thang nay",
  "items": [
    {
      "productId": "UUID",
      "quantity": "5.000",
      "note": null
    }
  ]
}
```

Submit:

```json
{}
```

Approve:

```json
{
  "note": "Da duyet"
}
```

Reject/cancel:

```json
{
  "reason": "Khong con nhu cau"
}
```

## 13. Quotations

| Method | Endpoint | Roles |
|---|---|---|
| GET | `/quotations` | SALES, MANAGER, ADMIN |
| GET | `/quotations/:id` | SALES, MANAGER, ADMIN |
| POST | `/quotations` | SALES, MANAGER |
| PATCH | `/quotations/:id` | SALES, MANAGER |
| POST | `/quotations/:id/send` | SALES, MANAGER |
| POST | `/quotations/:id/accept` | SALES, MANAGER |
| POST | `/quotations/:id/reject` | SALES, MANAGER |
| POST | `/quotations/:id/cancel` | SALES, MANAGER |

Create:

```json
{
  "customerId": "UUID",
  "saleRequestId": "UUID",
  "validFrom": "2026-11-05",
  "validUntil": "2026-12-05",
  "items": [
    {
      "productId": "UUID",
      "quantity": "10.000",
      "discountPercent": "5.00",
      "taxPercent": "8.00"
    }
  ]
}
```

Send/accept/cancel action co the dung body `{}`; reject/cancel reject reason dung:

```json
{
  "reason": "Khach da doi yeu cau"
}
```

## 14. Sales orders

| Method | Endpoint | Roles |
|---|---|---|
| GET | `/sales-orders` | SALES, WAREHOUSE, ACCOUNTANT, MANAGER, ADMIN |
| GET | `/sales-orders/:id` | SALES, WAREHOUSE, ACCOUNTANT, MANAGER, ADMIN |
| POST | `/sales-orders` | SALES, MANAGER |
| PATCH | `/sales-orders/:id` | SALES, MANAGER |
| GET | `/sales-orders/:id/stock-check` | SALES, MANAGER |
| POST | `/sales-orders/:id/confirm` | SALES, MANAGER |
| POST | `/sales-orders/:id/allocate-stock` | SALES, WAREHOUSE, MANAGER |
| POST | `/sales-orders/:id/cancel` | SALES, MANAGER |
| POST | `/sales-orders/:id/complete` | SALES, MANAGER |
| GET | `/sales-orders/:id/payment-summary` | SALES, ACCOUNTANT, MANAGER, ADMIN |

Create tu quotation:

```json
{
  "customerId": "UUID",
  "quotationId": "UUID",
  "shippingAddressId": "UUID",
  "orderDate": "2026-11-05",
  "paymentDueDate": "2026-12-05"
}
```

Create khong quotation:

```json
{
  "customerId": "UUID",
  "shippingAddressId": "UUID",
  "orderDate": "2026-11-05",
  "items": [
    {
      "productId": "UUID",
      "quantity": "10.000",
      "unitPrice": "82000.0000",
      "discountPercent": "0",
      "taxPercent": "8"
    }
  ]
}
```

Confirm:

```json
{
  "reservationStrategy": "FULL_ONLY"
}
```

Hoac `"reservationStrategy": "PARTIAL"`.

Cancel:

```json
{
  "reason": "Khach huy don"
}
```

Allocate va complete dung body `{}`.

## 15. Deliveries

| Method | Endpoint | Roles |
|---|---|---|
| GET | `/deliveries` | SALES, WAREHOUSE, DELIVERY, MANAGER, ADMIN |
| GET | `/deliveries/:id` | SALES, WAREHOUSE, DELIVERY, MANAGER, ADMIN |
| POST | `/sales-orders/:salesOrderId/deliveries` | WAREHOUSE, SALES, MANAGER |
| PATCH | `/deliveries/:id` | WAREHOUSE, SALES, MANAGER |
| POST | `/deliveries/:id/prepare` | WAREHOUSE |
| POST | `/deliveries/:id/ship` | WAREHOUSE |
| POST | `/deliveries/:id/deliver` | DELIVERY, WAREHOUSE |
| POST | `/deliveries/:id/fail` | DELIVERY, WAREHOUSE |
| POST | `/deliveries/:id/cancel` | WAREHOUSE, SALES, MANAGER |

Create delivery:

```json
{
  "assignedTo": "UUID",
  "deliveryDate": "2026-11-06",
  "items": [
    {
      "saleOrderItemId": "UUID",
      "quantity": "4.000"
    }
  ]
}
```

Bàn giao:

```json
{
  "receivedBy": "Nguyen Van A",
  "deliveredAt": "2026-11-06T09:30:00+07:00",
  "note": "Da giao tai quay"
}
```

Giao that bai:

```json
{
  "reason": "Nguoi nhan khong co tai dia diem"
}
```

Huy:

```json
{
  "reason": "Chua san sang van chuyen"
}
```

Prepare/ship dung body `{}`.

## 16. Sale returns

| Method | Endpoint | Roles |
|---|---|---|
| GET | `/sale-returns` | SALES, WAREHOUSE, MANAGER, ADMIN |
| GET | `/sale-returns/:id` | SALES, WAREHOUSE, MANAGER, ADMIN |
| POST | `/sale-returns` | SALES, MANAGER |
| POST | `/sale-returns/:id/submit-approval` | SALES |
| POST | `/sale-returns/:id/receive` | WAREHOUSE |
| POST | `/sale-returns/:id/complete` | SALES, MANAGER |
| POST | `/sale-returns/:id/cancel` | SALES, MANAGER |

Create:

```json
{
  "salesOrderId": "UUID",
  "reason": "Hang khong dung yeu cau",
  "items": [
    {
      "salesOrderItemId": "UUID",
      "quantity": "2.000",
      "condition": "RESALABLE",
      "note": null
    }
  ]
}
```

Receive:

```json
{
  "receivedDate": "2026-11-07",
  "items": [
    {
      "productId": "UUID",
      "quantity": "2.000",
      "condition": "RESALABLE"
    }
  ]
}
```

## 17. Approvals

| Method | Endpoint | Roles |
|---|---|---|
| GET | `/approval-requests` | SALES, PURCHASING, WAREHOUSE, DELIVERY, ACCOUNTANT, MANAGER, ADMIN |
| GET | `/approval-requests/:id` | SALES, PURCHASING, WAREHOUSE, DELIVERY, ACCOUNTANT, MANAGER, ADMIN |
| POST | `/approval-requests/:id/approve` | MANAGER |
| POST | `/approval-requests/:id/reject` | MANAGER |
| POST | `/approval-requests/:id/cancel` | SALES, PURCHASING, WAREHOUSE, DELIVERY, ACCOUNTANT, MANAGER |

Approve:

```json
{
  "note": "Da duyet"
}
```

Reject/cancel:

```json
{
  "reason": "Thong tin chua du"
}
```

## 18. Invoices

| Method | Endpoint | Roles |
|---|---|---|
| GET | `/invoices` | ACCOUNTANT, SALES, MANAGER, ADMIN |
| GET | `/invoices/:id` | ACCOUNTANT, SALES, MANAGER, ADMIN |
| PATCH | `/invoices/:id` | ACCOUNTANT, MANAGER |
| POST | `/invoices/:id/issue` | ACCOUNTANT, MANAGER |
| POST | `/invoices/:id/void` | ACCOUNTANT, MANAGER |
| POST | `/deliveries/:deliveryId/invoices` | ACCOUNTANT, MANAGER |

Create from delivery:

```json
{
  "invoiceDate": "2026-11-07",
  "dueDate": "2026-12-07"
}
```

Update draft:

```json
{
  "invoiceDate": "2026-11-07",
  "dueDate": "2026-12-07"
}
```

Issue:

```json
{}
```

Void:

```json
{
  "reason": "Lap sai thong tin"
}
```

## 19. Reports va dashboard

| Method | Endpoint | Roles |
|---|---|---|
| GET | `/reports/sales` | SALES, ACCOUNTANT, MANAGER, ADMIN |
| GET | `/reports/purchases` | PURCHASING, ACCOUNTANT, MANAGER, ADMIN |
| GET | `/reports/inventory` | WAREHOUSE, PURCHASING, MANAGER, ADMIN |
| GET | `/reports/receivables` | SALES, ACCOUNTANT, MANAGER, ADMIN |
| GET | `/dashboard/overview` | SALES, PURCHASING, WAREHOUSE, DELIVERY, ACCOUNTANT, MANAGER, ADMIN |

Sales report query:

```text
?fromDate=2026-11-01&toDate=2026-11-30&groupBy=day&customerId=&productId=
```

Purchases report query:

```text
?fromDate=2026-11-01&toDate=2026-11-30&supplierId=&productId=
```

Inventory report query:

```text
?categoryId=&lowStock=true
```

Receivables report query:

```text
?customerId=&overdueOnly=true&asOfDate=2026-11-30
```

Dashboard query:

```text
?fromDate=2026-11-01&toDate=2026-11-30
```

## 20. List/query parameters dung chung

Phan lon endpoint danh sach ho tro cac tham so sau neu co nghiep vu lien quan:

```text
page=1
limit=20
keyword=
status=
customerId=
supplierId=
productId=
fromDate=2026-11-01
toDate=2026-11-30
```

Mot so query cu the:

- Inventory: `categoryId`, `lowStock`
- Inventory transactions: `productId`, `type`, `referenceType`, `referenceId`, `from`, `to`
- Approvals: `entityType`, `status`, `requesterId`, `from`, `to`
- Invoices: `salesOrderId`, `deliveryId`
- Sales requests: `customerId`, `contactId`, `status`
- Sales orders: `customerId`, `quotationId`, `status`, `paymentStatus`
- Deliveries: `salesOrderId`, `status`, `assignedTo`
- Returns: `salesOrderId`, `status`
- Import orders: `supplierId`, `status`, `fromDate`, `toDate`

## 21. Thu tu test de nghi

1. Health: `/health`, `/health/ready`.
2. Dang nhap bang `admin`, sau do thu role phu.
3. Tao Customer Group, Position, Customer, Contact, Address.
4. Tao Category va Product.
5. Cau hinh Warehouse va kiem tra Inventory.
6. Tao Supplier, Import Order, nhan kho bang Product Receipt.
7. Tao Sale Request, tao Quotation, tao Sales Order.
8. Confirm/allocate stock va tao Delivery.
9. Prepare, ship, deliver delivery.
10. Tao invoice, issue, void neu can.
11. Tao sale return va nhan tra hang.
12. Tao stock adjustment, submit approval, manager approve, warehouse post.
13. Kiem tra approval list/action va reports/dashboard.
14. Test 401 bang cach bo Authorization.
15. Test 403 bang cach dang nhap tai khoan sai role.

## 22. Tong ket pham vi da kiem ke

Controller hien co duoc quet trong:

- `backend/src/health`
- `backend/src/modules/identity`
- `backend/src/modules/crm`
- `backend/src/modules/catalog`
- `backend/src/modules/pricing`
- `backend/src/modules/procurement`
- `backend/src/modules/inventory`
- `backend/src/modules/sales`
- `backend/src/modules/fulfillment`
- `backend/src/modules/approvals`
- `backend/src/modules/billing`
- `backend/src/modules/reporting`

Frontend chi goi backend qua route proxy `/api/backend/[...path]`; khong co REST endpoint rieng ben Next.js ngoai proxy nay.
