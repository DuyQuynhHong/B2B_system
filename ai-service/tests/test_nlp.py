import unittest
from datetime import date
from decimal import Decimal
from types import SimpleNamespace
from unittest.mock import AsyncMock
from uuid import uuid4

from agent import corpus, llm, trace
from agent.contracts import Question
from agent.ikiot import Actor
from agent.intent import Router, SoftmaxModel, load_router, product_span, read_period
from agent.main import route_question
from agent.textnorm import read_amounts
from agent.tools import Planner

today = date(2026, 12, 13)        # a Sunday
documents = corpus.load(include_drafts=True)
router = load_router(documents)


class NormalizationTests(unittest.TestCase):
    def test_chat_shorthand_becomes_the_canonical_question(self):
        result = router.normalizer("dt hqua cn q1 bn")
        self.assertEqual(result.text, "doanh thu hôm qua chi nhánh quận 1 bao nhiêu")
        self.assertEqual(result.phrase, "doanh thu hom qua chi nhanh quan 1 bao nhieu")
        self.assertIn("viết tắt", result.describe())

    def test_context_decides_ambiguous_shorthand(self):
        self.assertEqual(router.normalizer("kh nao mua nhieu nhat").phrase.split()[:2], ["khach", "hang"])
        self.assertEqual(router.normalizer("tra hang duoc kh").phrase, "tra hang duoc khong")
        self.assertIn("chu nhat", router.normalizer("ca t7 cn ai lam").phrase)
        self.assertIn("chi nhanh thu duc", router.normalizer("cn thu duc").phrase)
        self.assertIn("ton kho", router.normalizer("ton ko kho tong").phrase)

    def test_spelling_fixes_only_inside_known_word_pairs(self):
        self.assertEqual(router.normalizer("doan thu thang rui").phrase, "doanh thu thang truoc")
        self.assertEqual(router.normalizer("lam sao chuyen khoo").phrase, "lam sao chuyen kho")
        self.assertEqual(router.normalizer("tonkho kho tong").phrase, "ton kho kho tong")
        # names typed with capitals, and names of the business, are never "corrected"
        self.assertIn("long bien", router.normalizer("Kho Long Biên còn gì").phrase)
        self.assertIn("long bien", router.normalizer("kho long bien con gi", ["Kho Long Biên"]).phrase)

    def test_money_amounts_and_bounds(self):
        amounts = read_amounts("don tren 2tr va duoi 500k hoac 1tr5")
        self.assertEqual([(a["value"], a["bound"]) for a in amounts],
                         [(Decimal(2_000_000), "min"), (Decimal(500_000), "max"), (Decimal(1_500_000), None)])

    def test_accented_text_is_left_alone(self):
        result = router.normalizer("Doanh thu hôm qua của chi nhánh Quận 1")
        self.assertEqual(result.phrase, "doanh thu hom qua cua chi nhanh quan 1")
        self.assertFalse([c for c in result.changes if c[2] != "accents"])


class EntityTests(unittest.TestCase):
    def test_periods_beyond_the_rule_router(self):
        self.assertEqual(read_period("", "hom kia", today), (date(2026, 12, 11), date(2026, 12, 11)))
        self.assertEqual(read_period("", "nam ngoai", today), (date(2025, 1, 1), date(2025, 12, 31)))
        self.assertEqual(read_period("", "2 tuan qua", today), (date(2026, 11, 30), today))
        self.assertEqual(read_period("", "quy 3", today), (date(2026, 7, 1), date(2026, 9, 30)))

    def test_product_names_keep_the_users_spelling(self):
        self.assertEqual(product_span("Tồn của sữa chua TH là bao nhiêu"), "sữa chua TH")
        self.assertEqual(product_span("Kho Long Biên còn mấy thùng mì Omachi", ["Kho Long Biên"]), "mì Omachi")
        self.assertEqual(product_span("Kem đánh răng P/S ở Tân Bình còn không", ["Tân Bình"]), "Kem đánh răng P/S")

    def test_places_codes_and_counts(self):
        a = router.analyze("So sánh lãi gộp giữa Cầu Giấy và Hà Đông quý này", ["Cầu Giấy", "Hà Đông"], today)
        self.assertEqual(a.entities.locations, ["Cầu Giấy", "Hà Đông"])
        self.assertEqual(a.entities.metric, "gross_profit")
        self.assertEqual(router.analyze("Đơn ORD-2026-0991 đang ở đâu", [], today).entities.code, "ORD-2026-0991")
        self.assertEqual(router.analyze("top 3 sp ban chay thang truoc", [], today).entities.limit, 3)


class ClassifierTests(unittest.TestCase):
    def test_model_recognises_each_kind_of_question(self):
        cases = {
            "dt hqua cn q1 bn": "business_metric",
            "Quận 1 hay Thủ Đức tháng trước bán khá hơn": "compare_branches",
            "top 5 sp ban chay thang truoc": "top_products",
            "hang nao sap het o thu duc": "stock_alerts",
            "10 ngày nữa món nào sẽ hết": "stock_forecast",
            "sua vinamilk con bn": "product_stock",
            "tien vao tien ra tuan nay": "cash_summary",
            "lam sao tao phieu chuyen kho": "how_to",
            "thoi tiet hom nay the nao": "out_of_scope",
        }
        for question, expected in cases.items():
            with self.subTest(question=question):
                self.assertEqual(router.analyze(question, [], today).intent, expected)

    def test_model_round_trips_through_the_file(self):
        model = SoftmaxModel.load()
        self.assertEqual(len(model.classes), 18)
        probs = model.proba("doanh thu hom qua")
        self.assertAlmostEqual(sum(probs), 1.0, places=6)


class RouterTests(unittest.TestCase):
    def plan(self, question, places=()):
        return router.plan(router.analyze(question, list(places), today))

    def test_confident_question_becomes_a_tool_call(self):
        self.assertEqual(self.plan("dt hqua cn q1 bn", ["Quận 1"]), ("business_metric", {
            "metric": "revenue", "location": "Quận 1", "same_location_as_before": False,
            "from_date": "2026-12-12", "to_date": "2026-12-12"}))
        name, args = self.plan("Quận 1 hay Thủ Đức tháng trước bán khá hơn", ["Quận 1", "Thủ Đức"])
        self.assertEqual((name, args["branches"], args["from_date"]), ("compare_branches", ["Quận 1", "Thủ Đức"],
                                                                        "2026-11-01"))

    def test_uncertain_or_incomplete_questions_go_to_the_planner(self):
        self.assertIsNone(self.plan("doanh thu bao nhiêu"))                 # revenue without a period
        self.assertIsNone(self.plan("tiền vào tiền ra thế nào"))           # no period: the planner asks
        self.assertIsNone(self.plan("có bao nhiêu đơn bị hủy tháng này"))   # status filter: the planner maps it

    def test_off_topic_answer_needs_high_confidence(self):
        strict = Router(router.normalizer, router.model, threshold=0.8)
        analysis = strict.analyze("thời tiết hôm nay thế nào", [], today)
        expected = ("clarify", {"missing": "out_of_scope"}) if analysis.confidence >= 0.95 else None
        self.assertEqual(strict.plan(analysis), expected)


class RoutingTests(unittest.IsolatedAsyncioTestCase):
    async def test_classifier_answers_without_the_llm(self):
        trace.start()
        branch_a, branch_b = str(uuid4()), str(uuid4())
        branches = {"data": [{"id": branch_a, "name": "Quận 1", "code": "CN01", "status": "ACTIVE"},
                             {"id": branch_b, "name": "Thủ Đức", "code": "CN02", "status": "ACTIVE"}],
                    "meta": {"totalPages": 1}}

        async def request(method, path, params=None, **_):
            if path == "branches":
                return branches
            if path == "warehouses":
                return {"data": [], "meta": {"totalPages": 1}}
            if path == "inventory":
                return {"data": [], "meta": {"total": 12 if params.get("branchId") == branch_a else 30}}
            raise AssertionError(path)

        api = SimpleNamespace(request=AsyncMock(side_effect=request))
        actor = Actor("u", "b", frozenset({"inventory.read", "branches.read", "warehouses.read"}))
        state = SimpleNamespace(
            knowledge=SimpleNamespace(search=AsyncMock()), legacy=False, actions=SimpleNamespace(enabled=False),
            planner=Planner(None, None, llm.RateLimiter(0)), nlp=router,
            settings=SimpleNamespace(nlp_router="first"),
        )
        data, route, tool = await route_question(state, api, actor, Question(question="so ton kho q1 vs thu duc"))
        self.assertEqual((route, tool), ("nlp", "compare_branches"))
        self.assertIn("Thủ Đức cao hơn 18 dòng.", data["text"])
        labels = [a["label"] for a in trace.active().activity]
        self.assertTrue(any(label.startswith("Chuẩn hóa câu hỏi") for label in labels))
        self.assertTrue(any(label.startswith("Mô hình NLP nhận diện ý định") for label in labels))


if __name__ == "__main__":
    unittest.main()
