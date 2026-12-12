import unittest
from types import SimpleNamespace
from unittest.mock import AsyncMock

from agent import trace
from agent.contracts import Question
from agent.ikiot import Actor
from agent.main import route_question
from tests.test_product_stock import KeywordList, products, stock as stock_rows


def state(knowledge=None):
    return SimpleNamespace(
        knowledge=knowledge or SimpleNamespace(search=AsyncMock()),
        planner=SimpleNamespace(enabled=False, mode="single"), legacy=False,
        actions=SimpleNamespace(enabled=False),
    )


class ActivityTests(unittest.IsolatedAsyncioTestCase):
    async def test_rules_answer_lists_what_was_read(self):
        trace.start()
        api = KeywordList({"inventory": stock_rows, "products": products, "branches": [], "warehouses": []})
        actor = Actor("u", "b", frozenset({"inventory.read"}))
        data, route, _tool = await route_question(state(), api, actor, Question(question="Mì gói còn bao nhiêu?"))
        self.assertEqual(route, "rules")
        labels = [a["label"] for a in trace.active().activity]
        self.assertEqual(labels[0], "Nhận diện câu hỏi số liệu, trả lời bằng quy tắc nghiệp vụ có sẵn")
        self.assertIn("Tra tồn kho theo tên sản phẩm", labels)

    async def test_guide_answer_starts_with_its_kind(self):
        trace.start()
        knowledge = SimpleNamespace(search=AsyncMock(return_value={"status": "answered", "text": "Bấm Lưu. [1]"}))
        actor = Actor("u", "b", frozenset())
        _data, route, _tool = await route_question(state(knowledge), None, actor,
                                                   Question(question="Làm sao tạo phiếu chuyển kho?"))
        self.assertEqual(route, "guide")
        self.assertEqual(trace.active().activity[0]["label"], "Nhận diện câu hỏi về cách dùng phần mềm")


if __name__ == "__main__":
    unittest.main()
