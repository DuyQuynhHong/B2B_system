"""Restrict the local OpenAI trial to the reviewed knowledge base and fixed demonstration questions.

Embeddings may contain only knowledge-base sections or an approved question. Responses may only
be the help-center sentence selection for an approved question, built from knowledge-base
sentences. The planner and every other endpoint are blocked. Update ``approved-corpus.sha256``
(``python -m agent.corpus hash``) after reviewing any change to ``knowledge/docs``.
"""

import json
import os
from pathlib import Path
from types import SimpleNamespace

import httpx

from agent import corpus, llm
from agent import main as application
from agent.knowledge import sentences

EMBEDDINGS_MODEL = "text-embedding-3-small"
here = Path(__file__).resolve().parent


def guide_payloads():
    expected = (here / "approved-corpus.sha256").read_text(encoding="utf-8").strip()
    if corpus.corpus_hash() != expected:
        raise RuntimeError("The knowledge base has changed and needs review before the OpenAI trial")
    chunks = corpus.chunks(corpus.load(include_drafts=False))
    texts = {chunk.embedding_text for chunk in chunks}
    known_sentences = {text for chunk in chunks for text in sentences(chunk.body)}
    samples = json.loads((here / "ikiot-openai-approved-samples.json").read_text(encoding="utf-8"))
    questions = {llm.scrub(sample["question"]) for sample in samples}
    return texts, known_sentences, questions


class TrialTransport(httpx.AsyncBaseTransport):
    def __init__(self, upstream: httpx.AsyncBaseTransport):
        self.upstream = upstream
        self.guides, self.sentences, self.approved_questions = guide_payloads()

    def allowed(self, request: httpx.Request) -> bool:
        if request.method != "POST" or request.url.scheme != "https" or request.url.host != "api.openai.com":
            return False
        try:
            payload = json.loads(request.content)
        except ValueError:
            return False
        if request.url.path == "/v1/embeddings":
            inputs = payload.get("input")
            if not isinstance(inputs, list) or not inputs or not all(isinstance(t, str) for t in inputs):
                return False
            ok = (len(inputs) == 1 and inputs[0] in self.approved_questions) or all(
                text in self.guides for text in inputs
            )
            return ok and payload == {"model": EMBEDDINGS_MODEL, "input": inputs, "encoding_format": "float"}
        if request.url.path == "/v1/responses":
            if "tools" in payload or payload.get("store") is not False:
                return False
            if payload.get("model") != os.environ.get("OPENAI_RESPONSE_MODEL"):
                return False
            if payload.get("text", {}).get("format", {}).get("name") != "help_center_selection":
                return False
            try:
                data = json.loads(payload["input"])
                offered = [s["text"] for section in data["sections"] for s in section["sentences"]]
            except (KeyError, TypeError, ValueError):
                return False
            return data.get("question") in self.approved_questions and all(
                text in self.sentences for text in offered
            )
        return False

    async def handle_async_request(self, request: httpx.Request) -> httpx.Response:
        if not self.allowed(request):
            return httpx.Response(403, json={"code": "LOCAL_TRIAL_PAYLOAD_BLOCKED"})
        response = await self.upstream.handle_async_request(request)
        print(f"OpenAI trial {request.url.path} HTTP {response.status_code}", flush=True)
        return response

    async def aclose(self):
        await self.upstream.aclose()


def guarded_client(**kwargs) -> httpx.AsyncClient:
    if httpx.URL(kwargs["base_url"]).host == "api.openai.com":
        return httpx.AsyncClient(
            **kwargs, transport=TrialTransport(httpx.AsyncHTTPTransport(trust_env=False)), trust_env=False,
        )
    return httpx.AsyncClient(**kwargs)


if __name__ == "__main__":
    from agent.__main__ import main

    os.environ["ENABLE_LLM_PLANNER"] = "false"
    os.environ["KNOWLEDGE_INCLUDE_DRAFTS"] = "false"
    application.httpx = SimpleNamespace(AsyncClient=guarded_client, HTTPError=httpx.HTTPError)
    main()
