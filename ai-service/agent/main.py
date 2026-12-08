import os
from contextlib import asynccontextmanager
from typing import Annotated

import httpx
import psycopg
from fastapi import Depends, FastAPI, Header, Request
from fastapi.responses import JSONResponse
from psycopg_pool import PoolTimeout

from .contracts import AgentError, ConfirmRequest, PreviewRequest, Question, insufficient, normalize
from .ikiot import Actor, Ikiot
from .knowledge import Knowledge
from .operations import DeliveryActions, action_command, business_answer, guide_question
from .storage import Store


def enabled(name: str) -> bool:
    return os.getenv(name, "").lower() == "true"


@asynccontextmanager
async def lifespan(app: FastAPI):
    upstream = os.environ["IKIOT_API_URL"].rstrip("/") + "/"
    key = os.getenv("OPENAI_API_KEY", "").strip() if enabled("ENABLE_OPENAI_RAG") else ""
    store = Store(os.getenv("AI_VECTOR_BACKEND", "pgvector"))
    try:
        await store.initialize()
        async with (
            httpx.AsyncClient(base_url=upstream, timeout=8, trust_env=False) as ikiot,
            httpx.AsyncClient(
                base_url="https://api.openai.com/v1/",
                timeout=4,
                headers={"Authorization": f"Bearer {key}"} if key else {},
            ) as openai,
        ):
            app.state.ikiot = ikiot
            app.state.store = store
            app.state.knowledge = Knowledge(
                store, openai, bool(key), os.getenv("EMBEDDINGS_MODEL") or "text-embedding-3-small",
                os.getenv("OPENAI_RESPONSE_MODEL"),
            )
            app.state.actions = DeliveryActions(store, enabled("ENABLE_DELIVERY_ACTIONS"))
            app.state.legacy = enabled("LEGACY_READ_FALLBACK")
            yield
    finally:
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
    return api, await api.actor()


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


@app.post(prefix + "/questions")
async def ask(request: Request, question: Question, who: Identity):
    api, actor = who
    phrase = normalize(question.question)
    if action_command(phrase):
        return {"data": await request.app.state.actions.prepare(api, actor, question)}
    if guide_question(phrase):
        return {"data": await request.app.state.knowledge.search(question.question, actor.permissions)}
    result = await business_answer(api, actor, question, phrase)
    if result is not None:
        return {"data": result}
    if request.app.state.legacy:
        return await api.request(
            "POST", "management-assistant/questions",
            body=question.model_dump(mode="json", exclude_none=True, exclude={"businessHistory"}),
        )
    return {"data": insufficient("Chưa tìm được công cụ iKiot phù hợp cho câu hỏi này.")}


@app.post(prefix + "/delivery-reassignments/preview")
async def preview(request: Request, body: PreviewRequest, who: Identity):
    api, actor = who
    return {"data": await request.app.state.actions.preview(api, actor, body.orderCode, body.assignedTo)}


@app.post(prefix + "/delivery-reassignments/confirm")
async def confirm(request: Request, body: ConfirmRequest, who: Identity):
    api, actor = who
    return {"data": await request.app.state.actions.confirm(api, actor, body.id)}
