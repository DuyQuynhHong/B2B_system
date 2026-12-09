import re
import unicodedata
from datetime import date
from typing import Any, Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field


class AgentError(Exception):
    def __init__(self, status: int, code: str, message: str):
        super().__init__(message)
        self.status = status
        self.code = code


class BusinessContext(BaseModel):
    metric: Literal["inventory", "revenue", "profit"]
    branchId: UUID
    fromDate: date | None = None
    toDate: date | None = None


class Question(BaseModel):
    model_config = ConfigDict(extra="ignore", str_strip_whitespace=True)
    question: str = Field(min_length=1, max_length=500)
    locationId: UUID | None = None
    attention: dict[str, Any] | None = None
    attentionComparison: dict[str, Any] | None = None
    recentAttentionBranchIds: list[UUID] | None = Field(default=None, max_length=2)
    businessHistory: list[BusinessContext] = Field(default_factory=list, max_length=6)
    conversationId: UUID | None = None


class PreviewRequest(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    orderCode: str = Field(pattern=r"^[A-Za-z0-9][A-Za-z0-9_-]{2,49}$")
    assignedTo: UUID


class ConfirmRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    id: UUID


def normalize(value: str) -> str:
    ascii_text = unicodedata.normalize("NFD", value.lower().replace("đ", "d"))
    stripped = "".join(ch for ch in ascii_text if unicodedata.category(ch) != "Mn")
    return re.sub(r"[^a-z0-9]+", " ", stripped).strip()


def answer(message: str, title: str, href: str, **extra: Any) -> dict:
    return {
        "status": "answered",
        "text": message,
        "sources": [{"title": title, "href": href}],
        **extra,
    }


def insufficient(message: str) -> dict:
    return {"status": "insufficient", "text": message, "sources": []}
