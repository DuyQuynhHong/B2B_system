"""Small, defensive wrappers around the OpenAI HTTP API.

Every call sends only what the caller passes in, never stores the request at OpenAI, has a short
timeout, records its latency and token usage in the request trace, and returns ``None`` on any
failure so the deterministic path can take over.
"""

import json
import logging
import re
import time
from collections import defaultdict, deque

import httpx

from . import trace

logger = logging.getLogger(__name__)
email = re.compile(r"[\w.+-]+@[\w.-]+\.[a-z]{2,}", re.I)
phone = re.compile(r"\b\d(?:[ .-]?\d){8,}\b")


def scrub(text: str) -> str:
    """Mask contact details before text leaves the service or is logged."""
    return phone.sub("[số điện thoại]", email.sub("[email]", text))


class RateLimiter:
    """Per-business sliding window so one tenant cannot exhaust the shared OpenAI budget."""

    def __init__(self, per_minute: int):
        self.per_minute = per_minute
        self.calls: dict[str, deque[float]] = defaultdict(deque)

    def allow(self, key: str) -> bool:
        if self.per_minute <= 0:
            return True
        now = time.monotonic()
        window = self.calls[key]
        while window and now - window[0] > 60:
            window.popleft()
        if len(window) >= self.per_minute:
            logger.warning("LLM rate limit reached for business %s (%s calls/min); falling back", key, self.per_minute)
            return False
        window.append(now)
        return True


def output_items(payload: dict) -> list[dict]:
    items = payload.get("output")
    return items if isinstance(items, list) else []


def output_text(payload: dict) -> str | None:
    for entry in output_items(payload):
        for item in entry.get("content") or []:
            if item.get("type") == "output_text" and isinstance(item.get("text"), str):
                return item["text"]
    return None


def record(name: str, model: str, began: float, payload: dict) -> None:
    usage = payload.get("usage") or {}
    trace.active().usage(
        name, model, (time.perf_counter() - began) * 1000,
        int(usage.get("input_tokens") or usage.get("prompt_tokens") or 0),
        int(usage.get("output_tokens") or 0),
    )


async def respond(client: httpx.AsyncClient, name: str, body: dict, timeout: float) -> dict | None:
    """POST /responses with store disabled. Returns the payload or None."""
    began = time.perf_counter()
    try:
        response = await client.post("responses", timeout=timeout, json={**body, "store": False})
        response.raise_for_status()
        payload = response.json()
    except (httpx.HTTPError, ValueError) as exc:
        trace.active().add(name, (time.perf_counter() - began) * 1000, model=body.get("model"), error=type(exc).__name__)
        logger.info("OpenAI call %s unavailable: %s", name, type(exc).__name__)
        return None
    record(name, body.get("model", ""), began, payload)
    return payload


async def structured(
    client: httpx.AsyncClient, model: str, instructions: str, data: dict, name: str, schema: dict,
    max_output_tokens: int = 300, timeout: float = 10,
) -> dict | None:
    payload = await respond(client, name, {
        "model": model,
        "instructions": instructions,
        "input": json.dumps(data, ensure_ascii=False),
        "max_output_tokens": max_output_tokens,
        "text": {"format": {"type": "json_schema", "name": name, "strict": True, "schema": schema}},
    }, timeout)
    if payload is None:
        return None
    try:
        text = output_text(payload)
        value = json.loads(text) if text else None
    except (ValueError, TypeError):
        return None
    return value if isinstance(value, dict) else None


def function_calls(payload: dict) -> list[dict]:
    return [item for item in output_items(payload) if item.get("type") == "function_call"]


async def function_call(
    client: httpx.AsyncClient, model: str, instructions: str, data: dict, tools: list[dict],
    max_output_tokens: int = 400, timeout: float = 12,
) -> tuple[str, dict] | None:
    payload = await respond(client, "plan", {
        "model": model,
        "instructions": instructions,
        "input": json.dumps(data, ensure_ascii=False),
        "tools": tools,
        "tool_choice": "required",
        "parallel_tool_calls": False,
        "max_output_tokens": max_output_tokens,
    }, timeout)
    for item in function_calls(payload or {}):
        try:
            arguments = json.loads(item.get("arguments") or "{}")
        except ValueError:
            continue
        if isinstance(arguments, dict) and isinstance(item.get("name"), str):
            return item["name"], arguments
    return None
