import unittest
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

from agent.contracts import Question, normalize
from agent.forecast import horizon, stock_forecast
from agent.ikiot import Actor
from agent.operations import forecast_question
from tests.test_records import FakeList
from tests.test_stock import inv

now = datetime.now(ZoneInfo("Asia/Ho_Chi_Minh"))


def sale(i, product, warehouse, quantity, days_ago):
    return {"id": f"t{i}", "type": "SALE_OUT", "productId": product, "warehouseId": warehouse,
            "quantity": str(-quantity), "createdAt": (now - timedelta(days=days_ago)).isoformat()}


class SalesList(FakeList):
    async def request(self, method, path, params=None, **kwargs):
        if path != "inventory/transactions":
            return await super().request(method, path, params, **kwargs)
        params = dict(params or {})
        self.calls.append((path, params))
        rows = [r for r in self.rows[path] if r["type"] == params.get("type")
                and all(params.get(k) in (None, r.get(k)) for k in ("warehouseId",))]
        rows.sort(key=lambda r: r["createdAt"], reverse=True)
        page, limit = int(params.get("page", 1)), int(params.get("limit", 20))
        return {"data": rows[(page - 1) * limit: page * limit],
                "meta": {"total": len(rows), "totalPages": max(1, -(-len(rows) // limit))}}


stock = [
    inv(1, "1", "w1", "Sữa tươi", "Kho Quận 1", "12"),     # sells 3/day -> 4 days
    inv(2, "2", "w1", "Mì gói", "Kho Quận 1", "100"),      # sells 2/day -> 50 days
    inv(3, "3", "w1", "Bánh quy", "Kho Quận 1", "5"),      # no sales -> not at risk
    inv(4, "1", "w7", "Sữa tươi", "Kho Quận 7", "20", reserved="10"),  # 10 available, 2/day -> 5 days
]
sales = ([sale(i, "1", "w1", 3, i % 28) for i in range(28)] + [sale(100 + i, "2", "w1", 2, i % 28) for i in range(28)]
         + [sale(200 + i, "1", "w7", 2, i % 28) for i in range(28)])
actor = Actor("u", "b", frozenset({"inventory.read"}))


class ForecastTests(unittest.IsolatedAsyncioTestCase):
    async def test_lines_that_run_out_within_the_horizon(self):
        api = SalesList({"inventory": stock, "inventory/transactions": sales})
        result = await stock_forecast(api, actor, {}, "Toàn chuỗi", 7)
        text = result["text"]
        self.assertTrue(text.startswith("Toàn chuỗi có 2 mặt hàng có thể hết trong 7 ngày tới, ở 2 kho "
                                        "(theo tốc độ bán 28 ngày qua):"), text)
        self.assertIn("- Sữa tươi: còn 12, bán khoảng 3/ngày → hết sau khoảng 4 ngày", text)
        self.assertIn("- Sữa tươi: còn 10, bán khoảng 2/ngày → hết sau khoảng 5 ngày", text)
        self.assertNotIn("Mì gói", text)
        self.assertNotIn("Bánh quy", text)

    async def test_suggestion_and_nothing_at_risk(self):
        api = SalesList({"inventory": stock, "inventory/transactions": sales})
        result = await stock_forecast(api, actor, {"warehouseId": "w1"}, "Kho Quận 1", 7, suggest=True)
        self.assertIn("- Sữa tươi: còn 12, bán khoảng 3/ngày → hết sau khoảng 4 ngày; cần thêm khoảng 9 để đủ bán 7 ngày",
                      result["text"])
        calm = await stock_forecast(api, actor, {}, "Toàn chuỗi", 2)
        self.assertEqual(calm["text"], "Toàn chuỗi không có mặt hàng nào dự kiến hết trong 2 ngày tới "
                                       "(theo tốc độ bán 28 ngày qua).")

    async def test_rules_route_forecast_questions(self):
        from agent.operations import business_answer
        api = SalesList({"inventory": stock, "inventory/transactions": sales, "branches": [], "warehouses": []})
        question = "Hàng nào sẽ hết trong 5 ngày tới?"
        result = await business_answer(api, actor, Question(question=question), normalize(question))
        self.assertIn("có thể hết trong 5 ngày tới", result["text"])

    def test_horizon_and_detection(self):
        self.assertEqual(horizon(normalize("hết trong 10 ngày tới")), 10)
        self.assertEqual(horizon(normalize("2 tuần tới")), 14)
        self.assertEqual(horizon(normalize("tháng tới")), 30)
        self.assertEqual(horizon(normalize("dự báo hết hàng")), 7)
        self.assertTrue(forecast_question(normalize("Hàng nào sắp hết trong 7 ngày tới?")))
        self.assertTrue(forecast_question(normalize("Dự báo hết hàng tuần tới")))
        self.assertFalse(forecast_question(normalize("Mặt hàng nào sắp hết?")))


if __name__ == "__main__":
    unittest.main()
