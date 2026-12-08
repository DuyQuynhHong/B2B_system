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

    @classmethod
    def from_env(cls) -> "Settings":
        rag = flag("ENABLE_OPENAI_RAG")
        planner = flag("ENABLE_LLM_PLANNER")
        key = os.getenv("OPENAI_API_KEY", "").strip() if (rag or planner) else ""
        answer_model = (os.getenv("OPENAI_RESPONSE_MODEL") or "").strip() or None
        planner_model = (os.getenv("OPENAI_PLANNER_MODEL") or "").strip() or answer_model
        return cls(
            ikiot_api_url=(os.getenv("IKIOT_API_URL") or "").rstrip("/") + "/",
            openai_key=key,
            embeddings=rag and bool(key),
            embedding_model=os.getenv("EMBEDDINGS_MODEL") or "text-embedding-3-small",
            answer_model=answer_model if rag and key else None,
            planner_model=planner_model if planner and key else None,
            include_drafts=flag("KNOWLEDGE_INCLUDE_DRAFTS", True),
            legacy_fallback=flag("LEGACY_READ_FALLBACK"),
            delivery_actions=flag("ENABLE_DELIVERY_ACTIONS"),
            roles=frozenset(
                role.strip().upper() for role in (os.getenv("ASSISTANT_ROLES") or "MANAGER").split(",")
                if role.strip()
            ),
            llm_per_minute=number("LLM_REQUESTS_PER_MINUTE", 30),
            retention_days=number("INTERACTION_RETENTION_DAYS", 90),
            vector_backend=os.getenv("AI_VECTOR_BACKEND", "pgvector"),
        )
