import json
import math
import random
import unittest
from datetime import datetime
from decimal import Decimal
from types import SimpleNamespace
from unittest.mock import AsyncMock
from zoneinfo import ZoneInfo

import httpx

from agent import llm
from agent.contracts import AgentError, Question, normalize
from agent.ikiot import Actor
from agent.records import (
    RecordQueryArgs,
    detect,
    has_conditions,
    query_records,
    simple_count,
)
from agent.tools import Context, Planner


class FakeList:
    """Mimics the NestJS list contract: filters, sort/direction, page/limit, meta.total."""

    def __init__(self, rows: dict[str, list[dict]]):
        self.rows = rows
        self.calls: list[tuple[str, dict]] = []

    async def request(self, method, path, params=None, **_):
        params = dict(params or {})
        self.calls.append((path, params))
        rows = [r for r in self.rows[path]
                if all(params.get(k) in (None, r.get(k)) for k in ("status", "productId", "warehouseId"))]
        if path == "customers":
            low = Decimal(params.get("minSpent", "0"))
            high = Decimal(params.get("maxSpent", "Infinity"))
            rows = [r for r in rows if low <= Decimal(r["totalSpent"]) <= high]
        if "sort" in params:
            sort = params["sort"]
            key = str if sort == "id" else Decimal
            rows = sorted(rows, key=lambda r: key(r[sort]),
                          reverse=params.get("direction") == "desc")
        page, limit = int(params.get("page", 1)), int(params.get("limit", 20))
        chunk = rows[(page - 1) * limit: page * limit]
        return {"data": chunk, "meta": {"total": len(rows), "totalPages": max(1, math.ceil(len(rows) / limit))}}


def orders(n=537, seed=7):
    rng = random.Random(seed)
    statuses = ["COMPLETED", "CANCELLED", "CONFIRMED"]
    return [{"id": f"o{i}", "code": f"ORD{i:04d}", "status": rng.choice(statuses),
             "totalAmount": str(rng.choice([50000, 99000, 100000, 100000, 150000, 250000, 1200000])),
             "orderDate": "2026-10-01T03:00:00.000Z"} for i in range(n)]


today = datetime.now(ZoneInfo("Asia/Ho_Chi_Minh")).strftime("%d/%m/%Y")
manager = Actor("u", "b", frozenset({"orders.read", "suppliers.read", "customers.read", "products.read"}))


class RecordQueryTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.data = orders()
        self.api = FakeList({"orders": self.data, "suppliers": [{"id": f"s{i}", "name": f"NCC {i}", "status": "ACTIVE"}
                                                                  for i in range(12)],
                             "customers": [{"id": f"c{i}", "name": f"Khách {i}", "status": "ACTIVE",
                                            "totalSpent": i * 10000} for i in range(40)]})

    def expected(self, test):
        return sum(1 for r in self.data if test(Decimal(r["totalAmount"])))

    async def test_count_above_and_from_amount_match_a_full_scan(self):
        strict = RecordQueryArgs(resource="orders", min_amount=100000, min_inclusive=False)
        result = await query_records(self.api, manager, strict, {}, "Toàn chuỗi")
        self.assertIn(f"Có {self.expected(lambda v: v > 100000)} đơn hàng", result["text"].replace(".", ""))
        self.assertIn("tổng tiền trên 100.000 đ", result["text"])
        inclusive = RecordQueryArgs(resource="orders", min_amount=100000)
        result = await query_records(self.api, manager, inclusive, {}, "Toàn chuỗi")
        self.assertIn(f"Có {self.expected(lambda v: v >= 100000)} đơn hàng", result["text"].replace(".", ""))
        # Binary search: a handful of page reads, not all six pages twice.
        self.assertLessEqual(len(self.api.calls), 1 + 4 + 1 + 4)

    async def test_range_sum_and_list(self):
        args = RecordQueryArgs(resource="orders", operation="sum", min_amount=99000, max_amount=250000,
                               max_inclusive=False)
        result = await query_records(self.api, manager, args, {}, "")
        rows = [Decimal(r["totalAmount"]) for r in self.data if 99000 <= Decimal(r["totalAmount"]) < 250000]
        self.assertIn(f"{len(rows):,}".replace(",", "."), result["text"])
        self.assertIn(f"{sum(rows):,.0f}".replace(",", ".") + " đ", result["text"])
        listing = await query_records(self.api, manager, RecordQueryArgs(resource="orders", operation="list",
                                                                         min_amount=1000000), {}, "")
        self.assertIn("1.200.000 đ", listing["text"])
        big = sum(1 for r in self.data if Decimal(r["totalAmount"]) >= 1000000)
        self.assertEqual(listing["text"].count("\n- "), min(10, big))
        if big > 10:
            self.assertIn(f"còn {big - 10} đơn hàng khác", listing["text"])

    async def test_status_date_and_plain_counts(self):
        args = RecordQueryArgs(resource="orders", status="CANCELLED", from_date="2026-09-11")
        result = await query_records(self.api, manager, args, {"branchId": "b1"}, "Quận 7")
        _, params = self.api.calls[0]
        self.assertEqual((params["status"], params["from"], params["branchId"]), ("CANCELLED", "2026-09-11", "b1"))
        self.assertIn("to", params)
        self.assertIn(f"ngày đặt từ 11/09/2026 đến {today}", result["text"])
        suppliers = await query_records(self.api, manager, RecordQueryArgs(resource="suppliers"), {}, "")
        self.assertEqual(suppliers["text"], "Có 12 nhà cung cấp (đang hoạt động).")
        self.assertEqual(suppliers["sources"][0]["href"], "/exchange/suppliers")

    async def test_customer_spending_uses_server_filter(self):
        args = RecordQueryArgs(resource="customers", min_amount=100000, min_inclusive=False)
        result = await query_records(self.api, manager, args, {}, "Toàn chuỗi")
        _, params = self.api.calls[0]
        self.assertEqual((params["minSpent"], params["excludeWalkIn"]), ("100001", "true"))
        self.assertIn("Có 29 khách hàng", result["text"])

    async def test_invalid_requests_are_explained_not_guessed(self):
        bad = await query_records(self.api, manager, RecordQueryArgs(resource="orders", status="PAID"), {}, "")
        self.assertEqual(bad["status"], "insufficient")
        self.assertIn("COMPLETED", bad["text"])
        no_amount = await query_records(self.api, manager, RecordQueryArgs(resource="suppliers", min_amount=1), {}, "")
        self.assertEqual(no_amount["status"], "insufficient")
        with self.assertRaises(AgentError):
            await query_records(self.api, Actor("u", "b", frozenset()), RecordQueryArgs(resource="orders"), {}, "")


class RoutingTests(unittest.TestCase):
    def test_conditions_send_counts_to_the_planner(self):
        for question in ["Có bao nhiêu đơn hàng trên 100.000 VND từ ngày 11/9/2026",
                         "Có bao nhiêu đơn hàng đã hủy tháng này", "Liệt kê nhà cung cấp",
                         "Có bao nhiêu đơn trên 100k"]:
            self.assertTrue(has_conditions(normalize(question)), question)
        for question in ["Có bao nhiêu nhà cung cấp", "Doanh thu tháng 11 của Chi nhánh Quận 7",
                         "Có bao nhiêu đơn hàng tháng trước"]:
            self.assertFalse(has_conditions(normalize(question)), question)

    def test_plain_counts_are_recognised(self):
        self.assertEqual(simple_count(normalize("Có bao nhiêu nhà cung cấp?")), "suppliers")
        self.assertEqual(simple_count(normalize("Hệ thống có mấy thương hiệu")), "brands")
        self.assertIsNone(simple_count(normalize("Có bao nhiêu sản phẩm sắp hết hàng")))
        self.assertEqual(detect(normalize("đơn hàng trên 100.000")), "orders")


def call(name, arguments):
    body = {"output": [{"type": "function_call", "name": name, "arguments": json.dumps(arguments)}],
            "usage": {"input_tokens": 1, "output_tokens": 1}}
    return httpx.Response(200, request=httpx.Request("POST", "https://api.openai.com/v1/responses"), json=body)


class PlannerTests(unittest.IsolatedAsyncioTestCase):
    async def test_planner_answers_the_reported_question(self):
        data = orders()
        api = FakeList({"orders": data, "branches": [], "warehouses": []})
        arguments = {"resource": "orders", "operation": "count", "status": None, "kind": None,
                     "from_date": "2026-09-11", "to_date": None, "location": None, "min_amount": 100000,
                     "min_inclusive": False, "max_amount": None, "max_inclusive": True, "keyword": None}
        openai = SimpleNamespace(post=AsyncMock(side_effect=[call("query_records", arguments)]))
        ctx = Context(api=api, actor=manager, request=Question(
            question="Có bao nhiêu đơn hàng trên 100.000 VND từ ngày 11/9/2026"),
            search_guides=AsyncMock(), legacy=None, reassign=None)
        planner = Planner(openai, "m", llm.RateLimiter(0))
        offered = {spec["name"] for spec in planner.tools(ctx)}
        self.assertIn("query_records", offered)
        name, result = await planner.run(ctx, "t")
        self.assertEqual(name, "query_records")
        expected = sum(1 for r in data if Decimal(r["totalAmount"]) > 100000)
        self.assertIn(f"Có {expected} đơn hàng", result["text"])
        self.assertIn(f"ngày đặt từ 11/09/2026 đến {today}", result["text"])


if __name__ == "__main__":
    unittest.main()


class FollowUpTests(unittest.IsolatedAsyncioTestCase):
    async def test_calls_are_recorded_and_previous_turns_reach_the_planner(self):
        api = FakeList({"suppliers": [{"id": "s1", "name": "NCC 1", "status": "ACTIVE"}]})
        history = [{"question": "Có bao nhiêu nhà cung cấp?", "tool": "query_records", "answer": "Có 1 nhà cung cấp.",
                    "calls": [{"tool": "query_records", "arguments": {"resource": "suppliers", "operation": "count"}}]}]
        ctx = Context(api=api, actor=manager, request=Question(question="Liệt kê ra"),
                      search_guides=AsyncMock(), legacy=None, reassign=None, history=history)
        planner = Planner(SimpleNamespace(post=AsyncMock()), "m", llm.RateLimiter(0))
        data = planner.context_data(ctx)
        self.assertEqual(data["history"][0]["calls"][0]["arguments"]["resource"], "suppliers")
        self.assertEqual(data["history"][0]["answer"], "Có 1 nhà cung cấp.")
        result = await planner.execute(ctx, "query_records", {"resource": "suppliers", "operation": "list"})
        self.assertIn("NCC 1", result["text"])
        self.assertEqual(ctx.calls, [{"tool": "query_records", "arguments": {"resource": "suppliers", "operation": "list"}}])


class OrderTests(unittest.IsolatedAsyncioTestCase):
    async def test_largest_without_an_amount_filter(self):
        api = FakeList({"orders": orders()})
        result = await query_records(api, manager, RecordQueryArgs(resource="orders", operation="list",
                                                                   order="largest", limit=3), {}, "")
        self.assertIn("3 đơn hàng có tổng tiền lớn nhất", result["text"])
        self.assertEqual(result["text"].count("1.200.000 đ"), 3)
        smallest = await query_records(api, manager, RecordQueryArgs(resource="orders", operation="list",
                                                                     order="smallest", limit=2), {}, "")
        self.assertEqual(smallest["text"].count("50.000 đ"), 2)
