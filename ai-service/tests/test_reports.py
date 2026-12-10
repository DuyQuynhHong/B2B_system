import unittest
from datetime import date

from agent.contracts import AgentError
from agent.ikiot import Actor
from agent.reports import business_report

everyone = Actor("u", "b", frozenset({
    "reports.customers", "reports.employees", "reports.products", "orders.read", "reports.inventory",
    "reports.purchases", "reports.sales", "reports.branches", "suppliers.read"}))
november = (date(2026, 11, 1), date(2026, 11, 30))


class FakeReports:
    def __init__(self, routes, too_large_days=None):
        self.routes, self.too_large_days, self.calls = routes, too_large_days, []

    async def request(self, method, path, params=None, **_):
        params = params or {}
        self.calls.append((path, params))
        if self.too_large_days and "from" in params:
            days = (date.fromisoformat(params["to"]) - date.fromisoformat(params["from"])).days + 1
            if days > self.too_large_days:
                raise AgentError(400, "RESULT_TOO_LARGE", "too large")
        value = self.routes[path]
        return {"data": value(params) if callable(value) else value}


class ReportTests(unittest.IsolatedAsyncioTestCase):
    async def test_top_customers_ranking_with_share_and_walk_in(self):
        groups = [{"key": f"c{i}", "name": f"Khách {i}", "count": i, "amount": str(i * 100000)} for i in range(1, 13)]
        groups.append({"key": None, "name": "Khách lẻ", "count": 50, "amount": "300000"})
        api = FakeReports({"reports/customers": groups})
        result = await business_report(api, everyone, "top_customers", {}, "Toàn chuỗi", november, 3)
        text = result["text"]
        self.assertIn("1. Khách 12: 1.200.000 đ (12 đơn)", text)
        self.assertIn("3. Khách 10: 1.000.000 đ (10 đơn)", text)
        self.assertIn("Top 3 chiếm 42% tổng 7.800.000 đ của 12 khách hàng.", text)
        self.assertIn("Ngoài ra khách vãng lai (không lưu thông tin): 300.000 đ (50 đơn).", text)

    async def test_oversized_period_is_split_and_merged(self):
        def by_half(params):
            return [{"key": "c1", "name": "An", "count": 1, "amount": "100000"}]
        api = FakeReports({"reports/customers": by_half}, too_large_days=16)
        result = await business_report(api, everyone, "top_customers", {}, "", november)
        self.assertIn("1. An: 200.000 đ (2 đơn)", result["text"])

    async def test_orders_by_status_and_cancel_rate(self):
        api = FakeReports({"reports/order-status": [
            {"status": "COMPLETED", "count": 80, "amount": "8000000"},
            {"status": "CANCELLED", "count": 20, "amount": "1000000"}]})
        result = await business_report(api, everyone, "orders_by_status", {}, "", november)
        self.assertIn("100 đơn được tạo từ 01/11/2026 đến 30/11/2026", result["text"])
        self.assertIn("- hoàn thành: 80 đơn, 8.000.000 đ (80%)", result["text"])
        self.assertIn("Tỉ lệ hủy: 20%.", result["text"])

    async def test_inventory_value_falls_back_to_each_warehouse(self):
        def valuation(params):
            if "warehouseId" not in params:
                raise AgentError(400, "RESULT_TOO_LARGE", "too large")
            return {"stockValue": "1000000" if params["warehouseId"] == "w1" else "2500000", "items": []}

        class Api(FakeReports):
            async def request(self, method, path, params=None, **_):
                if path == "reports/inventory":
                    return {"data": valuation(params or {})}
                return await super().request(method, path, params)

        api = Api({"warehouses": [{"id": "w1"}, {"id": "w2"}]})
        result = await business_report(api, everyone, "inventory_value", {}, "Toàn chuỗi", None)
        self.assertIn("Giá trị tồn kho hiện tại: 3.500.000 đ", result["text"])

    async def test_inventory_value_and_period_requirement(self):
        api = FakeReports({"reports/inventory": {"stockValue": "15000000", "asOf": "2026-12-10", "historical": False,
                                                 "items": [{"productName": "Sữa", "warehouseName": "Kho Q7",
                                                            "quantity": "10", "stockValue": "500000"}]}})
        result = await business_report(api, everyone, "inventory_value", {}, "Toàn chuỗi", None)
        self.assertIn("Giá trị tồn kho hiện tại: 15.000.000 đ (1 dòng tồn)", result["text"])
        self.assertIn("1. Sữa – Kho Q7: 10 → 500.000 đ", result["text"])
        missing = await business_report(api, everyone, "sales_summary", {}, "", None)
        self.assertEqual(missing["status"], "insufficient")

    async def test_purchases_by_supplier_fills_names(self):
        api = FakeReports({
            "reports/purchases": {"count": 3, "subtotal": "900", "discount": "0", "tax": "0", "total": "900000",
                                  "receivedTotal": "600000",
                                  "suppliers": [{"key": "s1", "name": None, "count": 2, "amount": "700000"},
                                                {"key": "s2", "name": None, "count": 1, "amount": "200000"}]},
            "suppliers": [{"id": "s1", "name": "Vinamilk"}, {"id": "s2", "name": "TH"}]})
        result = await business_report(api, everyone, "purchases_by_supplier", {}, "", november)
        self.assertIn("3 phiếu, tổng 900.000 đ, đã nhận 600.000 đ", result["text"])
        self.assertIn("1. Vinamilk: 700.000 đ (2 phiếu)", result["text"])

    async def test_branch_performance_and_sales_summary(self):
        api = FakeReports({
            "reports/branches": [
                {"branchId": "b1", "name": "Quận 1", "orders": 10, "revenue": "3000000", "refunded": "0", "netRevenue": "3000000"},
                {"branchId": "b7", "name": "Quận 7", "orders": 30, "revenue": "7500000", "refunded": "500000", "netRevenue": "7000000"}],
            "reports/sales": {"completedOrders": 40, "returnedOrders": 2, "purchasingCustomers": 25,
                              "grossRevenue": "10500000", "netRevenue": "10000000", "grossProfit": "3000000"}})
        branches = await business_report(api, everyone, "branch_performance", {}, "", november)
        self.assertIn("1. Quận 7: 7.000.000 đ (70%), 30 đơn, hoàn trả 500.000 đ", branches["text"])
        sales = await business_report(api, everyone, "sales_summary", {}, "", november)
        self.assertIn("- Giá trị trung bình mỗi đơn: 262.500 đ", sales["text"])
        self.assertIn("- Lãi gộp: 3.000.000 đ", sales["text"])

    async def test_permission_is_checked(self):
        with self.assertRaises(AgentError):
            await business_report(FakeReports({}), Actor("u", "b", frozenset()), "top_customers", {}, "", november)


if __name__ == "__main__":
    unittest.main()
