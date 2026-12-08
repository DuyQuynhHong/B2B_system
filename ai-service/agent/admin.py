"""Operational commands: ``python -m agent.admin index`` and ``python -m agent.admin report``."""

import argparse
import asyncio
import json
import sys

import httpx

from . import llm
from .knowledge import Knowledge
from .settings import Settings
from .storage import Store


async def index() -> int:
    settings = Settings.from_env()
    store = Store(settings.vector_backend)
    await store.initialize()
    try:
        async with httpx.AsyncClient(
            base_url="https://api.openai.com/v1/", timeout=15,
            headers={"Authorization": f"Bearer {settings.openai_key}"} if settings.openai_key else {},
        ) as openai:
            knowledge = Knowledge(
                store, openai, embeddings=settings.embeddings, embedding_model=settings.embedding_model,
                include_drafts=settings.include_drafts, limiter=llm.RateLimiter(0),
            )
            changed = await knowledge.sync()
            embedded = await knowledge.embed_missing()
            print(json.dumps({"sections": len(knowledge.chunks), "changed": changed, "embedded": embedded}))
    finally:
        await store.pool.close()
    return 0


async def report(days: int) -> int:
    store = Store(Settings.from_env().vector_backend)
    await store.initialize()
    try:
        print(json.dumps(await store.interaction_report(days), ensure_ascii=False, indent=2, default=str))
    finally:
        await store.pool.close()
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description="iKiot AI Service administration")
    sub = parser.add_subparsers(dest="command", required=True)
    sub.add_parser("index", help="Sync the knowledge base and create missing embeddings")
    reporting = sub.add_parser("report", help="Answer rate, latency, feedback and unanswered questions")
    reporting.add_argument("--days", type=int, default=30)
    args = parser.parse_args()
    runner = index() if args.command == "index" else report(args.days)
    return asyncio.run(runner)


if __name__ == "__main__":
    sys.exit(main())
