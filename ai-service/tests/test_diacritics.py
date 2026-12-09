import unittest

from agent import corpus
from agent.diacritics import Restorer, has_diacritics
from agent.knowledge import RetrievalConfig


class DiacriticTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.restorer = Restorer.from_documents(corpus.load(include_drafts=True))

    def test_detects_accents(self):
        self.assertTrue(has_diacritics("Làm sao chuyển kho"))
        self.assertTrue(has_diacritics("đơn"))
        self.assertFalse(has_diacritics("lam sao chuyen kho"))

    def test_restores_domain_questions(self):
        self.assertEqual(self.restorer.restore("lam sao chuyen kho"), "làm sao chuyển kho")
        self.assertEqual(self.restorer.restore("chot ket cuoi ngay"), "chốt két cuối ngày")
        self.assertEqual(self.restorer.restore("lai gop tinh nhu the nao"), "lãi gộp tính như thế nào")

    def test_accented_text_and_unknown_words_are_kept(self):
        self.assertEqual(self.restorer.restore("Chuyển kho thế nào?"), "Chuyển kho thế nào?")
        self.assertIn("xprinter", self.restorer.restore("cai may in xprinter"))

    def test_vector_query_expands_abbreviations_before_restoring(self):
        from types import SimpleNamespace

        from agent.knowledge import Knowledge
        fake = SimpleNamespace(restorer=self.restorer)
        text = Knowledge.vector_text(fake, "tao dh moi", RetrievalConfig(diacritics=True))
        self.assertEqual(text, "tạo đơn hàng mới")
        self.assertEqual(Knowledge.vector_text(fake, "tao dh moi", RetrievalConfig()), "tao dh moi")


if __name__ == "__main__":
    unittest.main()
