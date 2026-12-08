"""Small, defensive wrappers around the OpenAI HTTP API.

Every call sends only what the caller passes in, never stores the request at OpenAI, has a short
timeout and returns ``None`` on any failure so the deterministic path can take over.
"""

import json
import logging
import re
import time
from collections import defaultdict, deque

import httpx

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


async def structured(
    client: httpx.AsyncClient, model: str, instructions: str, data: dict, name: str, schema: dict,
    max_output_tokens: int = 300, timeout: float = 10,
) -> dict | None:
    try:
        response = await client.post("responses", timeout=timeout, json={
            "model": model,
            "store": False,
            "instructions": instructions,
            "input": json.dumps(data, ensure_ascii=False),
            "max_output_tokens": max_output_tokens,
            "text": {"format": {"type": "json_schema", "name": name, "strict": True, "schema": schema}},
        })
        response.raise_for_status()
        text = output_text(response.json())
        value = json.loads(text) if text else None
        return value if isinstance(value, dict) else None
    except (httpx.HTTPError, ValueError, TypeError, KeyError):
        logger.info("OpenAI structured call %s unavailable", name)
        return None


async def function_call(
    client: httpx.AsyncClient, model: str, instructions: str, data: dict, tools: list[dict],
    max_output_tokens: int = 400, timeout: float = 12,
) -> tuple[str, dict] | None:
    try:
        response = await client.post("responses", timeout=timeout, json={
            "model": model,
            "store": False,
            "instructions": instructions,
            "input": json.dumps(data, ensure_ascii=False),
            "tools": tools,
            "tool_choice": "required",
            "parallel_tool_calls": False,
            "max_output_tokens": max_output_tokens,
        })
        response.raise_for_status()
        for item in output_items(response.json()):
            if item.get("type") == "function_call":
                arguments = json.loads(item.get("arguments") or "{}")
                if isinstance(arguments, dict) and isinstance(item.get("name"), str):
                    return item["name"], arguments
    except (httpx.HTTPError, ValueError, TypeError, KeyError):
        logger.info("OpenAI planner call unavailable")
    return None
