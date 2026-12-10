import unittest

from agent.contracts import normalize
from agent.ikiot import Actor
from agent.records import has_conditions
from agent.stock import stock_alerts
from tests.test_records import FakeList


def inv(i, product, warehouse, name, place, quantity, reserved="0", reorder="0"):
    return {"id": f"i{i}", "productId": product, "warehouseId": warehouse, "productName": name,
            "productCode": f"SP{product}", "warehouseName": place, "quantity": quantity,
            "reservedQuantity": reserved, "reorderLevel": reorder}


rows = [
    inv(1, "1", "w7", "Nhãn 001", "Kho Quận 7", "0", reorder="10"),    # out, Q1 has spare 30 -> transfer 20
    inv(2, "1", "w1", "Nhãn 001", "Kho Quận 1", "40", reorder="10"),
    inv(3, "2", "w7", "Sữa tươi", "Kho Quận 7", "5", reserved="5", reorder="8"),  # out (all reserved) -> buy 16
    inv(4, "2", "w1", "Sữa tươi", "Kho Quận 1", "3", reorder="8"),     # low, no donor spare -> buy 13
    inv(5, "3", "w1", "Bánh quy", "Kho Quận 1", "0"),                  # out, no reorder level
    inv(6, "4", "w1", "Nước suối", "Kho Quận 1", "100", reorder="10"),  # healthy
]


class StockTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.api = FakeList({"inventory": rows})
        self.actor = Actor("u", "b", frozenset({"inventory.read"}))

    async def test_lists_every_out_of_stock_line_with_a_suggestion(self):
        result = await stock_alerts(self.api, self.actor, {}, "Toàn chuỗi", "out")
        text = result["text"]
        self.assertIn("3 dòng tồn hết hàng (3 sản phẩm, 2 kho)", text)
        self.assertIn("Nhãn 001: hết → chuyển 20 từ Kho Quận 1 (kho đó còn dư 30)", text)
        self.assertIn("Sữa tươi: hết, đang giữ 5 cho đơn → nhập thêm 16", text)
        self.assertIn("Bánh quy: hết → cần nhập; chưa đặt mức tồn tối thiểu", text)
        self.assertNotIn("Nước suối", text)
        self.assertEqual({s["href"] for s in result["sources"]},
                         {"/inventory/stock", "/exchange/exports", "/exchange/imports"})

    async def test_low_and_both_levels(self):
        low = await stock_alerts(self.api, self.actor, {}, "", "low")
        self.assertIn("1 dòng tồn sắp hết", low["text"])
        self.assertIn("Sữa tươi: còn 3 → nhập thêm 13", low["text"])
        both = await stock_alerts(self.api, self.actor, {}, "", "both")
        self.assertIn("3 hết hàng, 1 sắp hết", both["text"])

    async def test_nothing_missing(self):
        api = FakeList({"inventory": [rows[-1]]})
        result = await stock_alerts(api, self.actor, {}, "Toàn chuỗi", "out")
        self.assertEqual(result["text"], "Toàn chuỗi: Không có sản phẩm nào hết hàng.")


class StockRoutingTests(unittest.TestCase):
    def test_stock_questions_are_not_count_conditions(self):
        self.assertFalse(has_conditions(normalize("Có những sản phẩm nào đang hết hàng")))


if __name__ == "__main__":
    unittest.main()


class PlaceMatchingTests(unittest.TestCase):
    places = (("branchId", {"id": "b7", "name": "Chi nhánh Quận 7", "code": "CN07"}),
              ("warehouseId", {"id": "w7", "name": "Kho Quận 7", "code": "K07"}),
              ("branchId", {"id": "b1", "name": "Chi nhánh Quận 1", "code": "CN01"}))

    def match(self, question):
        from agent.operations import loose_places, named_places, prefer_branch
        phrase = normalize(question)
        return [p["id"] for _, p in prefer_branch(named_places(list(self.places), phrase)) or loose_places(list(self.places), phrase)]

    def test_full_and_short_names(self):
        self.assertEqual(self.match("Sản phẩm nào đang hết hàng ở chi nhánh Quận 7"), ["b7"])
        self.assertEqual(self.match("Hàng hết ở Quận 7"), ["b7"])
        self.assertEqual(self.match("Hết hàng ở kho Quận 7"), ["w7"])
        self.assertEqual(self.match("Hết hàng ở Quận 9"), [])


class LargeInventoryTests(unittest.IsolatedAsyncioTestCase):
    async def test_reads_only_low_quantity_pages(self):
        healthy = [inv(100 + i, f"p{i}", "w1", f"Hàng {i}", "Kho Quận 1", str(500 + i), reorder="10")
                   for i in range(3000)]
        api = FakeList({"inventory": healthy + rows})
        actor = Actor("u", "b", frozenset({"inventory.read"}))
        result = await stock_alerts(api, actor, {}, "Toàn chuỗi", "both")
        self.assertIn("4 dòng tồn hết hoặc sắp hết", result["text"])
        scanned = [c for c in api.calls if c[1].get("sort") == "quantity"]
        self.assertLessEqual(len(scanned), 9)  # first page plus one batch, not 31 pages

    async def test_warehouse_filter_keeps_other_warehouses_as_donors(self):
        api = FakeList({"inventory": rows})
        actor = Actor("u", "b", frozenset({"inventory.read"}))
        result = await stock_alerts(api, actor, {"warehouseId": "w7"}, "Kho Quận 7", "out")
        self.assertIn("Kho Quận 7: 2 dòng tồn hết hàng (2 sản phẩm, 1 kho)", result["text"])
        self.assertIn("chuyển 20 từ Kho Quận 1", result["text"])
        self.assertNotIn("Bánh quy", result["text"])


class RankingRoutingTests(unittest.IsolatedAsyncioTestCase):
    async def test_rankings_skip_the_rules(self):
        from unittest.mock import AsyncMock

        from agent.contracts import Question
        from agent.operations import business_answer
        api = AsyncMock()
        actor = Actor("u", "b", frozenset({"reports.sales", "orders.read"}))
        for question in ["Chi nhánh nào có doanh thu cao nhất tháng trước?", "Top 5 khách hàng tháng này"]:
            self.assertIsNone(await business_answer(api, actor, Question(question=question), normalize(question)))
        api.request.assert_not_called()
        import re
        self.assertIsNone(re.search(r"(?<!the )\b(nao|cao nhat)\b", normalize("Lãi gộp quý này thế nào?")))
