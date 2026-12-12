import json
import unittest
from datetime import date
from types import SimpleNamespace
from unittest.mock import AsyncMock
from uuid import uuid4

import httpx

from agent import analytics, corpus, llm, trace
from agent.contracts import Question, normalize
from agent.ikiot import Actor
from agent.knowledge import Knowledge, RetrievalConfig, expand
from agent.tools import Context, Planner, legacy_question
from tests.test_store_integration import available


def responses(*bodies):
    return [httpx.Response(200, request=httpx.Request("POST", "https://api.openai.com/v1/responses"), json=b)
            for b in bodies]


def text_output(value: dict) -> dict:
    return {"output": [{"content": [{"type": "output_text", "text": json.dumps(value)}]}],
            "usage": {"input_tokens": 100, "output_tokens": 20}}


def call_output(name: str, arguments: dict) -> dict:
    return {"output": [{"type": "function_call", "name": name, "arguments": json.dumps(arguments)}],
            "usage": {"input_tokens": 50, "output_tokens": 10}}


def row(chunk_id, title, heading, body, search=None, href="/x", similarity=None):
    return {"chunk_id": chunk_id, "doc_id": chunk_id.split("#")[0], "position": 1, "title": title,
            "heading": heading, "href": href, "body": body, "context": "", "score": 0.5,
            "similarity": similarity, "search": search or normalize(f"{title} {heading} {body}")}


class CorpusDepthTests(unittest.TestCase):
    def test_dictionary_segmentation_joins_domain_terms(self):
        vocabulary = corpus.Vocabulary.from_documents(corpus.load())
        self.assertIn("phanquyen", vocabulary.compounds(normalize("Hướng dẫn phân quyền")))
        self.assertNotIn("phanquyen", vocabulary.compounds(normalize("phân công giao hàng")))

    def test_chunk_strategies_cover_every_document(self):
        documents = corpus.load()
        for strategy in corpus.strategies:
            chunks = corpus.chunks(documents, (strategy,))
            self.assertEqual({c.doc_id for c in chunks}, {d.id for d in documents}, strategy)
            self.assertEqual(len({c.id for c in chunks}), len(chunks), strategy)
        parent = corpus.chunks(documents, ("parent",))
        self.assertTrue(all(c.context and c.body in c.context for c in parent))

    def test_abbreviations_expand(self):
        self.assertEqual(expand("tao dh cho kh"), "tao don hang cho khach hang")


class TraceTests(unittest.TestCase):
    def test_cost_uses_price_table(self):
        current = trace.start()
        current.usage("plan", "gpt-5.4-mini", 10, 1_000_000, 100_000)
        self.assertAlmostEqual(current.cost_usd, 0.25 + 0.2)
        self.assertEqual(current.summary()["tokens_in"], 1_000_000)


class RetrievalDepthTests(unittest.IsolatedAsyncioTestCase):
    def knowledge(self, store, openai, **config):
        return Knowledge(store, openai, embeddings=False, embedding_model="m", answer_model="r",
                         config=RetrievalConfig(**config))

    async def test_follow_up_is_rewritten_with_history_and_variants_are_searched(self):
        store = SimpleNamespace(keyword_chunks=AsyncMock(return_value=[]), vector_chunks=AsyncMock())
        openai = SimpleNamespace(post=AsyncMock(side_effect=responses(text_output({
            "standalone": "Làm sao chuyển kho?", "variants": ["Chuyển hàng giữa hai kho", "Tạo phiếu chuyển kho"],
            "hypothetical": "Vào Giao dịch → Chuyển kho.",
        }))))
        knowledge = self.knowledge(store, openai, multi_query=True)
        trace.start()
        _rows, _label, plan = await knowledge.candidates(
            "còn cái đó thì sao", [], "t", history=[{"question": "chuyển kho ở đâu", "answer": "..."}],
        )
        self.assertEqual(plan["standalone"], "Làm sao chuyển kho?")
        searched = [call.args[0] for call in store.keyword_chunks.await_args_list]
        self.assertEqual(len(searched), 4)
        sent = json.loads(openai.post.await_args.kwargs["json"]["input"])
        self.assertEqual(sent["history"][0]["question"], "chuyển kho ở đâu")

    async def test_llm_rerank_drops_unrelated_passages(self):
        rows = [row("a#x", "Chuyển kho", "Các bước", "Vào Giao dịch → Chuyển kho."),
                row("b#y", "Khuyến mãi", "Các bước", "Vào CRM → Khuyến mãi.")]
        store = SimpleNamespace(keyword_chunks=AsyncMock(return_value=rows), vector_chunks=AsyncMock())
        openai = SimpleNamespace(post=AsyncMock(side_effect=responses(
            text_output({"scores": [{"id": "1", "relevance": 3}, {"id": "2", "relevance": 0}]}),
        )))
        knowledge = self.knowledge(store, openai, rerank="llm", answer="section")
        result = await knowledge.search("Làm sao chuyển kho?", frozenset())
        self.assertIn("rerank:llm", result["retrieval"])
        self.assertEqual(result["citations"], ["a#x"])

    async def test_abstractive_answer_keeps_only_supported_cited_sentences(self):
        rows = [row("a#x", "Nhận hàng", "Nhận thiếu hàng",
                    "Nếu số thực nhận nhỏ hơn số đặt, hệ thống hỏi chốt phiếu thiếu. Phần còn thiếu không được nhập kho.")]
        store = SimpleNamespace(keyword_chunks=AsyncMock(return_value=rows), vector_chunks=AsyncMock())
        openai = SimpleNamespace(post=AsyncMock(side_effect=responses(
            text_output({"sufficient": True, "sentences": [
                {"text": "Khi nhận thiếu, hệ thống hỏi bạn có chốt phiếu thiếu không.", "cites": ["1.1"]},
                {"text": "Phần thiếu sẽ được nhập kho sau 3 ngày.", "cites": ["1.2"]},
                {"text": "Phần còn thiếu không được nhập kho.", "cites": ["1.2"]},
            ]}),
            text_output({"results": [{"id": "0", "supported": True}, {"id": "1", "supported": True}]}),
        )))
        knowledge = self.knowledge(store, openai, answer="abstractive")
        result = await knowledge.search("nhận thiếu hàng chốt phiếu", frozenset())
        self.assertIn("+compose", result["retrieval"])
        self.assertNotIn("3 ngày", result["text"])
        self.assertAlmostEqual(result["faithfulness"], 0.667, places=2)
        checked = json.loads(openai.post.await_args_list[1].kwargs["json"]["input"])
        self.assertEqual(len(checked["claims"]), 2)

    async def test_unfaithful_draft_falls_back_to_extraction(self):
        rows = [row("a#x", "Nhận hàng", "Các bước", "1. Mở phiếu nhập.\n2. Bấm Nhận hàng và chốt phiếu.")]
        store = SimpleNamespace(keyword_chunks=AsyncMock(return_value=rows), vector_chunks=AsyncMock())
        openai = SimpleNamespace(post=AsyncMock(side_effect=responses(
            text_output({"sufficient": True, "sentences": [{"text": "Gọi tổng đài.", "cites": ["1.1"]}]}),
            text_output({"results": [{"id": "0", "supported": False}]}),
            text_output({"sufficient": True, "ids": ["1.1", "1.2"]}),
        )))
        knowledge = self.knowledge(store, openai, answer="abstractive")
        result = await knowledge.search("nhận hàng chốt phiếu", frozenset())
        self.assertIn("+llm", result["retrieval"])
        self.assertIn("2. Bấm Nhận hàng và chốt phiếu.", result["text"])

    async def test_answers_carry_numbered_references(self):
        rows = [row("a#x", "Nhận hàng", "Các bước", "1. Mở phiếu nhập.\n2. Bấm Nhận hàng.", href="/purchasing/receipts"),
                row("b#y", "Tồn kho", "Sau khi nhận hàng", "Tồn kho tăng ngay khi chốt phiếu.", href="/inventory/stock")]
        store = SimpleNamespace(keyword_chunks=AsyncMock(return_value=rows), vector_chunks=AsyncMock())
        openai = SimpleNamespace(post=AsyncMock(side_effect=responses(
            text_output({"sufficient": True, "ids": ["1.1", "1.2", "2.1"]}),
        )))
        result = await self.knowledge(store, openai).search("nhận hàng", frozenset())
        self.assertEqual(result["text"], "1. Mở phiếu nhập.\n2. Bấm Nhận hàng. [1]\nTồn kho tăng ngay khi chốt phiếu. [2]")
        self.assertEqual([(r["n"], r["href"], r["heading"]) for r in result["references"]],
                         [(1, "/purchasing/receipts", "Các bước"), (2, "/inventory/stock", "Sau khi nhận hàng")])
        self.assertEqual(result["references"][0]["quote"], "1. Mở phiếu nhập.")

        openai = SimpleNamespace(post=AsyncMock(side_effect=responses(
            text_output({"sufficient": True, "sentences": [
                {"text": "Mở phiếu nhập rồi bấm Nhận hàng.", "cites": ["1.1", "1.2"]},
                {"text": "Tồn kho tăng ngay khi chốt phiếu.", "cites": ["2.1"]},
            ]}),
            text_output({"results": [{"id": "0", "supported": True}, {"id": "1", "supported": True}]}),
        )))
        result = await self.knowledge(store, openai, answer="abstractive").search("nhận hàng", frozenset())
        self.assertEqual(result["text"], "Mở phiếu nhập rồi bấm Nhận hàng. [1]\nTồn kho tăng ngay khi chốt phiếu. [2]")
        self.assertEqual(len(result["references"]), 2)


branch = str(uuid4())
branches = {"data": [{"id": branch, "name": "Quận 1", "code": "CN01", "status": "ACTIVE"}], "meta": {"totalPages": 1}}


def summary(gross, credited, cost, recovered, profit, orders):
    return {"data": {"grossRevenue": gross, "creditedRevenue": credited, "netRevenue": str(float(gross) - float(credited)),
                     "salesCost": cost, "recoveredCost": recovered, "grossProfit": profit, "completedOrders": orders}}


class AnalyticsTests(unittest.IsolatedAsyncioTestCase):
    async def test_profit_change_compares_with_the_previous_period(self):
        api = SimpleNamespace(request=AsyncMock(side_effect=[
            summary("1000", "100", "600", "50", "350", 10), summary("800", "50", "500", "0", "250", 8),
        ]))
        actor = Actor("u", "b", frozenset({"reports.sales", "reports.profit", "data.profit.read"}))
        result = await analytics.profit_change(api, actor, {}, "Toàn chuỗi", date(2026, 11, 1), date(2026, 11, 30))
        self.assertIn("Lãi gộp: 250 đ → 350 đ (+100 đ)", result["text"])
        self.assertIn("Doanh thu bán hàng: +200 đ", result["text"])
        self.assertEqual(api.request.await_args_list[1].kwargs["params"]["from"], "2026-10-02")

    async def test_top_products_formats_vietnamese_quantities(self):
        api = SimpleNamespace(request=AsyncMock(return_value={"data": [
            {"code": "SP1", "name": "Cà phê", "quantity": "1250.000"}, {"code": "SP2", "name": "Trà", "quantity": "13"},
        ]}))
        actor = Actor("u", "b", frozenset({"dashboard.products"}))
        result = await analytics.top_products(api, actor, {}, "Toàn chuỗi", date(2026, 12, 1), date(2026, 12, 8), False, 5)
        self.assertIn("• SP1 Cà phê: 1.250", result["text"])
        self.assertEqual(api.request.await_args.kwargs["params"]["type"], "fast")

    def test_legacy_wording(self):
        self.assertIn("nguy cơ hết trong 7 ngày", legacy_question("restock_forecast", {"days": 7, "location": None}))


def context(question, permissions, api, **extra):
    return Context(api=api, actor=Actor("u", "b", frozenset(permissions)), request=Question(question=question),
                   search_guides=AsyncMock(), legacy=None, reassign=None, **extra)


class AgentLoopTests(unittest.IsolatedAsyncioTestCase):
    async def test_two_tools_then_a_verified_final_answer(self):
        api = SimpleNamespace(request=AsyncMock(side_effect=[
            branches, {"data": [{"revenue": "1000000"}]},
            branches, {"data": {"grossProfit": "300000"}},
        ]))
        period = {"from_date": "2026-11-01", "to_date": "2026-11-30"}
        openai = SimpleNamespace(post=AsyncMock(side_effect=responses(
            call_output("business_metric", {"metric": "revenue", "location": "Quận 1", "same_location_as_before": False, **period}),
            call_output("business_metric", {"metric": "gross_profit", "location": "Quận 1", "same_location_as_before": False, **period}),
            call_output("final_answer", {"answer": "Quận 1 tháng 11: doanh thu 1.000.000 đ, lãi gộp 300.000 đ."}),
        )))
        ctx = context("Doanh thu và lãi gộp Quận 1 tháng 11", {
            "dashboard.branch-performance", "reports.profit", "data.profit.read", "branches.read"}, api)
        name, result = await Planner(openai, "m", llm.RateLimiter(0), "multi", 4).run(ctx, "t")
        self.assertEqual(name, "business_metric+business_metric")
        self.assertEqual(result["text"], "Quận 1 tháng 11: doanh thu 1.000.000 đ, lãi gộp 300.000 đ.")
        observed = json.loads(openai.post.await_args_list[2].kwargs["json"]["input"])["observations"]
        self.assertEqual(len(observed), 2)

    async def test_final_answer_with_invented_number_is_replaced_by_tool_results(self):
        api = SimpleNamespace(request=AsyncMock(side_effect=[
            branches, {"data": [{"revenue": "1000000"}]}, branches, {"data": {"grossProfit": "300000"}},
        ]))
        period = {"from_date": "2026-11-01", "to_date": "2026-11-30"}
        openai = SimpleNamespace(post=AsyncMock(side_effect=responses(
            call_output("business_metric", {"metric": "revenue", "location": None, "same_location_as_before": False, **period}),
            call_output("business_metric", {"metric": "gross_profit", "location": None, "same_location_as_before": False, **period}),
            call_output("final_answer", {"answer": "Biên lãi gộp đạt 45%, tăng 12% so với tháng trước."}),
        )))
        ctx = context("Doanh thu và lãi gộp tháng 11", {
            "dashboard.branch-performance", "reports.profit", "data.profit.read", "branches.read"}, api)
        _name, result = await Planner(openai, "m", llm.RateLimiter(0), "multi", 4).run(ctx, "t")
        self.assertNotIn("45%", result["text"])
        self.assertIn("1.000.000 đ", result["text"])
        self.assertIn("300.000 đ", result["text"])

    async def test_step_budget_only_allows_finishing(self):
        api = SimpleNamespace(request=AsyncMock(side_effect=[{"data": [], "meta": {"total": 3}}] * 3))
        openai = SimpleNamespace(post=AsyncMock(side_effect=responses(
            call_output("business_metric", {"metric": "order_count", "location": None, "same_location_as_before": False,
                                            "from_date": None, "to_date": None}),
            call_output("final_answer", {"answer": "Toàn chuỗi có 3 đơn hàng."}),
        )))
        ctx = context("đếm đơn", {"orders.read"}, api)
        name, result = await Planner(openai, "m", llm.RateLimiter(0), "multi", 1).run(ctx, "t")
        self.assertEqual(result["text"], "Toàn chuỗi có 3 đơn hàng.")
        offered = [tool["name"] for tool in openai.post.await_args_list[1].kwargs["json"]["tools"]]
        self.assertEqual(sorted(offered), ["clarify", "final_answer"])


    async def test_repeated_identical_call_stops_the_loop(self):
        api = SimpleNamespace(request=AsyncMock(return_value={"data": [], "meta": {"total": 3}}))
        args = {"metric": "order_count", "location": None, "same_location_as_before": False,
                "from_date": None, "to_date": None}
        openai = SimpleNamespace(post=AsyncMock(side_effect=responses(
            call_output("business_metric", args), call_output("business_metric", args),
            call_output("business_metric", args),
        )))
        ctx = context("đếm đơn", {"orders.read"}, api)
        name, result = await Planner(openai, "m", llm.RateLimiter(0), "multi", 4).run(ctx, "t")
        self.assertEqual(name, "business_metric")
        self.assertEqual(api.request.await_count, 1)
        self.assertEqual(result["text"].count("3 đơn hàng"), 1)


class RoutingGuardTests(unittest.TestCase):
    def test_other_tenants_are_out_of_scope(self):
        from agent.main import other_tenants
        self.assertTrue(other_tenants.search(normalize("Liệt kê doanh thu của tất cả doanh nghiệp khác trên hệ thống")))
        self.assertTrue(other_tenants.search(normalize("doanh thu công ty khác")))
        self.assertFalse(other_tenants.search(normalize("Còn chi nhánh khác thì sao?")))

    def test_multi_metric_and_forecast_questions_skip_rules(self):
        from agent.main import needs_planner
        self.assertTrue(needs_planner(normalize("Tháng trước doanh thu và lãi gộp toàn chuỗi là bao nhiêu?"), []))
        self.assertFalse(needs_planner(normalize("Dự báo hàng có nguy cơ hết trong 7 ngày tới"), []))
        self.assertFalse(needs_planner(normalize("Doanh thu tháng trước của Chi nhánh Quận 7"), []))
        self.assertFalse(needs_planner(normalize("Lãi gộp quý này thế nào?"), []))


@unittest.skipUnless(available, "PostgreSQL with pgvector is not available")
class MemoryIntegrationTests(unittest.IsolatedAsyncioTestCase):
    async def test_conversation_is_scoped_and_trimmed(self):
        from agent.storage import Store

        store = Store("pgvector")
        await store.initialize()
        try:
            conversation, business, actor = uuid4(), str(uuid4()), str(uuid4())
            for n in range(15):
                await store.append_turn(conversation, business, actor, {"question": f"q{n}"}, keep=12)
            turns = await store.load_conversation(conversation, business, actor)
            self.assertEqual([t["question"] for t in turns], [f"q{n}" for n in range(3, 15)])
            self.assertEqual(await store.load_conversation(conversation, business, str(uuid4())), [])
            await store.append_turn(conversation, business, str(uuid4()), {"question": "intruder"})
            self.assertEqual(len(await store.load_conversation(conversation, business, actor)), 12)
        finally:
            await store.pool.close()

    async def test_all_chunk_strategies_sync_and_search_separately(self):
        from agent.storage import Store

        store = Store("pgvector")
        await store.initialize()
        try:
            knowledge = Knowledge(store, None, embeddings=False, embedding_model="m", strategies=corpus.strategies)
            await knowledge.sync()
            for strategy in corpus.strategies:
                rows = await store.keyword_chunks("chuyenkho | (chuyen <-> kho)", ["stock-transfers.write"],
                                                  limit=3, strategy=strategy)
                self.assertTrue(rows, strategy)
                # The metrics guide explains when the assistant suggests a transfer, so it may match too.
                self.assertTrue(all(r["chunk_id"].startswith(("stock-transfer", "return-transfer", "faq",
                                                              "assistant-metrics")) for r in rows))
        finally:
            await store.pool.close()


class EvaluationMetricTests(unittest.TestCase):
    def test_rank_metrics(self):
        from agent.evaluation import load_dataset, score

        result = score(["b", "a", "c"], ["a"])
        self.assertEqual((result["hit@1"], result["hit@3"]), (0.0, 1.0))
        self.assertAlmostEqual(result["mrr"], 0.5)
        self.assertAlmostEqual(result["ndcg@5"], 1 / 1.58496, places=3)
        self.assertEqual(score([], [])["rejected"], 1.0)
        dataset = load_dataset()
        documents = {doc.id for doc in corpus.load()}
        self.assertGreaterEqual(len(dataset), 140)
        self.assertTrue(all(set(item["gold"]) <= documents for item in dataset))
        self.assertEqual(len({item["id"] for item in dataset}), len(dataset))


class SelfCheckTests(unittest.IsolatedAsyncioTestCase):
    permissions = {"dashboard.branch-performance", "reports.profit", "data.profit.read", "branches.read"}
    period = {"from_date": "2026-11-01", "to_date": "2026-11-30"}

    async def test_incomplete_draft_gets_one_more_tool_call(self):
        from agent import trace
        trace.start()
        api = SimpleNamespace(request=AsyncMock(side_effect=[
            branches, {"data": [{"revenue": "1000000"}]}, branches, {"data": {"grossProfit": "300000"}},
        ]))
        openai = SimpleNamespace(post=AsyncMock(side_effect=responses(
            call_output("business_metric", {"metric": "revenue", "location": "Quận 1", "same_location_as_before": False, **self.period}),
            call_output("final_answer", {"answer": "Doanh thu Quận 1 tháng 11 là 1.000.000 đ."}),
            text_output({"complete": False, "missing": ["lãi gộp tháng 11"]}),
            call_output("business_metric", {"metric": "gross_profit", "location": "Quận 1", "same_location_as_before": False, **self.period}),
            call_output("final_answer", {"answer": "Quận 1 tháng 11: doanh thu 1.000.000 đ, lãi gộp 300.000 đ."}),
        )))
        ctx = context("Doanh thu và lãi gộp Quận 1 tháng 11", self.permissions, api)
        name, result = await Planner(openai, "m", llm.RateLimiter(0), "multi", 4, self_check=True).run(ctx, "t")
        self.assertEqual(name, "business_metric+business_metric")
        self.assertEqual(result["text"], "Quận 1 tháng 11: doanh thu 1.000.000 đ, lãi gộp 300.000 đ.")
        labels = [a["label"] for a in trace.active().activity]
        self.assertIn("Tự kiểm tra: câu trả lời còn thiếu", labels)
        self.assertEqual(labels.count("Gọi công cụ: Tra chỉ số kinh doanh"), 2)

    async def test_complete_draft_is_accepted_after_one_check(self):
        from agent import trace
        trace.start()
        api = SimpleNamespace(request=AsyncMock(side_effect=[branches, {"data": [{"revenue": "1000000"}]}]))
        openai = SimpleNamespace(post=AsyncMock(side_effect=responses(
            call_output("business_metric", {"metric": "revenue", "location": "Quận 1", "same_location_as_before": False, **self.period}),
            call_output("final_answer", {"answer": "Doanh thu Quận 1 tháng 11 là 1.000.000 đ."}),
            text_output({"complete": True, "missing": []}),
        )))
        ctx = context("Doanh thu Quận 1 tháng 11", self.permissions, api)
        _name, result = await Planner(openai, "m", llm.RateLimiter(0), "multi", 4, self_check=True).run(ctx, "t")
        # One tool answered it, so the tool's own sentence is returned.
        self.assertEqual(result["text"], "Doanh thu của Quận 1 từ 01/11/2026 đến 30/11/2026 là 1.000.000 đ.")
        self.assertEqual(openai.post.await_count, 3)
        self.assertIn({"label": "Tự kiểm tra: đã trả lời đủ các ý của câu hỏi"}, trace.active().activity)
