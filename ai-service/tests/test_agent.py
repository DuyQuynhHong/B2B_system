import json
import unittest
from types import SimpleNamespace
from unittest.mock import AsyncMock
from uuid import uuid4

import httpx

from agent.contracts import AgentError, Question, normalize
from agent.ikiot import Actor, Ikiot
from agent.knowledge import Knowledge, vector_literal
from agent.operations import DeliveryActions, action_command, business_answer, guide_question


class RouterTests(unittest.TestCase):
    def test_action_never_treats_guidance_as_a_command(self):
        self.assertTrue(action_command(normalize("Phân công giao lại đơn RAG-X-DH-06863")))
        guide = normalize("Phân công giao lại như thế nào?")
        self.assertFalse(action_command(guide))
        self.assertTrue(guide_question(guide))

    def test_embedding_validates_dimensions(self):
        self.assertEqual(vector_literal([0.25, 0.75]), "[0.25,0.75]")
        for bad in ([0, 0], [float("nan")], ["1"], [True]):
            with self.assertRaises(ValueError):
                vector_literal(bad)


class AgentTests(unittest.IsolatedAsyncioTestCase):
    async def test_inventory_follow_up_uses_only_the_other_visible_branch(self):
        first, second, outside = (str(uuid4()) for _ in range(3))
        branches = {"data": [{"id": first, "name": "Chi nhánh A"}, {"id": second, "name": "Chi nhánh B"}]}
        api = SimpleNamespace(request=AsyncMock(side_effect=[branches, {"meta": {"total": 12}}, branches]))
        actor = Actor("user", "tenant", frozenset({"inventory.read", "branches.read"}))
        phrase = normalize("Còn chi nhánh kia thì sao?")
        request = Question(question="Còn chi nhánh kia thì sao?", businessHistory=[{
            "branchId": first, "metric": "inventory",
        }])
        answer = await business_answer(api, actor, request, phrase)
        self.assertIn("Chi nhánh B: 12", answer["text"])
        self.assertEqual(answer["businessContext"]["branchId"], second)
        self.assertEqual(api.request.await_args.kwargs["params"]["branchId"], second)

        request = Question(question="Còn chi nhánh kia thì sao?", businessHistory=[{
            "branchId": outside, "metric": "inventory",
        }])
        answer = await business_answer(api, actor, request, phrase)
        self.assertEqual(answer["status"], "insufficient")
        self.assertEqual(api.request.await_args.args[1], "branches")

    async def test_token_forwarded_for_identity_and_data(self):
        requests = []

        def mock(request):
            requests.append(request)
            if request.url.path.endswith("/auth/me"):
                return httpx.Response(200, json={"data": {
                    "id": str(uuid4()), "businessId": str(uuid4()),
                    "role": {"code": "MANAGER"}, "permissions": ["branches.read"],
                }})
            return httpx.Response(200, json={"data": [], "meta": {"total": 2}})

        token = "Bearer " + "a" * 43
        async with httpx.AsyncClient(
            base_url="http://ikiot/api/v1/", transport=httpx.MockTransport(mock)
        ) as client:
            api = Ikiot(client, token)
            actor = await api.actor()
            result = await business_answer(
                api, actor, Question(question="Có bao nhiêu chi nhánh?"), "co bao nhieu chi nhanh"
            )
        self.assertIn("2 chi nhánh", result["text"])
        self.assertEqual([r.url.path for r in requests], ["/api/v1/auth/me", "/api/v1/branches"])
        self.assertTrue(all(r.headers["authorization"] == token for r in requests))

    async def test_vector_lookup_only_sees_permitted_guides(self):
        with unittest.mock.patch.object(Knowledge, "ensure_index", new_callable=AsyncMock):
            store = SimpleNamespace(nearest=AsyncMock(return_value={
                "document_id": "record-delivery-result", "similarity": 0.8,
            }))
            openai = SimpleNamespace(post=AsyncMock(return_value=httpx.Response(
                200,
                request=httpx.Request("POST", "https://api.openai.com/v1/responses"),
                json={"output": [{"content": [{"type": "output_text", "text": '{"indices":[2]}'}]}]},
            )))
            knowledge = Knowledge(store, openai, True, "test-model", "test-response-model")
            knowledge.embed = AsyncMock(return_value=["[0.25,0.75]"])
            result = await knowledge.search(
                "Không giao được thì báo ở đâu? Email: test@example.com", frozenset({"deliveries.my"}),
            )
            self.assertEqual(result["retrieval"], "vector")
            self.assertEqual(result["sources"][0]["href"], "/fulfillment/my-deliveries")
            self.assertIn("Báo giao thất bại", result["explanation"])
            self.assertEqual(store.nearest.await_args.args[1], ["record-delivery-result"])
            payload = json.loads(openai.post.await_args.kwargs["json"]["input"])
            self.assertEqual(payload["question"], "Không giao được thì báo ở đâu? Email: [email]")
            self.assertEqual(payload["sentences"][2], result["explanation"])
            self.assertEqual((await knowledge.search("Hướng dẫn", frozenset()))["status"], "insufficient")

    async def test_confirmation_rechecks_and_does_not_repeat_completed_assignment(self):
        employee_id, delivery_id, order_id, proposal_id = (uuid4() for _ in range(4))
        actor = Actor(str(uuid4()), str(uuid4()), frozenset({"orders.read", "deliveries.read", "deliveries.assign"}))
        proposal = {
            "state": "pending", "employee_id": employee_id, "delivery_id": delivery_id,
            "order_id": order_id, "expected_version": "snapshot",
        }
        store = SimpleNamespace(claim=AsyncMock(side_effect=[proposal, {**proposal, "state": "confirmed"}]), finish=AsyncMock())
        api = SimpleNamespace(session_token="test-session", request=AsyncMock(side_effect=[
            {"data": [{"id": str(employee_id)}]},
            {"data": {"status": "FAILED", "updatedAt": "snapshot", "businessId": actor.business_id, "orderId": str(order_id)}},
            {"data": {"status": "ASSIGNED", "assignedTo": str(employee_id)}},
        ]))
        service = DeliveryActions(store, True)
        self.assertTrue((await service.confirm(api, actor, proposal_id))["confirmed"])
        self.assertTrue((await service.confirm(api, actor, proposal_id))["confirmed"])
        methods = [call.args[0] for call in api.request.await_args_list]
        self.assertEqual(methods, ["GET", "GET", "POST"])
        store.finish.assert_awaited_once_with(proposal_id, "confirmed")

    async def test_stale_proposal_does_not_call_mutation(self):
        employee_id, delivery_id, order_id, proposal_id = (uuid4() for _ in range(4))
        actor = Actor(str(uuid4()), str(uuid4()), frozenset({"orders.read", "deliveries.read", "deliveries.assign"}))
        store = SimpleNamespace(claim=AsyncMock(return_value={
            "state": "pending", "employee_id": employee_id, "delivery_id": delivery_id,
            "order_id": order_id, "expected_version": "old",
        }), finish=AsyncMock())
        api = SimpleNamespace(session_token="test-session", request=AsyncMock(side_effect=[
            {"data": [{"id": str(employee_id)}]},
            {"data": {"status": "FAILED", "updatedAt": "new", "businessId": actor.business_id, "orderId": str(order_id)}},
        ]))
        with self.assertRaises(AgentError) as raised:
            await DeliveryActions(store, True).confirm(api, actor, proposal_id)
        self.assertEqual(raised.exception.code, "PREVIEW_STALE")
        self.assertEqual([call.args[0] for call in api.request.await_args_list], ["GET", "GET"])
        store.finish.assert_awaited_once_with(proposal_id, "rejected")
