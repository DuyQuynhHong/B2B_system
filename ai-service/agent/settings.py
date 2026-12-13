import os
from dataclasses import dataclass


def flag(name: str, default: bool = False) -> bool:
    value = os.getenv(name)
    return default if value is None or value == "" else value.strip().lower() == "true"


def number(name: str, default: int) -> int:
    try:
        return int(os.getenv(name) or default)
    except ValueError:
        return default


def split(name: str) -> tuple[str, ...]:
    return tuple(item.strip() for item in (os.getenv(name) or "").split(",") if item.strip())


@dataclass(frozen=True)
class Settings:
    ikiot_api_url: str
    openai_key: str
    embeddings: bool
    embedding_model: str
    answer_model: str | None
    planner_model: str | None
    include_drafts: bool
    legacy_fallback: bool
    delivery_actions: bool
    roles: frozenset[str]
    llm_per_minute: int
    retention_days: int
    vector_backend: str
    embedders: tuple[str, ...]
    strategies: tuple[str, ...]
    reranker_model: str | None
    agent_mode: str
    agent_max_steps: int
    conversation_memory: bool
    agent_self_check: bool = True
    answer_cache_days: int = 7
    nlp_router: str = "first"          # off | hint | fallback | first
    nlp_threshold: float = 0.8

    @classmethod
    def from_env(cls) -> "Settings":
        rag = flag("ENABLE_OPENAI_RAG")
        provider = (os.getenv("EMBEDDINGS_PROVIDER") or "openai").strip().lower()
        local_model = (os.getenv("LOCAL_EMBEDDINGS_MODEL") or "").strip()
        planner = flag("ENABLE_LLM_PLANNER")
        key = os.getenv("OPENAI_API_KEY", "").strip() if (rag or planner) else ""
        answer_model = (os.getenv("OPENAI_RESPONSE_MODEL") or "").strip() or None
        planner_model = (os.getenv("OPENAI_PLANNER_MODEL") or "").strip() or answer_model
        return cls(
            ikiot_api_url=(os.getenv("IKIOT_API_URL") or "").rstrip("/") + "/",
            openai_key=key,
            embeddings=(rag and bool(key)) or (provider == "local" and bool(local_model)),
            embedding_model=f"local:{local_model}" if provider == "local" and local_model else (
                os.getenv("EMBEDDINGS_MODEL") or "text-embedding-3-small"
            ),
            answer_model=answer_model if rag and key else None,
            planner_model=planner_model if planner and key else None,
            include_drafts=flag("KNOWLEDGE_INCLUDE_DRAFTS", True),
            legacy_fallback=flag("LEGACY_READ_FALLBACK"),
            delivery_actions=flag("ENABLE_DELIVERY_ACTIONS"),
            roles=frozenset(
                role.strip().upper() for role in (os.getenv("ASSISTANT_ROLES") or "MANAGER").split(",")
                if role.strip()
            ),
            llm_per_minute=number("LLM_REQUESTS_PER_MINUTE", 120),
            retention_days=number("INTERACTION_RETENTION_DAYS", 90),
            vector_backend=os.getenv("AI_VECTOR_BACKEND", "pgvector"),
            embedders=split("EMBEDDINGS_COMPARE"),
            strategies=split("KNOWLEDGE_STRATEGIES") or ("heading",),
            reranker_model=(os.getenv("LOCAL_RERANK_MODEL") or "").strip() or None,
            agent_mode=(os.getenv("AGENT_MODE") or "single").strip().lower(),
            agent_max_steps=max(1, min(6, number("AGENT_MAX_STEPS", 4))),
            conversation_memory=flag("CONVERSATION_MEMORY", True),
            agent_self_check=flag("AGENT_SELF_CHECK", True),
            answer_cache_days=number("ANSWER_CACHE_DAYS", 7),
            nlp_router=mode if (mode := (os.getenv("NLP_ROUTER") or "first").strip().lower()) in {
                "off", "hint", "fallback", "first"} else "first",
            nlp_threshold=min(0.99, max(0.5, number("NLP_THRESHOLD_PERCENT", 80) / 100)),
        )
