"""Answer cache for repeated how-to questions.

Managers ask the same help questions again and again ("Làm sao tạo phiếu chuyển kho?"). A guide
answer depends only on the question, the documents and what the account may read, so a verified
answer is kept for ``ANSWER_CACHE_DAYS`` days and served again without retrieval or model calls.

The key covers the business, the caller's permissions, the corpus revision and the answer mode, so
an edited guide, a different role or another answer mode never sees an old answer. Figures are never
cached: business data changes all the time. Follow-ups are not cached either, because they depend on
the conversation. A thumbs-down on a cached answer removes it (see ``Store.forget_cached``).
"""

import hashlib
import re
import unicodedata
from zoneinfo import ZoneInfo

import psycopg
from psycopg_pool import PoolTimeout

from . import trace
from .ikiot import Actor

cached_routes = {"guide", "guide-fallback"}
cached_tools = {"how_to", "search_knowledge"}


def question_text(question: str) -> str:
    """Same question typed twice: case, spacing and trailing punctuation do not matter, accents do
    ("bán" and "bạn" are different words)."""
    text = unicodedata.normalize("NFC", question).lower()
    return re.sub(r"\s+", " ", re.sub(r"[?!.…\s]+$", "", text)).strip()


def key(question: str, actor: Actor, revision: str, mode: str) -> str:
    parts = [actor.business_id, ",".join(sorted(actor.permissions)), revision, mode, question_text(question)]
    return hashlib.sha256("\x1f".join(parts).encode()).hexdigest()


def storable(route: str, tool: str | None, data: dict) -> bool:
    """Only answers built from the documents alone, and only when they answered the question."""
    if data.get("status") != "answered" or data.get("businessContext") or data.get("action"):
        return False
    if route in cached_routes:
        return True
    return route in {"planner", "nlp"} and bool(tool) and set(tool.split("+")) <= cached_tools


async def lookup(store, cache_key: str, business_id: str, days: int) -> dict | None:
    try:
        hit = await store.cached_answer(cache_key, business_id, days)
    except (psycopg.Error, PoolTimeout):
        return None
    if hit is None:
        return None
    answer, created = hit
    if created is not None and created.tzinfo is not None:
        created = created.astimezone(ZoneInfo("Asia/Ho_Chi_Minh"))
    when = created.strftime("%d/%m/%Y %H:%M") if created else None
    trace.note("Dùng lại câu trả lời đã kiểm chứng cho cùng câu hỏi",
               f"tra tài liệu lúc {when}, tài liệu chưa thay đổi từ đó" if when else "tài liệu chưa thay đổi")
    return {key: value for key, value in answer.items() if key not in {"activity", "interactionId"}}


async def save(store, cache_key: str, business_id: str, data: dict) -> None:
    answer = {key: value for key, value in data.items() if key not in {"activity", "interactionId", "_calls"}}
    try:
        await store.cache_answer(cache_key, business_id, answer)
    except (psycopg.Error, PoolTimeout):
        return
