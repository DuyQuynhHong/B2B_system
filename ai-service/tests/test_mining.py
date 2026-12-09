import unittest

from agent import corpus, mining


class MiningTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.documents = corpus.load(include_drafts=True)
        cls.transfer = next(d for d in cls.documents if d.href == "/exchange/exports")

    def test_candidates_merge_mask_skip_and_suggest(self):
        rows = [
            {"question": "Chuyen kho  sao?", "asked": 2, "up": 1, "down": 0, "unanswered": 0,
             "routes": ["guide"], "comments": [], "sources": ["/exchange/exports"]},
            {"question": "chuyển kho sao?", "asked": 1, "up": 0, "down": 1, "unanswered": 0,
             "routes": ["guide"], "comments": ["sai, gọi 0901234567"], "sources": []},
            {"question": "Làm sao chuyển kho?", "asked": 5, "up": 0, "down": 0, "unanswered": 1,
             "routes": ["guide"], "comments": [], "sources": []},
        ]
        found = mining.candidates(rows, self.documents, {mining.normalize("Làm sao chuyển kho?")})
        self.assertEqual(len(found), 1)
        item = found[0]
        self.assertEqual((item["asked"], item["reason"], item["gold"]), (3, "down", []))
        self.assertIn(self.transfer.id, item["suggested"])
        self.assertNotIn("0901234567", " ".join(item["comments"]))
        self.assertFalse(item["reviewed"])

    def test_promote_checks_ids_and_skips_unreviewed(self):
        rows = [
            {"id": "cand-0001", "question": "A?", "gold": [self.transfer.id], "reviewed": True},
            {"id": "cand-0002", "question": "B?", "gold": ["khong-ton-tai"], "reviewed": True},
            {"id": "cand-0003", "question": "C?", "gold": [], "reviewed": False},
            {"id": "cand-0004", "question": "Ngoài phạm vi?", "gold": [], "reviewed": True},
        ]
        existing = [{"id": "real-0001", "question": "Cũ?", "style": "real", "gold": []}]
        real, remaining, errors = mining.promote(rows, existing, self.documents)
        self.assertEqual([r["id"] for r in real], ["real-0001", "real-0002", "real-0003"])
        self.assertEqual(real[1]["gold"], [self.transfer.id])
        self.assertEqual([r["id"] for r in remaining], ["cand-0002", "cand-0003"])
        self.assertEqual(len(errors), 1)


if __name__ == "__main__":
    unittest.main()
