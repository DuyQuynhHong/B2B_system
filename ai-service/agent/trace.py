"""Per-request trace: how long each step took, which model ran and how many tokens it used.

The trace lives in a context variable, so every helper records into the request it serves without
passing an object through every call. It is stored with the interaction and drives the cost and
latency report.
"""

import os
import time
from contextlib import contextmanager
from contextvars import ContextVar
from dataclasses import dataclass, field

# USD per million tokens (input, output). Override with OPENAI_PRICES="model=in/out,model=in/out".
default_prices = {
    "text-embedding-3-small": (0.02, 0.0),
    "text-embedding-3-large": (0.13, 0.0),
    "gpt-5.4-mini": (0.25, 2.0),
}


def prices() -> dict[str, tuple[float, float]]:
    table = dict(default_prices)
    for item in (os.getenv("OPENAI_PRICES") or "").split(","):
        name, _, value = item.partition("=")
        rates = value.split("/")
        try:
            table[name.strip()] = (float(rates[0]), float(rates[1]) if len(rates) > 1 else 0.0)
        except (ValueError, IndexError):
            continue
    return table


@dataclass
class Trace:
    steps: list[dict] = field(default_factory=list)
    started: float = field(default_factory=time.perf_counter)
    # What the assistant did, in words the user can read ("Tra tồn kho", "Tìm trong tài liệu").
    # Shown under the answer so a manager (or a teacher) can follow the agent's reasoning steps.
    activity: list[dict] = field(default_factory=list)
    # Answer-cache key of this question, kept with the interaction so a thumbs-down can drop it.
    cache_key: str | None = None

    def note(self, label: str, detail: str | None = None, first: bool = False) -> None:
        item = {"label": label}
        if detail:
            item["detail"] = detail[:200]
        if first:
            self.activity.insert(0, item)
        elif not self.activity or self.activity[-1] != item:
            self.activity.append(item)

    def add(self, name: str, ms: float, **extra) -> None:
        self.steps.append({"step": name, "ms": round(ms, 1), **{k: v for k, v in extra.items() if v is not None}})

    def usage(self, name: str, model: str, ms: float, tokens_in: int = 0, tokens_out: int = 0) -> None:
        self.add(name, ms, model=model, tokens_in=tokens_in, tokens_out=tokens_out)

    @property
    def tokens(self) -> tuple[int, int]:
        return (sum(s.get("tokens_in", 0) for s in self.steps), sum(s.get("tokens_out", 0) for s in self.steps))

    @property
    def cost_usd(self) -> float:
        table = prices()
        total = 0.0
        for step in self.steps:
            rate = table.get(step.get("model", ""))
            if rate:
                total += step.get("tokens_in", 0) * rate[0] / 1e6 + step.get("tokens_out", 0) * rate[1] / 1e6
        return round(total, 6)

    def summary(self) -> dict:
        tokens_in, tokens_out = self.tokens
        return {
            "ms": round((time.perf_counter() - self.started) * 1000, 1),
            "tokens_in": tokens_in,
            "tokens_out": tokens_out,
            "cost_usd": self.cost_usd,
            "steps": self.steps,
            **({"cache_key": self.cache_key} if self.cache_key else {}),
        }


current: ContextVar[Trace | None] = ContextVar("assistant_trace", default=None)


def start() -> Trace:
    trace = Trace()
    current.set(trace)
    return trace


def active() -> Trace:
    trace = current.get()
    if trace is None:
        trace = start()
    return trace


def note(label: str, detail: str | None = None, first: bool = False) -> None:
    active().note(label, detail, first)


@contextmanager
def step(name: str, **extra):
    began = time.perf_counter()
    try:
        yield
    finally:
        active().add(name, (time.perf_counter() - began) * 1000, **extra)
