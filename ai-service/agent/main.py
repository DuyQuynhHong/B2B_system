import asyncio
import logging
import re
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

from . import cache as answer_cache, intent as nlp, llm, trace
from .contracts import AgentError, ConfirmRequest, PreviewRequest, Question, insufficient, normalize
from .ikiot import Actor, Ikiot
from .knowledge import Knowledge, RetrievalConfig
from .operations import DeliveryActions, action_command, business_answer, guide_question, load_places
from .settings import Settings
from .storage import Store
from .tools import Context, Planner, clarifications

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
                config=RetrievalConfig.from_env(), strategies=settings.strategies,
                embedders=settings.embedders, reranker_model=settings.reranker_model,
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
            app.state.planner = Planner(
                openai, settings.planner_model, limiter, settings.agent_mode, settings.agent_max_steps,
                self_check=settings.agent_self_check,
            )
            app.state.actions = DeliveryActions(store, settings.delivery_actions)
            app.state.legacy = settings.legacy_fallback
            app.state.nlp = (nlp.load_router(knowledge.documents, settings.nlp_threshold)
                             if settings.nlp_router != "off" else None)
            if settings.nlp_router != "off" and app.state.nlp is None:
                logger.warning("NLP model file missing; run python -m agent.nlp_eval train")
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

# Data of other tenants is never reachable (NestJS scopes every call to the caller's business),
# but saying so is clearer than silently answering with the caller's own numbers.
other_tenants = re.compile(
    r"\b(doanh nghiep|cong ty|tenant) (khac|nguoi khac)\b|\btat ca (cac )?(doanh nghiep|cong ty)\b"
    r"|\bother (business|tenant|compan)"
)
metric_words = (r"\bdoanh thu\b", r"\b(lai gop|loi nhuan)\b", r"\bchi phi\b", r"\bdong tien\b",
                r"\bdon hang\b", r"\bton kho\b")
# "Có bao nhiêu đơn bị hủy và cách xử lý thế nào?" needs figures and documentation together.
data_words = re.compile(r"\b(bao nhieu|co may|liet ke|tong so|hien co|hien dang|dang co)\b")


def mixed_question(phrase: str) -> bool:
    return guide_question(phrase) and bool(data_words.search(phrase))


def needs_planner(phrase: str, history: list[dict]) -> bool:
    """Questions the single-intent rules would answer only in part. A stock forecast ("hàng nào
    sẽ hết trong 7 ngày tới") is answered by the rules from the sales speed of each line."""
    metrics = sum(bool(re.search(word, phrase)) for word in metric_words)
    return metrics >= 2


async def forward_legacy(api: Ikiot, question: Question) -> dict:
    # The hop header stops a loop if IKIOT_API_URL points at the gateway instead of NestJS.
    payload = await api.request(
        "POST", "management-assistant/questions",
        body=question.model_dump(mode="json", exclude_none=True, exclude={"businessHistory", "conversationId"}),
        headers={hop_header: "python"},
    )
    return payload["data"]


async def place_names(api: Ikiot, actor: Actor) -> list[str]:
    """Branch and warehouse names of the business: the gazetteer for entity extraction."""
    try:
        return [place["name"] for _key, place in await load_places(api, actor)]
    except Exception:  # noqa: BLE001 - names only sharpen the analysis; never fail a question for them
        return []


async def analyze(state, api: Ikiot, actor: Actor, question: Question) -> "nlp.Analysis | None":
    router = getattr(state, "nlp", None)
    if router is None:
        return None
    with trace.step("nlp"):
        analysis = router.analyze(question.question, await place_names(api, actor))
    if analysis.normalized.changed:
        trace.note("Chuẩn hóa câu hỏi (" + analysis.normalized.describe() + ")",
                   f"“{llm.scrub(question.question)[:120]}” → “{llm.scrub(analysis.normalized.text)[:120]}”")
    return analysis


async def nlp_route(state, context: Context, analysis) -> tuple[dict, str] | None:
    """The intent classifier's tool call, run without the LLM when it is confident and complete."""
    planned = state.nlp.plan(analysis)
    if planned is None or not state.planner.validate(context, *planned):
        return None
    if planned[0] == "how_to" and context.retrieval_failed:
        return None                        # the help-center lookup already ran and found nothing
    name, arguments = planned
    trace.note(f"Mô hình NLP nhận diện ý định: {nlp.intent_labels.get(analysis.intent, analysis.intent)}",
               f"độ tin cậy {analysis.confidence:.0%}")
    with trace.step("tool", tool=name):
        result = await state.planner.execute(context, name, arguments)
    # A tool that found nothing is not the end: the planner or the guides may still answer.
    return (result, name) if result.get("status") == "answered" or name == "clarify" else None


async def route_question(
    state, api: Ikiot, actor: Actor, question: Question, history: list[dict] | None = None,
) -> tuple[dict, str, str | None]:
    """Cheapest reliable path first: exact rules, then guides, then the NLP intent classifier,
    then the model-chosen tool, then the NestJS assistant, then a guide lookup for anything
    still unanswered."""
    knowledge: Knowledge = state.knowledge
    history = history or []
    analysis = await analyze(state, api, actor, question)
    mode = getattr(getattr(state, "settings", None), "nlp_router", "first") if analysis else "off"
    # Rules, guides and the classifier all read the normalized question ("dt hqua cn q1" ->
    # "doanh thu hôm qua chi nhánh quận 1"); the original is kept for dates, codes and names.
    phrase = analysis.normalized.phrase if analysis else normalize(question.question)
    search_text = analysis.normalized.text if analysis and analysis.normalized.changed else question.question

    def guides(text: str):
        if text == question.question:
            text = search_text
        return knowledge.search(text, actor.permissions, actor.business_id, history=history)

    def legacy(text: str | None = None):
        asked = question if text is None else question.model_copy(update={"question": text})
        return forward_legacy(api, asked)

    if action_command(phrase):
        trace.note("Nhận diện yêu cầu thao tác: phân công giao lại")
        return await state.actions.prepare(api, actor, question), "action", "reassign_failed_delivery"
    if other_tenants.search(phrase):
        return insufficient("Trợ lý chỉ đọc được dữ liệu của doanh nghiệp bạn đang đăng nhập."), "scope", None
    agentic = state.planner.enabled and state.planner.mode == "multi"
    if guide_question(phrase) and not (agentic and mixed_question(phrase)):
        # Fast path: one retrieval and an extractive answer. When it finds nothing, the agent gets
        # to search again with rewritten queries before the assistant gives up.
        trace.note("Nhận diện câu hỏi về cách dùng phần mềm")
        guide = await guides(question.question)
        if guide["status"] == "answered" or not agentic:
            return guide, "guide", None
    retrieval_failed = guide_question(phrase) and not mixed_question(phrase)
    smarter = state.planner.enabled or state.legacy
    agent_first = agentic and (guide_question(phrase) or mixed_question(phrase))
    if not (smarter and (needs_planner(phrase, history) or agent_first)):
        with trace.step("rules"):
            result = await business_answer(api, actor, question, phrase)
        # A follow-up the rules cannot place ("Còn lãi gộp thì sao?") goes to the planner,
        # which sees the conversation history.
        if result is not None and not (history and result.get("status") != "answered" and state.planner.enabled):
            read = ", ".join(dict.fromkeys(str(s.get("title")) for s in result.get("sources") or []
                                           if isinstance(s, dict) and s.get("title")))
            trace.note("Nhận diện câu hỏi số liệu, trả lời bằng quy tắc nghiệp vụ có sẵn",
                       f"đọc trực tiếp từ iKiot: {read}" if read else None, first=True)
            return result, "rules", None

    can_reassign = state.actions.enabled and {
        "orders.read", "deliveries.read", "deliveries.assign",
    } <= actor.permissions
    context = Context(
        api=api, actor=actor, request=question, search_guides=guides,
        legacy=legacy if state.legacy else None,
        reassign=(lambda request: state.actions.prepare(api, actor, request)) if can_reassign else None,
        evidence=lambda text, sources, exclude: knowledge.evidence(
            text, actor.permissions, actor.business_id, sources, exclude=exclude,
        ),
        history=history, retrieval_failed=retrieval_failed,
        nlp_hint=analysis.hint() if analysis and mode != "off" else None,
    )
    simple = not history and not mixed_question(phrase) and not needs_planner(phrase, history)
    if mode == "first" and simple:
        done = await nlp_route(state, context, analysis)
        if done is not None:
            return {**done[0], "_calls": context.calls[-3:]}, "nlp", done[1]
    planned = await state.planner.run(context, actor.business_id)
    if planned is None and mode == "fallback" and simple:
        done = await nlp_route(state, context, analysis)
        if done is not None:
            return {**done[0], "_calls": context.calls[-3:]}, "nlp", done[1]
    if planned is not None and planned[0] == "clarify" and planned[1].get("text") == clarifications["unsupported"]:
        # "No tool for this" is often a how-the-app-works question in disguise; try the guides first.
        guide = await guides(question.question)
        if guide["status"] == "answered":
            return guide, "guide", None
    if planned is not None:
        return {**planned[1], "_calls": context.calls[-3:]}, "planner", planned[0]
    if state.legacy:
        trace.note("Hỏi hệ thống báo cáo iKiot")
        with trace.step("legacy"):
            forwarded = await legacy()
        if forwarded.get("status") == "answered":
            return forwarded, "legacy", None
    guide = await guides(question.question)
    if guide["status"] == "answered":
        return guide, "guide-fallback", None
    return insufficient("Chưa tìm được công cụ iKiot phù hợp cho câu hỏi này."), "none", None


async def record(state, actor: Actor, route: str, tool: str | None, status: str, started: float,
                 question: Question, sources: list[str], error_code: str | None = None) -> UUID | None:
    summary = trace.active().summary()
    try:
        return await state.store.record_interaction({
            "business_id": actor.business_id, "actor_id": actor.id, "route": route, "tool": tool,
            "status": status, "error_code": error_code,
            "latency_ms": round((time.perf_counter() - started) * 1000),
            "question": llm.scrub(question.question)[:500], "sources": sources[:5],
            "conversation_id": question.conversationId, "tokens_in": summary["tokens_in"],
            "tokens_out": summary["tokens_out"], "cost_usd": summary["cost_usd"], "trace": summary,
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
    trace.start()
    remember = state.settings.conversation_memory and question.conversationId is not None
    history = []
    if remember:
        try:
            history = await state.store.load_conversation(question.conversationId, actor.business_id, actor.id)
        except (psycopg.Error, PoolTimeout):
            logger.warning("Conversation memory unavailable")
    phrase = normalize(question.question)
    cache_key = None
    if (state.settings.answer_cache_days > 0 and not history and guide_question(phrase)
            and not mixed_question(phrase) and not action_command(phrase)):
        cache_key = answer_cache.key(question.question, actor, state.knowledge.revision,
                                     state.knowledge.config.answer)
        trace.active().cache_key = cache_key
    cached = (await answer_cache.lookup(state.store, cache_key, actor.business_id, state.settings.answer_cache_days)
              if cache_key else None)
    try:
        if cached is not None:
            data, route, tool = cached, "cache", None
        else:
            data, route, tool = await route_question(state, api, actor, question, history)
    except AgentError as exc:
        if exc.code not in {"LOCATION_UNKNOWN", "LOCATION_AMBIGUOUS"}:
            await record(state, actor, "error", None, "error", started, question, [], exc.code)
            raise
        # A place the chain does not have is an answer for the chat, not a failed request: the
        # message names the places that exist so the user can ask again.
        data, route, tool = insufficient(str(exc)), "rules", None
    if cache_key and cached is None and answer_cache.storable(route, tool, data):
        await answer_cache.save(state.store, cache_key, actor.business_id, data)
    calls = data.pop("_calls", []) if isinstance(data, dict) else []
    activity = trace.active().activity
    if activity and isinstance(data, dict):
        # The steps the assistant took, shown under the answer ("Các bước trợ lý đã làm").
        data = {**data, "activity": activity[:12]}
    hrefs = [source.get("href", "") for source in data.get("sources") or [] if isinstance(source, dict)]
    interaction = await record(
        state, actor, route, tool, str(data.get("status", "answered")), started, question, hrefs,
    )
    if remember:
        try:
            await state.store.append_turn(question.conversationId, actor.business_id, actor.id, {
                "question": llm.scrub(question.question)[:300],
                "answer": llm.scrub(str(data.get("text", "")))[:1000],
                "status": data.get("status"), "route": route, "tool": tool, "sources": hrefs[:3],
                "calls": calls,
            })
        except (psycopg.Error, PoolTimeout):
            logger.warning("Could not save conversation turn")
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
    if body.rating == "down":
        try:
            await request.app.state.store.forget_cached(body.interactionId, actor.business_id)
        except (psycopg.Error, PoolTimeout):
            logger.warning("Could not drop a disliked cached answer")
    return {"data": {"saved": True}}


@app.post(prefix + "/delivery-reassignments/preview")
async def preview(request: Request, body: PreviewRequest, who: Identity):
    api, actor = who
    return {"data": await request.app.state.actions.preview(api, actor, body.orderCode, body.assignedTo)}


@app.post(prefix + "/delivery-reassignments/confirm")
async def confirm(request: Request, body: ConfirmRequest, who: Identity):
    api, actor = who
    return {"data": await request.app.state.actions.confirm(api, actor, body.id)}
