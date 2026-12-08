import json
import unittest

import httpx

from qa.openai_guard import EMBEDDINGS_MODEL, TrialTransport


class ApprovedTrialTest(unittest.IsolatedAsyncioTestCase):
    async def test_only_approved_questions_and_corpus_text_reach_openai(self):
        calls = []

        async def record(request):
            calls.append(request.url.path)
            return httpx.Response(200, json={})

        transport = TrialTransport(httpx.MockTransport(record))
        self.assertEqual(len(transport.approved_questions), 4)
        guide = next(iter(transport.guides))
        async with httpx.AsyncClient(transport=transport) as client:
            for text, allowed in [
                *[(question, True) for question in transport.approved_questions],
                (guide, True), ("Hướng dẫn tồn kho", False),
            ]:
                result = await client.post("https://api.openai.com/v1/embeddings", json={
                    "model": EMBEDDINGS_MODEL, "input": [text], "encoding_format": "float",
                })
                self.assertEqual(result.status_code, 200 if allowed else 403, text)
            planner = await client.post("https://api.openai.com/v1/responses", json={
                "model": "m", "store": False, "tools": [], "input": "{}",
            })
            self.assertEqual(planner.status_code, 403)
            leaked = await client.post("https://api.openai.com/v1/responses", json={
                "model": "m", "store": False, "input": json.dumps({
                    "question": next(iter(transport.approved_questions)),
                    "sections": [{"section": "x", "sentences": [{"id": "1.1", "text": "Tên khách: A"}]}],
                }), "text": {"format": {"name": "help_center_selection"}},
            })
            self.assertEqual(leaked.status_code, 403)
        self.assertEqual(calls, ["/v1/embeddings"] * 5)
