import unittest

import httpx

from qa.openai_guard import EMBEDDINGS_MODEL, TrialTransport


class ApprovedTrialTest(unittest.IsolatedAsyncioTestCase):
    async def test_unapproved_question_cannot_reach_openai(self):
        calls = []

        async def record(request):
            calls.append(request.url.path)
            return httpx.Response(200, json={})

        transport = TrialTransport(httpx.MockTransport(record))
        self.assertEqual(len(transport.approved_questions), 4)
        self.assertEqual(len(transport.guides), 11)
        async with httpx.AsyncClient(transport=transport) as client:
            for question in [*transport.approved_questions, "Hướng dẫn tồn kho"]:
                result = await client.post("https://api.openai.com/v1/embeddings", json={
                    "model": EMBEDDINGS_MODEL, "input": [question], "encoding_format": "float",
                })
                self.assertEqual(result.status_code, 200 if question in transport.approved_questions else 403)
        self.assertEqual(calls, ["/v1/embeddings"] * 4)
