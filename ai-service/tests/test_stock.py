import os
import unittest
from unittest.mock import patch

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

    async def test_out_of_stock_list_is_short_and_grouped_by_warehouse(self):
        result = await stock_alerts(self.api, self.actor, {}, "Toàn chuỗi", "out")
        text = result["text"]
        self.assertTrue(text.startswith("Toàn chuỗi có 3 mặt hàng đã hết hàng, ở 2 kho:"))
        self.assertIn("Kho Quận 7:\n- Nhãn 001: hết\n- Sữa tươi: hết (5 đã giữ cho đơn)", text)
        self.assertIn("- Bánh quy: hết", text)
        self.assertNotIn("Nước suối", text)
        self.assertNotIn("→", text)  # no restock advice unless the question asks for it
        self.assertEqual([s["href"] for s in result["sources"]], ["/inventory/stock"])

    async def test_low_means_below_the_threshold(self):
        stock = rows + [inv(7, "5", "w1", "Mì gói", "Kho Quận 1", "9"),
                        inv(8, "6", "w1", "Dầu ăn", "Kho Quận 1", "10"),
                        inv(9, "7", "w1", "Nước ngọt", "Kho Quận 1", "12", reserved="5")]
        low = await stock_alerts(FakeList({"inventory": stock}), self.actor, {}, "Toàn chuỗi", "low")
        self.assertEqual(low["text"], "Toàn chuỗi có 3 mặt hàng sắp hết (còn dưới 10), đều ở Kho Quận 1:\n"
                                      "- Sữa tươi: còn 3\n- Nước ngọt: còn 7\n- Mì gói: còn 9")
        with patch.dict(os.environ, {"LOW_STOCK_THRESHOLD": "5"}):
            low = await stock_alerts(FakeList({"inventory": stock}), self.actor, {}, "", "low")
        self.assertEqual(low["text"], "Hiện có 1 mặt hàng sắp hết (còn dưới 5), đều ở Kho Quận 1:\n- Sữa tươi: còn 3")

    async def test_both_levels_and_restock_suggestions(self):
        both = await stock_alerts(self.api, self.actor, {}, "", "both")
        self.assertIn("4 mặt hàng đã hết hoặc sắp hết (còn dưới 10), ở 2 kho — 3 đã hết, 1 sắp hết", both["text"])
        advice = await stock_alerts(self.api, self.actor, {}, "Toàn chuỗi", "both", suggest=True)
        self.assertIn("- Nhãn 001: hết → chuyển 20 từ Kho Quận 1", advice["text"])
        self.assertIn("- Sữa tươi: còn 3 → nhập thêm 13", advice["text"])
        self.assertIn("- Bánh quy: hết → nhập thêm 10", advice["text"])
        self.assertEqual({s["href"] for s in advice["sources"]},
                         {"/inventory/stock", "/exchange/exports", "/exchange/imports"})

    async def test_count_questions_list_fewer_lines(self):
        many = [inv(100 + i, f"p{i}", "w1", f"Hàng {i:02d}", "Kho Quận 1", str(1 + i % 8)) for i in range(25)]
        result = await stock_alerts(FakeList({"inventory": many}), self.actor, {}, "Toàn chuỗi", "low", limit=10)
        self.assertTrue(result["text"].startswith("Toàn chuỗi có 25 mặt hàng sắp hết (còn dưới 10)"))
        self.assertEqual(result["text"].count("\n- "), 10)
        self.assertTrue(result["text"].endswith("… và 15 dòng nữa, xem đủ trên màn hình Tồn kho."))

    async def test_nothing_missing(self):
        api = FakeList({"inventory": [rows[-1]]})
        result = await stock_alerts(api, self.actor, {}, "Toàn chuỗi", "out")
        self.assertEqual(result["text"], "Toàn chuỗi: không có mặt hàng nào đã hết hàng.")


class StockRoutingTests(unittest.TestCase):
    def test_stock_questions_are_not_count_conditions(self):
        self.assertFalse(has_conditions(normalize("Có những sản phẩm nào đang hết hàng")))

    def test_suggestions_and_counts_follow_the_question(self):
        from agent.stock import wants_count, wants_suggestion
        self.assertFalse(wants_suggestion(normalize("Mặt hàng nào sắp hết?")))
        self.assertTrue(wants_suggestion(normalize("Cần nhập thêm những gì?")))
        self.assertTrue(wants_count(normalize("Có bao nhiêu mặt hàng sắp hết?")))
        self.assertFalse(wants_count(normalize("Mặt hàng nào sắp hết?")))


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
        self.assertIn("4 mặt hàng đã hết hoặc sắp hết (còn dưới 10)", result["text"])
        scanned = [c for c in api.calls if c[1].get("sort") == "quantity"]
        self.assertLessEqual(len(scanned), 9)  # first page plus one batch, not 31 pages

    async def test_warehouse_filter_keeps_other_warehouses_as_donors(self):
        api = FakeList({"inventory": rows})
        actor = Actor("u", "b", frozenset({"inventory.read"}))
        result = await stock_alerts(api, actor, {"warehouseId": "w7"}, "Kho Quận 7", "out", suggest=True)
        self.assertTrue(result["text"].startswith("Kho Quận 7 có 2 mặt hàng đã hết hàng:"))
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
