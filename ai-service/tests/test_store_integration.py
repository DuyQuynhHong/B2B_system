"""Runs against a real PostgreSQL with pgvector.

Set the usual PG* variables and AI_TEST_DATABASE=1 to use your own server, or install the
``pgserver`` package to start a throwaway one. Skipped otherwise.
"""

import json
import os
import tempfile
import unittest
from uuid import uuid4

from agent import corpus
from agent.knowledge import Knowledge
from agent.storage import Store


server = None


def database() -> bool:
    if os.getenv("AI_TEST_DATABASE") == "1":
        return True
    try:
        import pgserver
    except ImportError:
        return False
    global server
    server = pgserver.get_server(tempfile.mkdtemp(prefix="ikiot-ai-pg-"), cleanup_mode="delete")
    server.psql("CREATE DATABASE ikiot_ai_test;")
    os.environ.update({
        "PGHOST": server.get_uri().split("host=")[1], "PGDATABASE": "ikiot_ai_test", "PGUSER": "postgres",
    })
    return True


available = database()


def unit(index: int, size: int = 8) -> str:
    return json.dumps([1.0 if i == index else 0.0 for i in range(size)])


@unittest.skipUnless(available, "PostgreSQL with pgvector is not available")
class StoreIntegrationTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.store = Store("pgvector")
        await self.store.initialize()
        async with self.store.pool.connection() as conn:
            await conn.execute(
                "TRUNCATE knowledge_chunks, chunk_embeddings, assistant_interactions, assistant_conversations, "
                "assistant_answer_cache"
            )

    async def asyncTearDown(self):
        await self.store.pool.close()

    async def test_sync_is_incremental_and_search_respects_permissions(self):
        knowledge = Knowledge(self.store, None, embeddings=False, embedding_model="m")
        self.assertEqual(await knowledge.sync(), len(knowledge.chunks))
        self.assertEqual(await knowledge.sync(), 0)

        allowed = await knowledge.search("Nhận thiếu hàng thì chốt phiếu nhập thế nào?",
                                         frozenset({"purchases.complete"}))
        self.assertEqual(allowed["status"], "answered")
        self.assertEqual(allowed["sources"][0]["href"], "/exchange/imports")
        hidden = await knowledge.search("Nhận thiếu hàng thì chốt phiếu nhập thế nào?", frozenset())
        self.assertNotIn("/exchange/imports", [s["href"] for s in hidden["sources"]])

        changed = [c for c in knowledge.chunks if c.doc_id != "receive-purchase"]
        self.assertGreater(await self.store.sync_chunks(changed), 0)
        rows = await self.store.keyword_chunks("chot <-> phieu", ["purchases.complete"], limit=50)
        self.assertNotIn("receive-purchase", {row["doc_id"] for row in rows})

    async def test_vector_search_filters_by_model_and_permission(self):
        chunks = corpus.chunks(corpus.load())[:3]
        await self.store.sync_chunks(chunks)
        self.assertEqual(len(await self.store.missing_embeddings("m")), 3)
        await self.store.set_embeddings("m", [(c.id, unit(i)) for i, c in enumerate(chunks)])
        self.assertEqual(await self.store.missing_embeddings("m"), [])
        self.assertEqual(len(await self.store.missing_embeddings("other")), 3)
        everything = sorted({p for c in chunks for p in c.permissions})
        rows = await self.store.vector_chunks(unit(1), "m", everything, limit=1)
        self.assertEqual(rows[0]["chunk_id"], chunks[1].id)
        self.assertAlmostEqual(float(rows[0]["similarity"]), 1.0)
        self.assertEqual(await self.store.vector_chunks(unit(1), "other", everything), [])
        if chunks[1].permissions:
            rows = await self.store.vector_chunks(unit(1), "m", [], limit=3)
            self.assertNotIn(chunks[1].id, [row["chunk_id"] for row in rows])

    async def test_feedback_only_from_the_same_user_and_business(self):
        business, actor = str(uuid4()), str(uuid4())
        interaction = await self.store.record_interaction({
            "business_id": business, "actor_id": actor, "route": "guide", "tool": None,
            "status": "answered", "error_code": None, "latency_ms": 12, "question": "q", "sources": ["/x"],
        })
        self.assertFalse(await self.store.save_feedback(interaction, str(uuid4()), actor, 1, None))
        self.assertFalse(await self.store.save_feedback(interaction, business, str(uuid4()), 1, None))
        self.assertTrue(await self.store.save_feedback(interaction, business, actor, -1, "sai"))
        report = await self.store.interaction_report(30)
        self.assertEqual(report["routes"][0]["down"], 1)
        self.assertEqual(report["unanswered"][0]["question"], "q")

    async def test_answer_cache_is_per_business_counts_hits_and_forgets_disliked_answers(self):
        business, other, actor = str(uuid4()), str(uuid4()), str(uuid4())
        await self.store.cache_answer("k1", business, {"status": "answered", "text": "Bấm Lưu. [1]"})
        hit = await self.store.cached_answer("k1", business, 7)
        self.assertEqual(hit[0]["text"], "Bấm Lưu. [1]")
        self.assertIsNone(await self.store.cached_answer("k1", other, 7))
        # Another business cannot overwrite the entry.
        await self.store.cache_answer("k1", other, {"status": "answered", "text": "khác"})
        self.assertEqual((await self.store.cached_answer("k1", business, 7))[0]["text"], "Bấm Lưu. [1]")
        self.assertEqual((await self.store.interaction_report(30))["answer_cache"], {"answers": 1, "hits": 2})

        interaction = await self.store.record_interaction({
            "business_id": business, "actor_id": actor, "route": "cache", "tool": None, "status": "answered",
            "error_code": None, "latency_ms": 3, "question": "q", "sources": [], "trace": {"cache_key": "k1"},
        })
        await self.store.forget_cached(interaction, other)
        self.assertIsNotNone(await self.store.cached_answer("k1", business, 7))
        await self.store.forget_cached(interaction, business)
        self.assertIsNone(await self.store.cached_answer("k1", business, 7))
