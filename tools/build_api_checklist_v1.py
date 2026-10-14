"""Build the agreed v1 API checklist without overwriting the user's source file.

Requires openpyxl: python tools/build_api_checklist_v1.py
"""

from copy import copy
from pathlib import Path

from openpyxl import load_workbook


ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "b2b_api_checklist_final.xlsx"
OUTPUT = ROOT / "b2b_api_checklist_v1_aligned.xlsx"


def replace_text(sheet, old, new):
    for row in sheet:
        for cell in row:
            if isinstance(cell.value, str) and old in cell.value:
                cell.value = cell.value.replace(old, new)


def set_cell_by_id(sheet, api_id, column, value):
    for row in sheet.iter_rows(min_row=2):
        if row[0].value == api_id:
            row[column - 1].value = value
            return
    raise ValueError(f"API #{api_id} not found")


def remove_api_by_id(sheet, api_id):
    for row_number in range(2, sheet.max_row + 1):
        if sheet.cell(row_number, 1).value == api_id:
            sheet.delete_rows(row_number)
            return
    raise ValueError(f"API #{api_id} not found")


def set_type(sheet, name, definition):
    for row in sheet.iter_rows(min_row=2):
        if row[0].value == name:
            row[1].value = definition
            return
    new_row = sheet.max_row + 1
    for column, value in enumerate((name, definition), start=1):
        cell = sheet.cell(new_row, column, value)
        template = sheet.cell(new_row - 1, column)
        if template.has_style:
            cell._style = copy(template._style)
        cell.alignment = copy(template.alignment)


def remove_type(sheet, name):
    for row_number in range(2, sheet.max_row + 1):
        if sheet.cell(row_number, 1).value == name:
            sheet.delete_rows(row_number)
            return
    raise ValueError(f"Type {name} not found")


def add_api(sheet, module, feature, endpoint, method, role, request, response, rule):
    row_number = sheet.max_row + 1
    api_id = max(sheet.cell(row, 1).value for row in range(2, row_number)) + 1
    values = (api_id, module, feature, endpoint, method, role, request, response, rule)
    for column, value in enumerate(values, start=1):
        cell = sheet.cell(row_number, column, value)
        template = sheet.cell(row_number - 1, column)
        if template.has_style:
            cell._style = copy(template._style)
        cell.alignment = copy(template.alignment)


def main():
    workbook = load_workbook(SOURCE)
    api = workbook["API Checklist"]
    types = workbook["Types & Enums"]

    # Match the existing PostgreSQL enum, and keep partial reservations on
    # CONFIRMED orders with explicit shortages instead of WAITING_STOCK.
    for sheet in (api, types):
        replace_text(sheet, "'WAITING_STOCK'|", "")
        replace_text(sheet, "WAITING_STOCK | ", "")
        replace_text(sheet, "'SUBMITTED'|'APPROVED'", "'SUBMITTED'|'QUOTED'|'APPROVED'")
        replace_text(sheet, "SUBMITTED | APPROVED", "SUBMITTED | QUOTED | APPROVED")
        replace_text(sheet, "batchNo:number", "batchNo:string")
        replace_text(sheet, "deliveryDate:ISODate|null; receivedBy", "deliveryDate:ISODate|null; deliveredAt:ISODateTime|null; receivedBy")
        replace_text(sheet, "receivedBy:string|null; shippingAddressId", "receivedBy:string|null; failureReason:string|null; cancelReason:string|null; shippingAddressId")
        replace_text(sheet, "status:'ACTIVE'|'RELEASED'|'CONSUMED'|'EXPIRED'|'CANCELLED'; createdAt", "status:'ACTIVE'|'RELEASED'|'CONSUMED'|'EXPIRED'|'CANCELLED'; releaseReason:string|null; createdAt")
        replace_text(sheet, "requestId:UUID|null; shippingAddressId", "requestId:UUID|null; quotationId:UUID|null; shippingAddressId")
        replace_text(sheet, "{salesOrderId,amount}", "{invoiceId,amount}")
        replace_text(sheet, "role: {id:UUID; name:string}", "role:UserRole")
        replace_text(sheet, "roleId", "role")
    set_cell_by_id(api, 1, 8, "{ success:true; data:AuthResponse }")
    set_cell_by_id(api, 1, 9, "Return a short-lived access token and a rotating opaque refresh token. Never persist the plaintext refresh token.")
    set_cell_by_id(api, 3, 9, "After a successful password change, revoke all refresh-token families and require sign-in again.")
    set_cell_by_id(api, 4, 8, "{ success:true; data:UserRole[] }")
    set_cell_by_id(api, 4, 9, "Return the seven fixed roles; roles have no ID and cannot be created or edited in v1.")
    set_cell_by_id(api, 11, 9, "When the status becomes INACTIVE or LOCKED, revoke all refresh-token families for this user.")
    set_cell_by_id(api, 93, 9, "FULL_ONLY fails on shortage; PARTIAL confirms with shortage quantities and allows later allocation. Ship only fully reserved delivery items.")
    set_cell_by_id(api, 56, 9, "V1 uses exactly one configured default warehouse; return an error if missing or ambiguous.")
    set_cell_by_id(api, 57, 9, "V1 updates the sole warehouse; creating another active warehouse is out of scope.")
    set_cell_by_id(api, 90, 7, "{ customerId,requestId?,quotationId?,shippingAddressId,orderDate,paymentDueDate?,note?,items?:[{productId,quantity,unitPrice?,discountPercent?,taxPercent?}] }")
    set_cell_by_id(api, 90, 9, "If quotationId is provided, quotation must be ACCEPTED and match customer; backend copies items/prices and ignores client items. Otherwise backend calculates totals.")
    set_cell_by_id(api, 97, 8, "{ success:true; data: OrderPaymentSummaryResponse }")
    set_cell_by_id(api, 97, 9, "Order balance differs from issued-invoice receivables; include invoiced and unbilled amounts.")
    set_cell_by_id(api, 23, 8, "{ success:true; data: CustomerReceivableResponse }")
    set_cell_by_id(api, 23, 9, "Receivables are unpaid balances of issued invoices only; exclude DRAFT/VOID invoices and unbilled order value.")
    set_cell_by_id(api, 107, 9, "Persist deliveredAt; set DELIVERED only after successful handover. Draft invoice may then be created for this delivery.")
    set_cell_by_id(api, 108, 9, "Persist failureReason; failed delivery cannot be invoiced. Resolve shipped stock separately before retrying.")
    set_cell_by_id(api, 109, 9, "Before SHIPPED only; persist cancelReason and release related reservations atomically.")
    set_cell_by_id(api, 100, 7, "{ reason:string }")
    set_cell_by_id(api, 100, 9, "V1 releases the entire reservation only; persist releaseReason and update reserved stock atomically.")
    set_cell_by_id(api, 120, 7, "Không có")
    set_cell_by_id(api, 120, 9, "APPROVED only; accept full approved quantities. Restock RESALABLE items only; partial acceptance is out of scope in v1.")
    set_cell_by_id(api, 112, 9, "Each invoiceId must belong to the customer, be issued, and have sufficient balance. No customer credit in v1.")
    set_cell_by_id(api, 113, 9, "PENDING only; allocations reference invoiceId, not salesOrderId.")
    set_cell_by_id(api, 114, 9, "Require sum(allocations) == payment.amount; update invoice paid amounts/status and order payment status atomically.")
    set_cell_by_id(api, 115, 9, "If COMPLETED, reverse invoice allocations and recalculate invoice/order statuses atomically.")
    set_cell_by_id(api, 139, 9, "Receivables include issued invoices only; exclude DRAFT/VOID and unbilled orders.")

    set_type(types, "SaleRequestStatus", "DRAFT | SUBMITTED | QUOTED | APPROVED | REJECTED | CANCELLED")
    set_type(types, "SalesOrderStatus", "DRAFT | CONFIRMED | PROCESSING | PARTIALLY_DELIVERED | DELIVERED | COMPLETED | CANCELLED")
    set_type(types, "PaymentAllocationResponse", "{ id:UUID; invoiceId:UUID; amount:string }")
    set_type(types, "StockReservationResponse", "{ id:UUID; saleOrderItemId:UUID; quantity:string; status:'ACTIVE'|'RELEASED'|'CONSUMED'|'EXPIRED'|'CANCELLED'; releaseReason:string|null; createdAt:ISODateTime }")
    set_type(types, "OrderPaymentSummaryResponse", "{ salesOrderId:UUID; totalAmount:string; invoicedAmount:string; unbilledAmount:string; paidAmount:string; outstandingAmount:string; invoiceOutstandingAmount:string; paymentDueDate:ISODate|null; paymentStatus:'UNPAID'|'PARTIALLY_PAID'|'PAID'|'OVERDUE' }")
    set_type(types, "CustomerReceivableResponse", "{ customerId:UUID; issuedAmount:string; paidAmount:string; outstandingAmount:string; overdueAmount:string; invoices:InvoiceResponse[] }")
    set_type(types, "UserRole", "ADMIN | MANAGER | SALES | PURCHASING | WAREHOUSE | DELIVERY | ACCOUNTANT")
    set_type(types, "AuthResponse", "{ accessToken:string; refreshToken:string; expiresIn:number; user:UserResponse }")
    set_type(types, "RefreshTokenResponse", "{ accessToken:string; refreshToken:string; expiresIn:number }")
    set_type(types, "QuotationStatus", "DRAFT | SENT | ACCEPTED | REJECTED | EXPIRED | CANCELLED")
    set_type(types, "QuotationItemResponse", "{ id:UUID; productId:UUID; quantity:string; unitPrice:string; discountPercent:string; discountAmount:string; taxPercent:string; totalAmount:string }")
    set_type(types, "QuotationResponse", "{ id:UUID; code:string; customerId:UUID; saleRequestId:UUID|null; createdBy:UUID; status:QuotationStatus; validFrom:ISODate; validUntil:ISODate; subtotal:string; discountAmount:string; taxAmount:string; totalAmount:string; note:string|null; rejectionReason:string|null }")
    set_type(types, "QuotationDetailResponse", "extends QuotationResponse; { items:QuotationItemResponse[] }")
    set_type(types, "InvoiceStatus", "DRAFT | ISSUED | PARTIALLY_PAID | PAID | OVERDUE | VOID")
    set_type(types, "InvoiceItemResponse", "{ id:UUID; deliveryItemId:UUID; productId:UUID; quantity:string; unitPrice:string; discountAmount:string; taxAmount:string; totalAmount:string }")
    set_type(types, "InvoiceResponse", "{ id:UUID; code:string; deliveryId:UUID; salesOrderId:UUID; customerId:UUID; invoiceDate:ISODate; dueDate:ISODate; status:InvoiceStatus; subtotal:string; discountAmount:string; taxAmount:string; totalAmount:string; paidAmount:string; outstandingAmount:string; voidReason:string|null }")
    set_type(types, "InvoiceDetailResponse", "extends InvoiceResponse; { items:InvoiceItemResponse[] }")
    for error_code in (
        "QUOTATION_INVALID_STATE",
        "QUOTATION_EXPIRED",
        "INVOICE_DELIVERY_NOT_READY",
        "INVOICE_ALREADY_EXISTS",
        "INVOICE_HAS_PAYMENTS",
    ):
        set_type(types, error_code, "Mã lỗi chuẩn hóa cho API")

    remove_type(types, "RoleResponse")
    remove_api_by_id(api, 5)  # Fixed roles: no create endpoint.
    remove_api_by_id(api, 6)  # Fixed roles: no patch endpoint.

    add_api(
        api, "Auth", "Làm mới access token", "/api/v1/auth/refresh", "POST", "Public",
        "{ refreshToken:string }", "{ success:true; data:RefreshTokenResponse }",
        "Accept one unexpired, unused refresh token; rotate it atomically. Reuse revokes its family. Reject disabled/locked users.",
    )
    add_api(
        api, "Auth", "Đăng xuất", "/api/v1/auth/logout", "POST", "Public",
        "{ refreshToken:string }", "{ success:true; message:string }",
        "Revoke the refresh-token family for the current session; access token remains valid until its short expiry.",
    )

    paginated_quote = "{ success:true; data:QuotationResponse[]; meta:{ page:number; limit:number; total:number; totalPages:number } }"
    quote = "{ success:true; data:QuotationDetailResponse }"
    paginated_invoice = "{ success:true; data:InvoiceResponse[]; meta:{ page:number; limit:number; total:number; totalPages:number } }"
    invoice = "{ success:true; data:InvoiceDetailResponse }"

    quotation_apis = [
        ("Danh sách báo giá", "/api/v1/quotations", "GET", "SALES, MANAGER, ADMIN", "Query { page?,limit?,customerId?,saleRequestId?,status?,validOn? }", paginated_quote, "Filter by status and validity; paginate."),
        ("Chi tiết báo giá", "/api/v1/quotations/:id", "GET", "SALES, MANAGER, ADMIN", "Path { id:UUID }", quote, "Include immutable priced item snapshot."),
        ("Tạo báo giá", "/api/v1/quotations", "POST", "SALES, MANAGER", "{ customerId,saleRequestId?,validFrom,validUntil,note?,items:[{productId,quantity,discountPercent?,taxPercent?}] }", quote, "Create DRAFT; resolve unit price and all totals on server; sale request must belong to same customer."),
        ("Cập nhật báo giá nháp", "/api/v1/quotations/:id", "PATCH", "SALES, MANAGER", "{ validFrom?,validUntil?,note?,items?:[{productId,quantity,discountPercent?,taxPercent?}] }", quote, "DRAFT only; recalculate totals and validate validUntil >= validFrom."),
        ("Gửi báo giá", "/api/v1/quotations/:id/send", "POST", "SALES, MANAGER", "Không có", quote, "DRAFT -> SENT; related sale request becomes QUOTED."),
        ("Khách chấp nhận báo giá", "/api/v1/quotations/:id/accept", "POST", "SALES, MANAGER", "Không có", quote, "SENT -> ACCEPTED; reject if validity has expired."),
        ("Khách từ chối báo giá", "/api/v1/quotations/:id/reject", "POST", "SALES, MANAGER", "{ reason:string }", quote, "SENT -> REJECTED; persist rejectionReason."),
        ("Hủy báo giá", "/api/v1/quotations/:id/cancel", "POST", "SALES, MANAGER", "{ reason:string }", quote, "DRAFT/SENT only; block if used by a sales order."),
    ]
    for feature, endpoint, method, role, request, response, rule in quotation_apis:
        add_api(api, "Quotations", feature, endpoint, method, role, request, response, rule)

    invoice_apis = [
        ("Danh sách hóa đơn", "/api/v1/invoices", "GET", "ACCOUNTANT, SALES, MANAGER, ADMIN", "Query { page?,limit?,customerId?,salesOrderId?,deliveryId?,status?,fromDate?,toDate? }", paginated_invoice, "Only ISSUED/PARTIALLY_PAID/OVERDUE balances enter receivables."),
        ("Chi tiết hóa đơn", "/api/v1/invoices/:id", "GET", "ACCOUNTANT, SALES, MANAGER, ADMIN", "Path { id:UUID }", invoice, "Items contain deliveryItemId for traceability."),
        ("Tạo hóa đơn theo đợt giao", "/api/v1/deliveries/:deliveryId/invoices", "POST", "ACCOUNTANT, MANAGER", "{ invoiceDate:ISODate,dueDate:ISODate }", invoice, "DELIVERED only; one non-VOID invoice per delivery; derive customer/order/items/prices/totals on server."),
        ("Sửa ngày hóa đơn nháp", "/api/v1/invoices/:id", "PATCH", "ACCOUNTANT, MANAGER", "{ invoiceDate?,dueDate? }", invoice, "DRAFT only; do not allow editing item quantities/prices independently of delivery/order."),
        ("Phát hành hóa đơn", "/api/v1/invoices/:id/issue", "POST", "ACCOUNTANT, MANAGER", "Không có", invoice, "DRAFT -> ISSUED; delivery must remain DELIVERED; validate date and totals in one transaction."),
        ("Hủy hóa đơn", "/api/v1/invoices/:id/void", "POST", "ACCOUNTANT, MANAGER", "{ reason:string }", invoice, "Only when paidAmount = 0; persist voidReason; previous invoice stays for audit and delivery may be invoiced again."),
    ]
    for feature, endpoint, method, role, request, response, rule in invoice_apis:
        add_api(api, "Invoices", feature, endpoint, method, role, request, response, rule)

    if api.auto_filter.ref:
        api.auto_filter.ref = f"A1:I{api.max_row}"
    if types.auto_filter.ref:
        types.auto_filter.ref = f"A1:B{types.max_row}"

    seen = set()
    for row in api.iter_rows(min_row=2, values_only=True):
        key = (row[4], row[3])
        if key in seen:
            raise ValueError(f"Duplicate method and endpoint: {key}")
        seen.add(key)
    for sheet in (api, types):
        for row in sheet.iter_rows(values_only=True):
            if any("WAITING_STOCK" in str(value) for value in row if value is not None):
                raise ValueError("Removed status remains in workbook")

    workbook.save(OUTPUT)
    print(f"Saved {OUTPUT.name}: {api.max_row - 1} APIs, {types.max_row - 1} types/enums")


if __name__ == "__main__":
    main()
