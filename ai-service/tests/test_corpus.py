import tempfile
import unittest
from pathlib import Path

from agent import corpus

repo = Path(__file__).resolve().parents[2]


class CorpusTests(unittest.TestCase):
    def test_repository_corpus_is_valid(self):
        problems = corpus.check(repo=repo if (repo / "backend").exists() else None)
        self.assertEqual(problems, [])

    def test_sections_keep_metadata_and_strip_markdown_for_embeddings(self):
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            (root / "a.md").write_text(
                "---\nid: sample\ntitle: Mẫu\nmodule: x\nhref: /x\npermissions: [b.read, a.read]\n"
                "aliases: [thử]\nstatus: draft\n---\nTóm tắt.\n\n## Các bước\n1. Bấm **Lưu**.\n",
                encoding="utf-8",
            )
            documents = corpus.load(root)
            chunks = corpus.chunks(documents)
            self.assertEqual([c.id for c in chunks], ["sample#tong-quan", "sample#cac-buoc"])
            self.assertEqual(chunks[1].permissions, ("a.read", "b.read"))
            self.assertIn("1. Bấm Lưu.", chunks[1].embedding_text)
            self.assertIn("thu", chunks[1].search.split())
            self.assertEqual(corpus.load(root, include_drafts=False), [])

    def test_duplicate_ids_are_rejected(self):
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            text = "---\nid: same\ntitle: T\nmodule: x\nhref: /x\npermissions: []\nstatus: approved\n---\nNội dung.\n"
            (root / "a.md").write_text(text, encoding="utf-8")
            (root / "b.md").write_text(text, encoding="utf-8")
            with self.assertRaises(corpus.CorpusError):
                corpus.load(root)
