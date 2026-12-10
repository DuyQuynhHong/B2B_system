packages = {
    "01 Doanh nghiệp và tài khoản": [
        "Business", "BusinessSetting", "Branch", "Warehouse", "User", "Role", "Permission",
        "RolePermission", "AuthSession", "RegistrationOtpChallenge", "LoginOtpChallenge",
        "PasswordResetToken", "AuditLog", "SupportTicket"],
    "02 Gói dịch vụ": ["SubscriptionPlan", "Subscription", "SubscriptionCheckout", "SubscriptionPayment"],
    "03 Danh mục hàng hóa": ["Product", "ProductCategory", "Brand", "ProductImage", "Combo", "ComboItem"],
    "04 Kho": ["Inventory", "InventoryTransaction", "StockReservation", "StockAdjustment",
               "StockAdjustmentItem", "StockTransfer", "StockTransferItem"],
    "05 Bán hàng": ["Customer", "Order", "OrderItem", "OrderItemComponent", "Payment", "Invoice",
                    "Promotion", "PromotionBranch", "PosPayosMerchant", "PosPayosCheckout"],
    "06 Trả hàng và giao hàng": ["SaleReturn", "ReturnItem", "Refund", "Delivery"],
    "07 Mua hàng": ["Supplier", "SupplierLedgerEntry", "Purchase", "PurchaseItem", "PurchaseInvoiceScan"],
    "08 Quỹ tiền": ["CashbookEntry", "CashSettlement"],
    "09 Nhân sự": ["ShiftTemplate", "EmployeeSchedule", "StaffAttendance", "Holiday"],
    "10 Báo cáo quản lý": ["ManagementDigest"],
}
# Whole-part pairs: (part, whole). The part has no meaning without its whole.
composition = {
    ("OrderItem", "Order"), ("OrderItemComponent", "OrderItem"), ("PurchaseItem", "Purchase"),
    ("ReturnItem", "SaleReturn"), ("StockAdjustmentItem", "StockAdjustment"),
    ("StockTransferItem", "StockTransfer"), ("ComboItem", "Combo"), ("ProductImage", "Product"),
    ("RolePermission", "Role"), ("PromotionBranch", "Promotion"), ("BusinessSetting", "Business"),
}
