import asyncio
import hashlib
import json
import logging
import math
import re
from pathlib import Path

import httpx
import psycopg
from psycopg_pool import PoolTimeout

from .contracts import answer, insufficient, normalize
from .storage import Store

logger = logging.getLogger(__name__)
corpus_path = Path(__file__).resolve().parent.parent / "knowledge" / "guides.json"


def vector_literal(value: list[float]) -> str:
    if not isinstance(value, list) or not value or len(value) > 4096:
        raise ValueError("Invalid vector size")
    if not all(type(component) in (int, float) and math.isfinite(component) for component in value):
        raise ValueError("Invalid vector value")
    if not any(value):
        raise ValueError("Invalid zero vector")
    return json.dumps(value, separators=(",", ":"))


class Knowledge:
    def __init__(
        self, store: Store, openai: httpx.AsyncClient, enabled: bool, model: str,
        response_model: str | None = None,
    ):
        self.store = store
        self.openai = openai
        self.enabled = enabled
        self.model = model
        self.response_model = response_model
        raw = corpus_path.read_bytes()
        self.documents = json.loads(raw)
        self.revision = hashlib.sha256(model.encode() + b"\x00" + raw).hexdigest()
        self.lock = asyncio.Lock()
        self.indexed = False

    async def embed(self, texts: list[str]) -> list[str]:
        response = await self.openai.post("embeddings", json={
            "model": self.model, "input": texts, "encoding_format": "float",
        })
        response.raise_for_status()
        rows = sorted(response.json()["data"], key=lambda item: item["index"])
        if [row["index"] for row in rows] != list(range(len(texts))):
            raise ValueError("Incomplete embeddings batch")
        return [vector_literal(row["embedding"]) for row in rows]

    async def ensure_index(self) -> None:
        if self.indexed:
            return
        async with self.lock:
            if self.indexed:
                return
            existing = await self.store.indexed_ids(self.revision)
            missing = [doc for doc in self.documents if doc["id"] not in existing]
            if missing:
                embeddings = await self.embed([
                    "\n".join([doc["title"], doc["text"], ", ".join(doc["topics"])])
                    for doc in missing
                ])
                await self.store.index(self.revision, [
                    (doc["id"], vector) for doc, vector in zip(missing, embeddings, strict=True)
                ])
            self.indexed = True

    async def explanation(self, doc: dict, question: str) -> str | None:
        if not self.enabled or not self.response_model:
            return None
        facts = re.split(r"(?<=\.)\s+", doc["text"])[:6]
        try:
            response = await self.openai.post("responses", timeout=10, json={
                "model": self.response_model,
                "store": False,
                "instructions": "Choose up to two procedure sentences that directly answer the question. "
                                "Prioritize sentences that explicitly carry out each requested action. "
                                "For ‘ghi nhận hoàn tiền’, select the sentence that says to record the refund. "
                                "Skip menu navigation if it takes the place of a requested action. "
                                "Return zero-based indices, most relevant first. Omit unrelated outcomes.",
                "input": json.dumps({"question": question, "sentences": facts}, ensure_ascii=False),
                "max_output_tokens": 150,
                "text": {"format": {
                    "type": "json_schema", "name": "verified_facts", "strict": True,
                    "schema": {
                        "type": "object", "additionalProperties": False,
                        "properties": {"indices": {"type": "array", "items": {"type": "integer"}}},
                        "required": ["indices"],
                    },
                }},
            })
            response.raise_for_status()
            selection = next(
                item["text"] for entry in response.json()["output"]
                for item in entry.get("content", []) if item.get("type") == "output_text"
            )
            indices = json.loads(selection)["indices"]
            if 0 < len(indices) <= 2 and all(type(i) is int and 0 <= i < len(facts) for i in indices):
                return " ".join(facts[i] for i in dict.fromkeys(indices))
        except (httpx.HTTPError, ValueError, KeyError, TypeError, StopIteration):
            logger.debug("Guide explanation unavailable")
        return None

    async def search(self, question: str, permissions: frozenset[str]) -> dict:
        allowed = {doc["id"]: doc for doc in self.documents if doc["permission"] in permissions}
        if self.enabled and allowed:
            try:
                await self.ensure_index()
                sanitized = re.sub(r"[\w.+-]+@[\w.-]+\.[a-z]{2,}", "[email]", question, flags=re.I)
                sanitized = re.sub(r"\b\d(?:[ .-]?\d){8,}\b", "[số điện thoại]", sanitized)
                query, = await self.embed([sanitized])
                match = await self.store.nearest(self.revision, list(allowed), query)
                if match and match["similarity"] is not None and match["similarity"] >= 0.40:
                    doc = allowed[match["document_id"]]
                    result = answer(doc["text"], doc["title"], doc["href"], retrieval="vector")
                    explanation = await self.explanation(doc, sanitized)
                    if explanation:
                        result["explanation"] = explanation
                    return result
            except (httpx.HTTPError, ValueError, TypeError, KeyError, psycopg.Error, PoolTimeout):
                logger.debug("Vector retrieval unavailable")
        phrase = f" {normalize(question)} "
        matches = [
            (len(topic), doc["id"])
            for doc in allowed.values()
            for topic in doc["topics"]
            if f" {topic} " in phrase
        ]
        if matches:
            doc = allowed[max(matches)[1]]
            return answer(doc["text"], doc["title"], doc["href"], retrieval="keyword")
        return insufficient("Chưa tìm thấy hướng dẫn iKiot phù hợp mà tài khoản được phép đọc.")
