import asyncio
import logging
import time
from contextlib import asynccontextmanager
from typing import Annotated, Literal
from uuid import UUID

import httpx
import psycopg
from fastapi import Depends, FastAPI, Header, Request
from fastapi.responses import JSONResponse
from psycopg_pool import PoolTimeout
from pydantic import BaseModel, ConfigDict, Field

from . import llm
from .contracts import AgentError, ConfirmRequest, PreviewRequest, Question, insufficient, normalize
from .ikiot import Actor, Ikiot
from .knowledge import Knowledge
from .operations import DeliveryActions, action_command, business_answer, guide_question
from .settings import Settings
from .storage import Store
from .tools import Context, Planner

logger = logging.getLogger(__name__)


async def embed_in_background(knowledge: Knowledge) -> None:
    for attempt in range(6):
        try:
            count = await knowledge.embed_missing()
            logger.info("Embedded %s knowledge sections", count)
            return
        except (httpx.HTTPError, ValueError, KeyError, TypeError, psycopg.Error, PoolTimeout):
            logger.warning("Embedding knowledge failed (attempt %s); keyword search stays available", attempt + 1)
            await asyncio.sleep(min(300, 30 * 2 ** attempt))


@asynccontextmanager
async def lifespan(app: FastAPI):
    settings = Settings.from_env()
    if settings.ikiot_api_url == "/":
        raise RuntimeError("Set IKIOT_API_URL")
    store = Store(settings.vector_backend)
    background: asyncio.Task | None = None
    try:
        await store.initialize()
        async with (
            httpx.AsyncClient(base_url=settings.ikiot_api_url, timeout=8, trust_env=False) as ikiot,
            httpx.AsyncClient(
                base_url="https://api.openai.com/v1/",
                timeout=4,
                headers={"Authorization": f"Bearer {settings.openai_key}"} if settings.openai_key else {},
            ) as openai,
        ):
            limiter = llm.RateLimiter(settings.llm_per_minute)
            knowledge = Knowledge(
                store, openai, embeddings=settings.embeddings, embedding_model=settings.embedding_model,
                answer_model=settings.answer_model, include_drafts=settings.include_drafts, limiter=limiter,
            )
            changed = await knowledge.sync()
            logger.info("Knowledge base ready: %s sections, %s changed", len(knowledge.chunks), changed)
            await store.prune_interactions(settings.retention_days)
            if settings.embeddings:
                background = asyncio.create_task(embed_in_background(knowledge))
            app.state.settings = settings
            app.state.ikiot = ikiot
            app.state.store = store
            app.state.knowledge = knowledge
            app.state.planner = Planner(openai, settings.planner_model, limiter)
            app.state.actions = DeliveryActions(store, settings.delivery_actions)
            app.state.legacy = settings.legacy_fallback
            yield
    finally:
        if background:
            background.cancel()
        await store.pool.close()


app = FastAPI(title="iKiot AI Service", lifespan=lifespan, docs_url=None, redoc_url=None)
prefix = "/api/v1/management-assistant"


@app.exception_handler(AgentError)
async def error_response(_request: Request, error: AgentError):
    return JSONResponse(
        status_code=error.status,
        content={"code": error.code, "message": str(error)},
        headers={"Cache-Control": "no-store"},
    )


async def store_unavailable(request: Request, _error: Exception):
    return await error_response(
        request, AgentError(503, "AI_STORAGE_UNAVAILABLE", "Kho dữ liệu AI chưa sẵn sàng.")
    )


app.add_exception_handler(psycopg.Error, store_unavailable)
app.add_exception_handler(PoolTimeout, store_unavailable)


async def identity(
    request: Request, authorization: Annotated[str | None, Header()] = None,
) -> tuple[Ikiot, Actor]:
    api = Ikiot(request.app.state.ikiot, authorization)
    return api, await api.actor(request.app.state.settings.roles)


Identity = Annotated[tuple[Ikiot, Actor], Depends(identity)]


@app.middleware("http")
async def no_cache(request: Request, call_next):
    response = await call_next(request)
    response.headers["Cache-Control"] = "no-store"
    return response


@app.get("/health/ready")
async def readiness(request: Request):
    await request.app.state.store.healthy()
    try:
        status = await request.app.state.ikiot.get("health/ready", timeout=3)
        status.raise_for_status()
    except httpx.HTTPError as exc:
        raise AgentError(503, "IKIOT_UNAVAILABLE", "API iKiot chưa sẵn sàng.") from exc
    return {"status": "ready", "service": "ikiot-python-agent"}


hop_header = "X-Ikiot-Assistant-Hop"


async def forward_legacy(api: Ikiot, question: Question) -> dict:
    # The hop header stops a loop if IKIOT_API_URL points at the gateway instead of NestJS.
    payload = await api.request(
        "POST", "management-assistant/questions",
        body=question.model_dump(mode="json", exclude_none=True, exclude={"businessHistory"}),
        headers={hop_header: "python"},
    )
    return payload["data"]


async def route_question(state, api: Ikiot, actor: Actor, question: Question) -> tuple[dict, str, str | None]:
    """Cheapest reliable path first: exact rules, then guides, then the model-chosen tool,
    then the NestJS assistant, then a guide lookup for anything still unanswered."""
    phrase = normalize(question.question)
    knowledge: Knowledge = state.knowledge

    def guides(text: str):
        return knowledge.search(text, actor.permissions, actor.business_id)

    if action_command(phrase):
        return await state.actions.prepare(api, actor, question), "action", "reassign_failed_delivery"
    if guide_question(phrase):
        return await guides(question.question), "guide", None
    result = await business_answer(api, actor, question, phrase)
    if result is not None:
        return result, "rules", None

    can_reassign = state.actions.enabled and {
        "orders.read", "deliveries.read", "deliveries.assign",
    } <= actor.permissions
    context = Context(
        api=api, actor=actor, request=question, search_guides=guides,
        legacy=(lambda: forward_legacy(api, question)) if state.legacy else None,
        reassign=(lambda request: state.actions.prepare(api, actor, request)) if can_reassign else None,
    )
    planned = await state.planner.run(context, actor.business_id)
    if planned is not None:
        return planned[1], "planner", planned[0]
    if state.legacy:
        legacy = await forward_legacy(api, question)
        if legacy.get("status") == "answered":
            return legacy, "legacy", None
    guide = await guides(question.question)
    if guide["status"] == "answered":
        return guide, "guide-fallback", None
    return insufficient("Chưa tìm được công cụ iKiot phù hợp cho câu hỏi này."), "none", None


async def record(state, actor: Actor, route: str, tool: str | None, status: str, started: float,
                 question: str, sources: list[str], error_code: str | None = None) -> UUID | None:
    try:
        return await state.store.record_interaction({
            "business_id": actor.business_id, "actor_id": actor.id, "route": route, "tool": tool,
            "status": status, "error_code": error_code,
            "latency_ms": round((time.perf_counter() - started) * 1000),
            "question": llm.scrub(question)[:500], "sources": sources[:5],
        })
    except (psycopg.Error, PoolTimeout):
        logger.warning("Could not record assistant interaction")
        return None


@app.post(prefix + "/questions")
async def ask(request: Request, question: Question, who: Identity):
    if request.headers.get(hop_header):
        raise AgentError(508, "ASSISTANT_LOOP", "IKIOT_API_URL phải trỏ thẳng tới NestJS.")
    api, actor = who
    state = request.app.state
    started = time.perf_counter()
    try:
        data, route, tool = await route_question(state, api, actor, question)
    except AgentError as exc:
        await record(state, actor, "error", None, "error", started, question.question, [], exc.code)
        raise
    interaction = await record(
        state, actor, route, tool, str(data.get("status", "answered")), started, question.question,
        [source.get("href", "") for source in data.get("sources") or [] if isinstance(source, dict)],
    )
    if interaction:
        data = {**data, "interactionId": str(interaction)}
    return {"data": data}


class Feedback(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    interactionId: UUID
    rating: Literal["up", "down"]
    comment: str | None = Field(default=None, max_length=500)


@app.post(prefix + "/feedback")
async def feedback(request: Request, body: Feedback, who: Identity):
    _, actor = who
    saved = await request.app.state.store.save_feedback(
        body.interactionId, actor.business_id, actor.id, 1 if body.rating == "up" else -1,
        llm.scrub(body.comment) if body.comment else None,
    )
    if not saved:
        raise AgentError(404, "INTERACTION_NOT_FOUND", "Không tìm thấy câu trả lời để đánh giá.")
    return {"data": {"saved": True}}


@app.post(prefix + "/delivery-reassignments/preview")
async def preview(request: Request, body: PreviewRequest, who: Identity):
    api, actor = who
    return {"data": await request.app.state.actions.preview(api, actor, body.orderCode, body.assignedTo)}


@app.post(prefix + "/delivery-reassignments/confirm")
async def confirm(request: Request, body: ConfirmRequest, who: Identity):
    api, actor = who
    return {"data": await request.app.state.actions.confirm(api, actor, body.id)}
