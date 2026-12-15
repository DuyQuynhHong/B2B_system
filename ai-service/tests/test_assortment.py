"""Questions about the products a branch, warehouse or region holds."""
import unittest

from agent.assortment import assortment_question
from agent.contracts import AgentError, Question, normalize
from agent.ikiot import Actor
from agent.operations import business_answer, location_filters
from tests.test_records import FakeList


def inv(i, product, warehouse, quantity, reserved="0", branch=None):
    return {"id": f"i{i}", "productId": product, "warehouseId": warehouse, "branchId": branch,
            "productName": f"SP {product}", "quantity": quantity, "reservedQuantity": reserved, "reorderLevel": "0"}


# As in NestJS: a branch keeps its stock in a warehouse with the branch's own id, /warehouses lists
# only stand-alone warehouses, and a branch names its damaged-goods warehouse.
branches = [
    {"id": "b7", "name": "Chi nhánh Quận 7", "code": "CN07", "status": "ACTIVE", "address": "Quận 7, TP.HCM",
     "defaultDamagedWarehouseId": "w7d"},
    {"id": "b1", "name": "Chi nhánh Quận 1", "code": "CN01", "status": "ACTIVE", "address": "Quận 1, TP.HCM"},
]
warehouses = [
    {"id": "wdn", "name": "Kho Đà Nẵng", "code": "KDN", "status": "ACTIVE", "branchId": None,
     "isDamagedWarehouse": False, "address": "12 Nguyễn Văn Linh, Đà Nẵng"},
]
inventory = [
    inv(1, "p1", "b7", "10", branch="b7"), inv(2, "p2", "b7", "5", reserved="5", branch="b7"),
    inv(3, "p3", "b7", "0", branch="b7"), inv(4, "p4", "b7", "7", branch="b7"), inv(5, "p5", "w7d", "9", branch="b7"),
    inv(6, "p1", "b1", "4", branch="b1"), inv(7, "p6", "b1", "8", branch="b1"),
    inv(8, "p1", "wdn", "3"), inv(9, "p7", "wdn", "6"), inv(10, "p8", "wdn", "2"),
    inv(11, "p9", "wdn", "30", reserved="4"),
    inv(12, "p9", "b7", "40", branch="b7"),
]
products = [{"id": f"p{i}", "status": "ACTIVE"} for i in range(1, 9)] + [{"id": "p9", "status": "INACTIVE"}]
everyone = Actor("u", "b", frozenset({"inventory.read", "branches.read", "warehouses.read", "products.read"}))


class FakeApi(FakeList):
    async def request(self, method, path, params=None, **kw):
        params = dict(params or {})
        branch = params.pop("branchId", None)
        if not branch:
            return await super().request(method, path, params, **kw)
        kept = self.rows[path]
        self.rows = {**self.rows, path: [r for r in kept if r.get("branchId") == branch]}
        try:
            return await super().request(method, path, params, **kw)
        finally:
            self.rows = {**self.rows, path: kept}


def api():
    return FakeApi({"branches": branches, "warehouses": warehouses, "inventory": inventory, "products": products})


async def ask(text):
    return await business_answer(api(), everyone, Question(question=text), normalize(text))


class AssortmentTests(unittest.IsolatedAsyncioTestCase):
    async def test_warehouse_stock_counts_inactive_only_when_requested(self):
        active = (await ask("kho Đà Nẵng có bao nhiêu mã hàng"))["text"]
        self.assertIn("3 mã hàng còn hàng (tổng tồn 11 đơn vị)", active)
        self.assertIn("Chỉ tính mã đang kinh doanh.", active)
        inactive = (await ask("kho Đà Nẵng có bao nhiêu mã hàng đã ngừng kinh doanh"))["text"]
        self.assertIn("1 mã hàng còn hàng (tổng tồn 30 đơn vị)", inactive)
        self.assertIn("Chỉ tính mã đã ngừng kinh doanh.", inactive)
        both = (await ask("kho Đà Nẵng có bao nhiêu mã hàng, kể cả mã đã ngừng bán"))["text"]
        self.assertIn("4 mã hàng còn hàng (tổng tồn 41 đơn vị)", both)
        self.assertIn("Tính cả mã đang kinh doanh và đã ngừng kinh doanh.", both)

    async def test_branch_products(self):
        result = await ask("chi nhánh quận 7 đang có bao nhiêu mặt hàng")
        text = result["text"]
        self.assertTrue(text.startswith("Chi nhánh Quận 7 đang có 2 mặt hàng còn hàng (tổng tồn 22 đơn vị)."), text)
        self.assertIn("1 mặt hàng còn số lượng nhưng đã giữ hết cho đơn.", text)
        self.assertIn("1 mặt hàng khác có trong kho nhưng đã hết hàng.", text)
        self.assertIn("Không tính hàng trong kho hàng hỏng.", text)
        self.assertNotIn("chi nhánh đang hoạt động", text)

    async def test_region_and_codes(self):
        text = (await ask("kho miền trung đang có bao nhiêu mã sản phẩm"))["text"]
        self.assertTrue(text.startswith("Các địa điểm ở miền Trung (Kho Đà Nẵng) đang có 3 mã sản phẩm còn hàng"), text)
        south = (await ask("miền nam có bao nhiêu sản phẩm còn hàng"))["text"]
        self.assertIn("Chi nhánh Quận 7, Chi nhánh Quận 1", south)
        self.assertIn("đang có 3 sản phẩm còn hàng", south)   # p1 and p4 at Q7, p1 and p6 at Q1: p1 counted once

    async def test_unknown_place_is_not_answered_for_the_chain(self):
        with self.assertRaises(AgentError) as error:
            await ask("kho Hải Phòng đang có bao nhiêu mặt hàng")
        self.assertEqual(error.exception.code, "LOCATION_UNKNOWN")
        self.assertIn("“Hải Phòng”", str(error.exception))
        self.assertIn("Kho Đà Nẵng", str(error.exception))

    async def test_warehouse_and_total_quantity(self):
        text = (await ask("kho quận 1 có bao nhiêu sản phẩm"))["text"]   # the branch's own stock
        self.assertTrue(text.startswith("Chi nhánh Quận 1 đang có 2 sản phẩm còn hàng"), text)
        text = (await ask("kho Đà Nẵng có bao nhiêu mã hàng"))["text"]
        self.assertTrue(text.startswith("Kho Đà Nẵng đang có 3 mã hàng còn hàng (tổng tồn 11 đơn vị)."), text)
        chain = (await ask("toàn chuỗi đang có bao nhiêu mặt hàng"))["text"]
        self.assertIn("Toàn chuỗi đang có 5 mặt hàng còn hàng", chain)
        self.assertIn("Danh mục đang bán có 8 sản phẩm.", chain)
        total = (await ask("tổng tồn ở chi nhánh quận 1 là bao nhiêu"))["text"]
        self.assertTrue(total.startswith("Chi nhánh Quận 1 đang tồn tổng 12 đơn vị hàng"), total)

    async def test_other_questions_keep_their_rules(self):
        self.assertFalse(assortment_question(normalize("doanh thu chi nhánh quận 7 tháng này")))
        self.assertFalse(assortment_question(normalize("mặt hàng nào bán chạy nhất")))
        self.assertFalse(assortment_question(normalize("có bao nhiêu mặt hàng sắp hết")))
        self.assertFalse(assortment_question(normalize("có bao nhiêu chi nhánh")))
        count = await ask("có bao nhiêu chi nhánh")
        self.assertEqual(count["text"], "Có 2 chi nhánh đang hoạt động.")

    async def test_location_filters_know_regions_and_unknown_names(self):
        filters, scope = await location_filters(api(), everyone, Question(question="x"), normalize("tồn kho miền trung"))
        self.assertEqual((filters, scope), ({"warehouseId": "wdn"}, "Kho Đà Nẵng"))
        with self.assertRaises(AgentError):
            await location_filters(api(), everyone, Question(question="doanh thu chi nhánh Thủ Đức"),
                                   normalize("doanh thu chi nhánh Thủ Đức"))
        filters, _ = await location_filters(api(), everyone, Question(question="x"), normalize("kho nào hết hàng"))
        self.assertEqual(filters, {})


if __name__ == "__main__":
    unittest.main()


class RankingTests(unittest.IsolatedAsyncioTestCase):
    async def test_branch_with_most_products(self):
        text = (await ask("chi nhánh nào có nhiều mặt hàng nhất"))["text"]
        self.assertTrue(text.startswith("Chi nhánh Quận 7 có nhiều mặt hàng còn hàng nhất: 2 mặt hàng"), text)
        self.assertNotIn("Kho Đà Nẵng", text)
        text = (await ask("chi nhánh nào có ít sản phẩm nhất"))["text"]
        self.assertTrue(text.startswith("Chi nhánh Quận 1 có ít sản phẩm còn hàng nhất"), text)
