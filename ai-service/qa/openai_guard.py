"""Restrict the local trial to inspected guides and a fixed demonstration question."""

import hashlib
import json
import os
import re
from pathlib import Path
from types import SimpleNamespace

import httpx

from agent import main as application
from agent.knowledge import corpus_path


GUIDE_HASH = "901d499ef7b2b4aec5428d690c8073cd0a7364c71bfe571e3729a73039dfd998"
EMBEDDINGS_MODEL = "text-embedding-3-small"


def guide_payloads():
    raw = corpus_path.read_bytes()
    if hashlib.sha256(raw.replace(b"\r\n", b"\n")).hexdigest() != GUIDE_HASH:
        raise RuntimeError("The local guide corpus has changed and needs review")
    documents = json.loads(raw)
    texts = {
        "\n".join((doc["title"], doc["text"], ", ".join(doc["topics"])))
        for doc in documents
    }
    facts_by_id = {
        doc["id"]: re.split(r"(?<=\.)\s+", doc["text"])[:6]
        for doc in documents
    }
    samples = json.loads(Path(__file__).with_name("ikiot-openai-approved-samples.json").read_text(encoding="utf-8"))
    approved_questions = {sample["question"]: facts_by_id[sample["id"]] for sample in samples}
    return texts, approved_questions


class TrialTransport(httpx.AsyncBaseTransport):
    def __init__(self, upstream: httpx.AsyncBaseTransport):
        self.upstream = upstream
        self.guides, self.approved_questions = guide_payloads()

    async def handle_async_request(self, request: httpx.Request) -> httpx.Response:
        if request.method != "POST" or request.url.scheme != "https" or request.url.host != "api.openai.com":
            return httpx.Response(403, json={"code": "LOCAL_TRIAL_PAYLOAD_BLOCKED"})

        payload = json.loads(request.content)
        if request.url.path == "/v1/embeddings":
            inputs = payload.get("input")
            allowed_question = (
                isinstance(inputs, list) and len(inputs) == 1 and isinstance(inputs[0], str)
                and inputs[0] in self.approved_questions
            )
            allowed_inputs = allowed_question or (
                isinstance(inputs, list) and all(isinstance(text, str) and text in self.guides for text in inputs)
            )
            allowed = allowed_inputs and payload == {
                "model": EMBEDDINGS_MODEL, "input": inputs, "encoding_format": "float",
            }
        elif request.url.path == "/v1/responses":
            try:
                data = json.loads(payload.get("input", "{}"))
                question = data["question"]
                approved = data == {"question": question, "sentences": self.approved_questions[question]}
            except (KeyError, TypeError, ValueError):
                approved = False

            allowed = approved and payload == {
                "model": os.environ["OPENAI_RESPONSE_MODEL"],
                "store": False,
                "instructions": "Choose up to two procedure sentences that directly answer the question. "
                                "Prioritize sentences that explicitly carry out each requested action. "
                                "For ‘ghi nhận hoàn tiền’, select the sentence that says to record the refund. "
                                "Skip menu navigation if it takes the place of a requested action. "
                                "Return zero-based indices, most relevant first. Omit unrelated outcomes.",
                "input": payload["input"],
                "max_output_tokens": 150,
                "text": {"format": {
                    "type": "json_schema", "name": "verified_facts", "strict": True,
                    "schema": {
                        "type": "object", "additionalProperties": False,
                        "properties": {"indices": {"type": "array", "items": {"type": "integer"}}},
                        "required": ["indices"],
                    },
                }},
            }
        else:
            allowed = False

        if not allowed:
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

    application.httpx = SimpleNamespace(AsyncClient=guarded_client, HTTPError=httpx.HTTPError)
    main()
