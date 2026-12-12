import unittest
from datetime import datetime
from types import SimpleNamespace
from unittest.mock import AsyncMock

from agent import cache, trace
from agent.ikiot import Actor


class MemoryStore:
    def __init__(self):
        self.rows = {}

    async def cached_answer(self, key, business_id, days):
        row = self.rows.get(key)
        return (row[1], datetime(2026, 12, 1, 9, 30)) if row and row[0] == business_id else None

    async def cache_answer(self, key, business_id, answer):
        self.rows[key] = (business_id, answer)


manager = Actor("u", "b1", frozenset({"inventory.read", "orders.read"}))


class CacheTests(unittest.IsolatedAsyncioTestCase):
    def test_key_ignores_case_spacing_and_trailing_punctuation_but_not_accents(self):
        base = cache.key("Làm sao tạo phiếu chuyển kho?", manager, "r1", "extractive")
        self.assertEqual(base, cache.key("  làm sao  tạo phiếu chuyển kho ", manager, "r1", "extractive"))
        self.assertNotEqual(base, cache.key("Làm sao tạo phiếu chuyển kho?", manager, "r2", "extractive"))
        self.assertNotEqual(base, cache.key("Làm sao tạo phiếu chuyển kho?", manager, "r1", "abstractive"))
        self.assertNotEqual(base, cache.key("Lam sao tao phieu chuyen kho?", manager, "r1", "extractive"))
        cashier = Actor("u", "b1", frozenset({"orders.read"}))
        self.assertNotEqual(base, cache.key("Làm sao tạo phiếu chuyển kho?", cashier, "r1", "extractive"))
        other = Actor("u", "b2", manager.permissions)
        self.assertNotEqual(base, cache.key("Làm sao tạo phiếu chuyển kho?", other, "r1", "extractive"))

    def test_only_document_answers_are_stored(self):
        answered = {"status": "answered", "text": "Bấm Lưu. [1]"}
        self.assertTrue(cache.storable("guide", None, answered))
        self.assertTrue(cache.storable("planner", "search_knowledge+search_knowledge", answered))
        self.assertFalse(cache.storable("planner", "business_metric+search_knowledge", answered))
        self.assertFalse(cache.storable("rules", None, answered))
        self.assertFalse(cache.storable("guide", None, {"status": "insufficient", "text": "Chưa có"}))

    async def test_saved_answer_is_served_again_without_its_old_steps(self):
        store = MemoryStore()
        key = cache.key("Làm sao tạo phiếu chuyển kho?", manager, "r1", "extractive")
        await cache.save(store, key, "b1", {"status": "answered", "text": "Bấm Lưu. [1]", "interactionId": "x",
                                           "activity": [{"label": "Tìm trong tài liệu hướng dẫn (RAG)"}],
                                           "references": [{"n": 1, "title": "Chuyển kho", "href": "/inventory/transfers"}]})
        trace.start()
        hit = await cache.lookup(store, key, "b1", 7)
        self.assertEqual(hit["text"], "Bấm Lưu. [1]")
        self.assertNotIn("interactionId", hit)
        self.assertNotIn("activity", hit)
        self.assertEqual(hit["references"][0]["href"], "/inventory/transfers")
        self.assertEqual(trace.active().activity[0]["label"], "Dùng lại câu trả lời đã kiểm chứng cho cùng câu hỏi")
        self.assertIsNone(await cache.lookup(store, key, "b2", 7))

    async def test_database_errors_do_not_break_answers(self):
        import psycopg
        store = SimpleNamespace(cached_answer=AsyncMock(side_effect=psycopg.OperationalError()),
                                cache_answer=AsyncMock(side_effect=psycopg.OperationalError()))
        self.assertIsNone(await cache.lookup(store, "k", "b1", 7))
        await cache.save(store, "k", "b1", {"status": "answered"})


if __name__ == "__main__":
    unittest.main()
