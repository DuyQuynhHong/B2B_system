"""Operational commands: ``python -m agent.admin index|report|mine|promote``."""

import argparse
import asyncio
import json
import sys
from pathlib import Path

import httpx

from . import corpus, llm, mining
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


async def mine(days: int, out: Path) -> int:
    store = Store(Settings.from_env().vector_backend)
    await store.initialize()
    try:
        rows = await store.mined_questions(days)
    finally:
        await store.pool.close()
    known = mining.known_questions(mining.eval_root / "guides.jsonl", mining.real_path)
    found = mining.candidates(rows, corpus.load(include_drafts=True), known)
    pending = [row for row in mining.read_jsonl(out) if not row.get("reviewed")] if out.exists() else []
    seen = {mining.normalize(row["question"]) for row in pending}
    merged = pending + [row for row in found if mining.normalize(row["question"]) not in seen]
    mining.write_jsonl(out, merged)
    counts = {reason: sum(row["reason"] == reason for row in found) for reason in ("down", "unanswered", "up")}
    print(json.dumps({"interactions_grouped": len(rows), "new_candidates": len(found), **counts,
                      "file": str(out)}, ensure_ascii=False))
    return 0


def promote(source: Path) -> int:
    rows = mining.read_jsonl(source)
    real, remaining, errors = mining.promote(rows, mining.read_jsonl(mining.real_path), corpus.load(include_drafts=True))
    mining.write_jsonl(mining.real_path, real)
    mining.write_jsonl(source, remaining)
    for error in errors:
        print(error, file=sys.stderr)
    print(json.dumps({"real_cases": len(real), "still_to_review": len(remaining), "errors": len(errors)}))
    return 1 if errors else 0


def main() -> int:
    parser = argparse.ArgumentParser(description="iKiot AI Service administration")
    sub = parser.add_subparsers(dest="command", required=True)
    sub.add_parser("index", help="Sync the knowledge base and create missing embeddings")
    reporting = sub.add_parser("report", help="Answer rate, latency, feedback and unanswered questions")
    reporting.add_argument("--days", type=int, default=30)
    mining_parser = sub.add_parser("mine", help="Export real questions to review as evaluation cases")
    mining_parser.add_argument("--days", type=int, default=14)
    mining_parser.add_argument("--out", type=Path, default=mining.candidates_path)
    promoting = sub.add_parser("promote", help="Move reviewed candidates into knowledge/eval/real.jsonl")
    promoting.add_argument("--source", type=Path, default=mining.candidates_path)
    args = parser.parse_args()
    if args.command == "promote":
        return promote(args.source)
    runner = {"index": lambda: index(), "report": lambda: report(args.days),
              "mine": lambda: mine(args.days, args.out)}[args.command]()
    return asyncio.run(runner)


if __name__ == "__main__":
    sys.exit(main())
