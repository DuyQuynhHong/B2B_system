"""Embedding providers behind one interface, so the evaluation can compare models.

``openai:<model>`` calls the OpenAI embeddings API. ``local:<model>`` runs a sentence-transformers
model inside the service (for example ``local:BAAI/bge-m3`` or
``local:intfloat/multilingual-e5-base``); install ``requirements-local.txt`` to enable it. Local
models keep help-center text and questions on your own server.
"""

import asyncio
import json
import math
import time

import httpx

from . import trace


def vector_literal(value: list[float]) -> str:
    if not isinstance(value, list) or not value or len(value) > 4096:
        raise ValueError("Invalid vector size")
    if not all(type(component) in (int, float) and math.isfinite(component) for component in value):
        raise ValueError("Invalid vector value")
    if not any(value):
        raise ValueError("Invalid zero vector")
    return json.dumps(value, separators=(",", ":"))


class OpenAIEmbedder:
    def __init__(self, client: httpx.AsyncClient, model: str):
        self.client = client
        self.model = model
        self.key = model

    async def embed(self, texts: list[str], query: bool = False) -> list[str]:
        began = time.perf_counter()
        response = await self.client.post("embeddings", timeout=15, json={
            "model": self.model, "input": texts, "encoding_format": "float",
        })
        response.raise_for_status()
        payload = response.json()
        usage = payload.get("usage") or {}
        trace.active().usage(
            "embed", self.model, (time.perf_counter() - began) * 1000, int(usage.get("prompt_tokens") or 0),
        )
        rows = sorted(payload["data"], key=lambda item: item["index"])
        if [row["index"] for row in rows] != list(range(len(texts))):
            raise ValueError("Incomplete embeddings batch")
        return [vector_literal(row["embedding"]) for row in rows]


class LocalEmbedder:
    """sentence-transformers model loaded on first use and run in a worker thread."""

    def __init__(self, model: str):
        self.model = model
        self.key = f"local:{model}"
        self._model = None
        self.e5 = "e5" in model.lower()

    def load(self):
        if self._model is None:
            from sentence_transformers import SentenceTransformer  # optional dependency

            self._model = SentenceTransformer(self.model)
        return self._model

    async def embed(self, texts: list[str], query: bool = False) -> list[str]:
        began = time.perf_counter()
        if self.e5:
            texts = [("query: " if query else "passage: ") + text for text in texts]
        vectors = await asyncio.to_thread(
            lambda: self.load().encode(texts, normalize_embeddings=True).tolist()
        )
        trace.active().add("embed", (time.perf_counter() - began) * 1000, model=self.key)
        return [vector_literal([float(x) for x in vector]) for vector in vectors]


def build(spec: str, client: httpx.AsyncClient):
    provider, _, model = spec.partition(":")
    if provider == "local" and model:
        return LocalEmbedder(model)
    return OpenAIEmbedder(client, model if provider == "openai" and model else spec)
