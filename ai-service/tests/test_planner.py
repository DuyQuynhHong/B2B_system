import json
import unittest
from datetime import date
from decimal import Decimal
from types import SimpleNamespace
from unittest.mock import AsyncMock
from uuid import uuid4

import httpx

from agent import llm
from agent.contracts import Question, normalize
from agent.ikiot import Actor
from agent.operations import period
from agent.tools import Context, Planner

branch_a, branch_b = str(uuid4()), str(uuid4())
branches = {"data": [
    {"id": branch_a, "name": "Quận 1", "code": "CN01", "status": "ACTIVE"},
    {"id": branch_b, "name": "Thủ Đức", "code": "CN02", "status": "ACTIVE"},
], "meta": {"totalPages": 1}}


def planned(name: str, arguments: dict) -> httpx.Response:
    return httpx.Response(200, request=httpx.Request("POST", "https://api.openai.com/v1/responses"), json={
        "output": [{"type": "function_call", "name": name, "arguments": json.dumps(arguments)}],
    })


def context(question: str, permissions: set[str], api=None, **extra) -> Context:
    return Context(
        api=api or SimpleNamespace(request=AsyncMock()),
        actor=Actor("user", "tenant", frozenset(permissions)),
        request=Question(question=question, **extra),
        search_guides=AsyncMock(return_value={"status": "answered", "text": "guide", "sources": []}),
        legacy=None, reassign=None,
    )


class PlannerTests(unittest.IsolatedAsyncioTestCase):
    async def test_metric_tool_resolves_location_in_code_and_formats_the_answer(self):
        api = SimpleNamespace(request=AsyncMock(side_effect=[
            branches, {"data": [{"revenue": "1500000"}, {"revenue": "500000"}]},
        ]))
        openai = SimpleNamespace(post=AsyncMock(return_value=planned("business_metric", {
            "metric": "revenue", "location": "chi nhánh Quận 1", "same_location_as_before": False,
            "from_date": "2026-11-01", "to_date": "2026-11-30",
        })))
        ctx = context("Tháng trước chi nhánh Quận 1 bán được bao nhiêu tiền? gọi 0901234567",
                      {"dashboard.branch-performance", "branches.read"}, api)
        name, result = await Planner(openai, "m", llm.RateLimiter(0)).run(ctx, "tenant")
        self.assertEqual(name, "business_metric")
        self.assertEqual(result["text"], "Doanh thu của Quận 1 từ 01/11/2026 đến 30/11/2026 là 2.000.000 đ.")
        self.assertEqual(result["businessContext"]["branchId"], branch_a)
        params = api.request.await_args.kwargs["params"]
        self.assertEqual(params, {"branchId": branch_a, "from": "2026-11-01", "to": "2026-11-30"})
        sent = openai.post.await_args.kwargs["json"]
        self.assertNotIn("0901234567", sent["input"])
        self.assertNotIn("Thủ Đức", json.dumps(sent, ensure_ascii=False))
        offered = {tool["name"] for tool in sent["tools"]}
        self.assertNotIn("management_analytics", offered)
        self.assertNotIn("reassign_failed_delivery", offered)

    async def test_tools_and_metrics_follow_permissions(self):
        planner = Planner(None, "m", llm.RateLimiter(0))
        tools = {tool["name"]: tool for tool in planner.tools(context("x", {"orders.read"}))}
        self.assertEqual(
            tools["business_metric"]["parameters"]["properties"]["metric"]["enum"], ["order_count"],
        )
        self.assertNotIn("compare_branches", tools)
        self.assertNotIn("business_metric", {t["name"] for t in planner.tools(context("x", set()))})

    async def test_tool_outside_the_offered_set_is_ignored(self):
        openai = SimpleNamespace(post=AsyncMock(return_value=planned("business_metric", {
            "metric": "gross_profit", "location": None, "same_location_as_before": False,
            "from_date": "2026-11-01", "to_date": "2026-11-30",
        })))
        api = SimpleNamespace(request=AsyncMock())
        ctx = context("lãi tháng trước", {"orders.read"}, api)
        result = await Planner(openai, "m", llm.RateLimiter(0)).run(ctx, "tenant")
        self.assertEqual(result[1]["status"], "insufficient")
        api.request.assert_not_awaited()

    async def test_invalid_period_from_model_asks_for_clarification(self):
        openai = SimpleNamespace(post=AsyncMock(return_value=planned("business_metric", {
            "metric": "revenue", "location": None, "same_location_as_before": False,
            "from_date": "2026-12-01", "to_date": "2025-01-01",
        })))
        ctx = context("doanh thu", {"dashboard.branch-performance"})
        name, result = await Planner(openai, "m", llm.RateLimiter(0)).run(ctx, "tenant")
        self.assertEqual(result["status"], "insufficient")
        ctx.api.request.assert_not_awaited()

    async def test_compare_uses_previous_answers_when_no_branch_is_named(self):
        api = SimpleNamespace(request=AsyncMock(side_effect=[
            branches, {"meta": {"total": 12}}, {"meta": {"total": 30}},
        ]))
        openai = SimpleNamespace(post=AsyncMock(return_value=planned("compare_branches", {
            "metric": "inventory_lines", "branches": [], "from_date": None, "to_date": None,
        })))
        ctx = context("so với nhau thì sao", {"inventory.read", "branches.read"}, api, businessHistory=[
            {"metric": "inventory", "branchId": branch_a}, {"metric": "inventory", "branchId": branch_b},
        ])
        name, result = await Planner(openai, "m", llm.RateLimiter(0)).run(ctx, "tenant")
        self.assertIn("Thủ Đức cao hơn 18 dòng.", result["text"])

    async def test_rate_limit_and_disabled_planner_skip_openai(self):
        openai = SimpleNamespace(post=AsyncMock())
        self.assertIsNone(await Planner(openai, None, llm.RateLimiter(0)).run(context("x", set()), "t"))
        limiter = llm.RateLimiter(1)
        self.assertTrue(limiter.allow("t"))
        self.assertIsNone(await Planner(openai, "m", limiter).run(context("x", set()), "t"))
        openai.post.assert_not_awaited()

    async def test_reassignment_requires_the_code_typed_by_the_user(self):
        openai = SimpleNamespace(post=AsyncMock(return_value=planned("reassign_failed_delivery", {"order_code": "ORD_999"})))
        ctx = context("giao lại giúp đơn ORD_123", set())
        ctx.reassign = AsyncMock()
        name, result = await Planner(openai, "m", llm.RateLimiter(0)).run(ctx, "tenant")
        self.assertEqual(result["status"], "insufficient")
        ctx.reassign.assert_not_awaited()


class PeriodTests(unittest.TestCase):
    def test_relative_and_vietnamese_dates(self):
        today = date(2026, 12, 8)
        cases = {
            "doanh thu tháng trước": (date(2026, 11, 1), date(2026, 11, 30)),
            "7 ngày qua": (date(2026, 12, 2), date(2026, 12, 8)),
            "tuần trước": (date(2026, 11, 30), date(2026, 12, 6)),
            "quý trước": (date(2026, 7, 1), date(2026, 9, 30)),
            "tháng 11": (date(2026, 11, 1), date(2026, 11, 30)),
            "từ 1/12 đến 5/12": (date(2026, 12, 1), date(2026, 12, 5)),
            "2026-11-01 đến 2026-12-07": (date(2026, 11, 1), date(2026, 12, 7)),
        }
        for question, expected in cases.items():
            self.assertEqual(period(question, normalize(question), today), expected, question)
        self.assertIsNone(period("tháng 13", normalize("tháng 13"), today))
        self.assertIsNone(period("giá 1.5 triệu", normalize("giá 1.5 triệu"), today))


class LargeReportTests(unittest.IsolatedAsyncioTestCase):
    async def test_too_large_period_is_split_and_summed(self):
        from agent.contracts import AgentError
        from agent.operations import report_amount

        calls = []

        async def request(method, route, params):
            calls.append((params["from"], params["to"]))
            if params["from"] != params["to"] and (date.fromisoformat(params["to"]) - date.fromisoformat(params["from"])).days > 40:
                raise AgentError(400, "RESULT_TOO_LARGE", "too large")
            return {"data": {"grossProfit": "100.5"}}

        api = SimpleNamespace(request=request)
        total = await report_amount(api, "reports/profit", {}, date(2026, 10, 1), date(2026, 12, 8))
        self.assertEqual(total, Decimal("201.0"))
        self.assertEqual(calls[0], ("2026-10-01", "2026-12-08"))
        self.assertEqual(sorted(calls[1:]), [("2026-10-01", "2026-11-04"), ("2026-11-05", "2026-12-08")])

    async def test_other_errors_are_not_retried(self):
        from agent.contracts import AgentError
        from agent.operations import report_amount

        api = SimpleNamespace(request=AsyncMock(side_effect=AgentError(403, "IKIOT_REJECTED", "no")))
        with self.assertRaises(AgentError):
            await report_amount(api, "reports/profit", {}, date(2026, 10, 1), date(2026, 12, 8))
        self.assertEqual(api.request.await_count, 1)

    async def test_list_rows_reads_every_page(self):
        from agent.overview import list_rows

        async def request(method, route, params):
            return {"data": [params["page"]], "meta": {"totalPages": 11}}

        rows = await list_rows(SimpleNamespace(request=request), "orders", {"status": "CONFIRMED"})
        self.assertEqual(sorted(rows), list(range(1, 12)))
