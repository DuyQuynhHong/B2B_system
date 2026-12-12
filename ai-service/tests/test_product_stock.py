import unittest

from agent.contracts import Question, normalize
from agent.ikiot import Actor
from agent.stock import product_phrase, product_stock
from tests.test_records import FakeList
from tests.test_stock import inv


class KeywordList(FakeList):
    """Inventory keyword search like the API: case-insensitive, accent-sensitive (Postgres ILIKE)."""

    async def request(self, method, path, params=None, **kwargs):
        params = dict(params or {})
        keyword = params.pop("keyword", None)
        if keyword is None:
            return await super().request(method, path, params, **kwargs)
        self.calls.append((path, {**params, "keyword": keyword}))
        rows = [r for r in self.rows[path] if keyword.lower() in f"{r.get('productName')} {r.get('productCode')}".lower()
                and all(params.get(k) in (None, r.get(k)) for k in ("productId", "warehouseId"))]
        return {"data": rows[:100], "meta": {"total": len(rows), "totalPages": 1}}


stock = [
    inv(1, "1", "w1", "Sữa tươi Vinamilk 1L", "Kho Quận 1", "30"),
    inv(2, "1", "w7", "Sữa tươi Vinamilk 1L", "Kho Quận 7", "8", reserved="2"),
    inv(3, "1", "w9", "Sữa tươi Vinamilk 1L", "Kho Tổng", "0"),
    inv(4, "2", "w1", "Sữa chua Vinamilk", "Kho Quận 1", "12"),
    inv(5, "3", "w1", "Mì gói Hảo Hảo", "Kho Quận 1", "50"),
]
products = [{"id": "1", "name": "Sữa tươi Vinamilk 1L", "code": "SP1"}, {"id": "2", "name": "Sữa chua Vinamilk", "code": "SP2"},
            {"id": "3", "name": "Mì gói Hảo Hảo", "code": "SP3"}]
actor = Actor("u", "b", frozenset({"inventory.read"}))


class ProductStockTests(unittest.IsolatedAsyncioTestCase):
    def api(self):
        return KeywordList({"inventory": stock, "products": products})

    async def test_one_product_in_several_warehouses(self):
        result = await product_stock(self.api(), actor, {}, "", "Sữa tươi")
        self.assertEqual(result["text"], "Sữa tươi Vinamilk 1L (SP1) còn tổng cộng 36, ở 3 kho:\n"
                                         "- Kho Quận 1: còn 30\n- Kho Quận 7: còn 6 (sắp hết), 2 đã giữ cho đơn\n"
                                         "- Kho Tổng: hết")

    async def test_one_warehouse(self):
        result = await product_stock(self.api(), actor, {"warehouseId": "w7"}, "Kho Quận 7", "sữa tươi")
        self.assertEqual(result["text"], "Sữa tươi Vinamilk 1L (SP1) tại Kho Quận 7: còn 6 (sắp hết), "
                                         "2 đã giữ cho đơn. Mốc sắp hết là dưới 10.")

    async def test_several_products_match(self):
        result = await product_stock(self.api(), actor, {}, "", "Vinamilk")
        self.assertIn("Có 2 sản phẩm khớp “Vinamilk”:", result["text"])
        self.assertIn("- Sữa chua Vinamilk: còn 12 (Kho Quận 1)", result["text"])
        self.assertIn("- Sữa tươi Vinamilk 1L: còn 36 (3 kho)", result["text"])

    async def test_typed_without_diacritics(self):
        result = await product_stock(self.api(), actor, {}, "", "sua tuoi")
        self.assertTrue(result["text"].startswith("Sữa tươi Vinamilk 1L (SP1) còn tổng cộng 36"))

    async def test_unknown_product(self):
        result = await product_stock(self.api(), actor, {}, "", "bia")
        self.assertEqual(result["text"], "Không tìm thấy sản phẩm nào khớp “bia”.")

    async def test_rules_route_product_questions(self):
        from agent.operations import business_answer
        api = KeywordList({"inventory": stock, "products": products, "branches": [], "warehouses": []})
        question = "Mì gói còn bao nhiêu?"
        result = await business_answer(api, actor, Question(question=question), normalize(question))
        self.assertEqual(result["text"], "Mì gói Hảo Hảo (SP3) tại Kho Quận 1: còn 50.")


class PhraseTests(unittest.TestCase):
    def test_product_phrase(self):
        self.assertEqual(product_phrase("Sữa tươi Vinamilk còn bao nhiêu ở kho Quận 1?"), "Sữa tươi Vinamilk")
        self.assertEqual(product_phrase("Tồn kho của sữa tươi"), "sữa tươi")
        self.assertEqual(product_phrase("SP001 còn mấy cái"), "SP001")
        for question in ["Mặt hàng nào sắp hết?", "Kho Quận 1 còn bao nhiêu mặt hàng?", "Doanh thu còn bao nhiêu",
                         "Còn bao nhiêu đơn hàng chưa giao", "Kiểm tra tồn kho", "Sản phẩm nào còn hàng"]:
            self.assertIsNone(product_phrase(question), question)


if __name__ == "__main__":
    unittest.main()
