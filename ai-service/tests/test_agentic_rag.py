"""Agentic RAG: retrieval is a tool the agent drives.

The agent decides what to look up, reads the coverage signal, rewrites the query when the evidence
is weak, and must cite the evidence ids it used. Uncited or invented citations fall back to the
extractive help-center answer.
"""

import json
import unittest
from types import SimpleNamespace
from unittest.mock import AsyncMock

from agent import corpus, llm
from agent.contracts import normalize
from agent.knowledge import Knowledge
from agent.main import mixed_question
from agent.storage import Store
from agent.tools import KnowledgeArgs, Planner, max_searches, search_evidence
from tests.test_deep import call_output, context, responses
from tests.test_store_integration import available


def passage(chunk_id, title, heading, sentences, href="/x", source="guide"):
    return {"chunk_id": chunk_id, "title": title, "heading": heading, "href": href, "source": source,
            "sentences": sentences}


transfer = passage("stock-transfer#nhan-hang", "Chuyển kho", "Nhận hàng",
                   ["Nơi nhận bấm Xác nhận đã nhận hàng.", "Tồn nơi nhận chỉ tăng sau bước này."],
                   href="/inventory/transfers")
faq = passage("faq-stock#chuyen-kho", "Vì sao tồn kho chưa thay đổi", "Chuyển kho",
              ["Trong lúc phiếu Đang vận chuyển, hàng không nằm trong tồn của nơi nào."],
              href="/inventory/stock", source="faq")


def with_evidence(question, permissions, api, *answers):
    calls = []

    async def evidence(text, sources, exclude):
        calls.append({"query": text, "sources": sources, "exclude": set(exclude)})
        return answers[len(calls) - 1]

    ctx = context(question, permissions, api, evidence=evidence)
    ctx.search_guides = AsyncMock(return_value={"status": "answered", "text": "Hướng dẫn trích từ tài liệu.",
                                                "sources": [{"title": "Chuyển kho", "href": "/inventory/transfers"}]})
    return ctx, calls


class EvidenceToolTests(unittest.IsolatedAsyncioTestCase):
    async def test_ids_stay_unique_across_searches_and_seen_sections_are_skipped(self):
        ctx, calls = with_evidence("q", set(), None,
                                   {"passages": [transfer], "coverage": "weak", "missing_terms": ["van chuyen"]},
                                   {"passages": [faq], "coverage": "strong", "missing_terms": []})
        first = await search_evidence(ctx, KnowledgeArgs(query="nhận hàng chuyển kho"))
        second = await search_evidence(ctx, KnowledgeArgs(query="hàng đang vận chuyển", source="faq"))
        self.assertIn("[E1] Nơi nhận bấm", first["text"])
        self.assertIn("[E3] Trong lúc phiếu", second["text"])
        self.assertEqual(first["coverage"], "weak")
        self.assertEqual(calls[1]["sources"], ["faq"])
        self.assertEqual(calls[1]["exclude"], {"stock-transfer#nhan-hang"})
        self.assertEqual(set(ctx.cited), {"E1", "E2", "E3"})

    async def test_a_wrong_source_guess_is_widened_to_every_source(self):
        ctx, calls = with_evidence("q", set(), None,
                                   {"passages": [], "coverage": "none", "missing_terms": ["huy"]},
                                   {"passages": [transfer], "coverage": "strong", "missing_terms": []})
        found = await search_evidence(ctx, KnowledgeArgs(query="quy định hủy đơn", source="policy"))
        self.assertEqual([c["sources"] for c in calls], [["policy"], None])
        self.assertEqual(found["coverage"], "strong")
        self.assertIn("[E1]", found["text"])

    async def test_repeated_query_and_budget_are_refused_without_searching(self):
        answers = [{"passages": [], "coverage": "none", "missing_terms": []}] * 5
        ctx, calls = with_evidence("q", set(), None, *answers)
        await search_evidence(ctx, KnowledgeArgs(query="Chuyển kho"))
        again = await search_evidence(ctx, KnowledgeArgs(query="chuyen kho"))
        self.assertEqual(again["status"], "insufficient")
        self.assertEqual(len(calls), 1)
        for n in range(max_searches):
            await search_evidence(ctx, KnowledgeArgs(query=f"truy vấn {n}"))
        self.assertEqual(len(calls), max_searches)


class AgenticLoopTests(unittest.IsolatedAsyncioTestCase):
    async def test_weak_evidence_triggers_a_rewritten_search_then_a_cited_answer(self):
        ctx, _calls = with_evidence(
            "Chuyển kho rồi mà kho nhận chưa thấy hàng?", set(), None,
            {"passages": [transfer], "coverage": "weak", "missing_terms": ["chua thay"]},
            {"passages": [faq], "coverage": "strong", "missing_terms": []},
        )
        openai = SimpleNamespace(post=AsyncMock(side_effect=responses(
            call_output("search_knowledge", {"query": "kho nhận chưa thấy hàng chuyển kho", "source": "any"}),
            call_output("search_knowledge", {"query": "hàng đang vận chuyển không nằm trong tồn", "source": "faq"}),
            call_output("final_answer", {
                "answer": "Hàng đang vận chuyển chưa thuộc tồn kho nơi nào [E3]. Kho nhận cần bấm Xác nhận "
                          "đã nhận hàng thì tồn mới tăng [E1, E2].",
                "citations": ["E3", "E1", "E2"]}),
        )))
        name, result = await Planner(openai, "m", llm.RateLimiter(0), "multi", 4).run(ctx, "t")
        self.assertEqual(name, "search_knowledge+search_knowledge")
        self.assertNotIn("[E", result["text"])
        self.assertTrue(result["grounding"]["accepted"])
        self.assertEqual({s["href"] for s in result["sources"]}, {"/inventory/transfers", "/inventory/stock"})
        second_turn = json.loads(openai.post.await_args_list[1].kwargs["json"]["input"])["observations"][0]
        self.assertEqual(second_turn["coverage"], "weak")
        self.assertEqual(second_turn["searches_left"], max_searches - 1)
        ctx.search_guides.assert_not_awaited()

    async def test_answering_on_weak_evidence_is_sent_back_for_one_more_search(self):
        ctx, calls = with_evidence(
            "Muốn hủy đơn thì làm thế nào?", set(), None,
            {"passages": [transfer], "coverage": "weak", "missing_terms": ["huy"]},
            {"passages": [faq], "coverage": "strong", "missing_terms": []},
        )
        openai = SimpleNamespace(post=AsyncMock(side_effect=responses(
            call_output("search_knowledge", {"query": "quy định hủy đơn", "source": "any"}),
            call_output("final_answer", {"answer": "Chưa đủ căn cứ.", "citations": ["E1"]}),
            call_output("search_knowledge", {"query": "cách hủy đơn hàng", "source": "guide"}),
            call_output("final_answer", {"answer": "Hàng đang vận chuyển chưa thuộc tồn nơi nào.",
                                         "citations": ["E3"]}),
        )))
        _name, result = await Planner(openai, "m", llm.RateLimiter(0), "multi", 4).run(ctx, "t")
        self.assertEqual(len(calls), 2)
        self.assertEqual(result["text"], "Hàng đang vận chuyển chưa thuộc tồn nơi nào. [1]")
        nudge = json.loads(openai.post.await_args_list[2].kwargs["json"]["input"])["observations"][-1]
        self.assertEqual(nudge["tool"], "retrieval_check")

    async def test_invented_citation_falls_back_to_the_extractive_answer(self):
        ctx, _ = with_evidence("Vì sao kho nhận chưa thấy hàng?", set(), None,
                               {"passages": [transfer], "coverage": "strong", "missing_terms": []})
        openai = SimpleNamespace(post=AsyncMock(side_effect=responses(
            call_output("search_knowledge", {"query": "kho nhận chưa thấy hàng", "source": "any"}),
            call_output("final_answer", {"answer": "Hệ thống tự cộng tồn sau 24 giờ.", "citations": ["E9"]}),
        )))
        _name, result = await Planner(openai, "m", llm.RateLimiter(0), "multi", 4).run(ctx, "t")
        self.assertEqual(result["text"], "Hướng dẫn trích từ tài liệu.")
        self.assertFalse(result["grounding"]["accepted"])
        self.assertEqual(result["grounding"]["unknown_citations"], 1)

    async def test_uncited_answer_is_not_accepted(self):
        ctx, _ = with_evidence("Vì sao kho nhận chưa thấy hàng?", set(), None,
                               {"passages": [transfer], "coverage": "strong", "missing_terms": []})
        openai = SimpleNamespace(post=AsyncMock(side_effect=responses(
            call_output("search_knowledge", {"query": "kho nhận chưa thấy hàng", "source": "any"}),
            call_output("final_answer", {"answer": "Kho nhận cần xác nhận.", "citations": []}),
        )))
        _name, result = await Planner(openai, "m", llm.RateLimiter(0), "multi", 4).run(ctx, "t")
        self.assertFalse(result["grounding"]["accepted"])

    async def test_figures_and_evidence_combine_in_one_grounded_answer(self):
        api = SimpleNamespace(request=AsyncMock(return_value={"data": [], "meta": {"total": 15}}))
        cancel = passage("cancel-edit-order#huy-don", "Hủy và sửa đơn", "Hủy đơn",
                         ["Chỉ hủy được đơn chưa giao."], href="/sales/orders")
        ctx, _ = with_evidence("Có bao nhiêu đơn bị hủy tháng 11 và quy định hủy đơn thế nào?",
                               {"orders.read"}, api,
                               {"passages": [cancel], "coverage": "strong", "missing_terms": []})
        query = {"resource": "orders", "operation": "count", "status": "CANCELLED", "kind": None,
                 "from_date": "2026-11-01", "to_date": "2026-11-30", "location": None,
                 "min_amount": None, "min_inclusive": False, "max_amount": None, "max_inclusive": False,
                 "keyword": None, "limit": 10, "order": "newest"}
        openai = SimpleNamespace(post=AsyncMock(side_effect=responses(
            call_output("query_records", query),
            call_output("search_knowledge", {"query": "quy định hủy đơn hàng", "source": "guide"}),
            call_output("final_answer", {"answer": "Tháng 11 có 15 đơn bị hủy. Chỉ hủy được đơn chưa giao.",
                                         "citations": ["E1"]}),
        )))
        name, result = await Planner(openai, "m", llm.RateLimiter(0), "multi", 4).run(ctx, "t")
        self.assertEqual(name, "query_records+search_knowledge")
        self.assertEqual(result["text"], "Tháng 11 có 15 đơn bị hủy. Chỉ hủy được đơn chưa giao. [1]")
        self.assertIn("/sales/orders", {s["href"] for s in result["sources"]})
        self.assertEqual(result["references"], [{"n": 1, "title": "Hủy và sửa đơn", "heading": "Hủy đơn",
                                                 "href": "/sales/orders", "quote": "Chỉ hủy được đơn chưa giao."}])

    async def test_inline_evidence_ids_become_section_numbers(self):
        api = SimpleNamespace(request=AsyncMock(return_value={"data": [], "meta": {"total": 15}}))
        cancel = passage("cancel-edit-order#huy-don", "Hủy và sửa đơn", "Hủy đơn",
                         ["Chỉ hủy được đơn chưa giao.", "Đơn đã hủy không khôi phục được."], href="/sales/orders")
        ctx, _ = with_evidence("Quy định hủy đơn thế nào?", {"orders.read"}, api,
                               {"passages": [cancel, transfer], "coverage": "strong", "missing_terms": []})
        openai = SimpleNamespace(post=AsyncMock(side_effect=responses(
            call_output("search_knowledge", {"query": "quy định hủy đơn hàng", "source": "guide"}),
            call_output("final_answer", {"answer": "Chỉ hủy được đơn chưa giao [E1][E2]. Hàng đang chuyển "
                                                   "chưa thuộc kho nào [E3].", "citations": ["E1", "E2", "E3"]}),
        )))
        _name, result = await Planner(openai, "m", llm.RateLimiter(0), "multi", 4).run(ctx, "t")
        self.assertEqual(result["text"], "Chỉ hủy được đơn chưa giao [1]. Hàng đang chuyển chưa thuộc kho nào [2].")
        self.assertEqual([r["n"] for r in result["references"]], [1, 2])

    async def test_invented_number_in_a_cited_answer_is_rejected(self):
        ctx, _ = with_evidence("Vì sao kho nhận chưa thấy hàng?", set(), None,
                               {"passages": [transfer], "coverage": "strong", "missing_terms": []})
        openai = SimpleNamespace(post=AsyncMock(side_effect=responses(
            call_output("search_knowledge", {"query": "kho nhận chưa thấy hàng", "source": "any"}),
            call_output("final_answer", {"answer": "Tồn tăng sau 2 giờ.", "citations": ["E1"]}),
        )))
        _name, result = await Planner(openai, "m", llm.RateLimiter(0), "multi", 4).run(ctx, "t")
        self.assertFalse(result["grounding"]["accepted"])

    def test_how_to_is_withdrawn_after_the_direct_lookup_failed(self):
        ctx = context("cách làm x", set(), None, evidence=AsyncMock(), retrieval_failed=True)
        names = [t["name"] for t in Planner(None, "m", llm.RateLimiter(0), "multi").tools(ctx, agent=True)]
        self.assertNotIn("how_to", names)
        self.assertIn("search_knowledge", names)


class RoutingTests(unittest.TestCase):
    def test_mixed_questions_need_figures_and_documentation(self):
        self.assertTrue(mixed_question(normalize("Có bao nhiêu đơn bị hủy và cách xử lý thế nào?")))
        self.assertFalse(mixed_question(normalize("Làm sao tạo phiếu nhập?")))
        self.assertFalse(mixed_question(normalize("Có bao nhiêu nhà cung cấp?")))


class SourceTests(unittest.TestCase):
    def test_documents_carry_their_knowledge_source(self):
        documents = {doc.id: doc for doc in corpus.load()}
        self.assertEqual(documents["assistant-metrics"].source, "metrics")
        self.assertEqual(documents["faq-stock-did-not-change"].source, "faq")
        self.assertEqual(documents["stock-transfer"].source, "guide")
        self.assertTrue(all(c.source == "metrics" for c in corpus.split(documents["assistant-metrics"])))


@unittest.skipUnless(available, "PostgreSQL with pgvector is not available")
class EvidenceStoreTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.store = Store("pgvector")
        await self.store.initialize()
        async with self.store.pool.connection() as conn:
            await conn.execute("TRUNCATE knowledge_chunks, chunk_embeddings")
        self.knowledge = Knowledge(self.store, None, embeddings=False, embedding_model="m")
        await self.knowledge.sync()

    async def asyncTearDown(self):
        await self.store.pool.close()

    async def test_source_filter_and_coverage(self):
        everything = frozenset({"inventory.read", "inventory.transfer", "transfers.read", "transfers.receive"})
        metrics = await self.knowledge.evidence("tồn khả dụng sắp hết hàng tính thế nào", everything,
                                                sources=["metrics"])
        self.assertTrue(metrics["passages"])
        self.assertEqual({p["source"] for p in metrics["passages"]}, {"metrics"})
        self.assertEqual(metrics["coverage"], "strong")
        guides = await self.knowledge.evidence("tồn khả dụng sắp hết hàng tính thế nào", everything,
                                               sources=["guide"])
        self.assertNotIn("assistant-metrics", {p["chunk_id"].split("#")[0] for p in guides["passages"]})
        seen = {p["chunk_id"] for p in metrics["passages"]}
        again = await self.knowledge.evidence("tồn khả dụng sắp hết hàng tính thế nào", everything,
                                              sources=["metrics"], exclude=seen)
        self.assertFalse(seen & {p["chunk_id"] for p in again["passages"]})

    async def test_nonsense_query_reports_no_coverage(self):
        found = await self.knowledge.evidence("zxqv plorb", frozenset())
        self.assertEqual(found["coverage"], "none")
