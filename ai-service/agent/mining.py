"""Turn real assistant questions into evaluation cases.

The 142 hand-written questions in ``knowledge/eval/guides.jsonl`` were written by the team, so
they lean toward the wording of the guides. Real managers ask differently. The loop is:

1. ``python -m agent.admin mine --days 14`` exports disliked, unanswered and liked questions
   from ``assistant_interactions`` to ``knowledge/eval/candidates.jsonl`` (contact details masked,
   no business or user ids, questions already in the evaluation set skipped). Each line has a
   suggested ``gold`` taken from the sources of the answer the user saw.
2. A person reviews each line: fixes ``gold`` (guide ids, or ``[]`` for questions the assistant
   should refuse), sets ``"reviewed": true``, deletes lines that are not useful.
3. ``python -m agent.admin promote`` moves reviewed lines into ``knowledge/eval/real.jsonl``,
   checking every gold id exists. The evaluation reads that file too and reports it as the
   ``real`` style, so each change can be measured on real questions.

Questions with no guide yet point at missing documentation: write the guide, then label them.
"""

import json
from pathlib import Path

from . import corpus, llm
from .contracts import normalize

eval_root = Path(__file__).resolve().parent.parent / "knowledge" / "eval"
candidates_path = eval_root / "candidates.jsonl"
real_path = eval_root / "real.jsonl"


def read_jsonl(path: Path) -> list[dict]:
    if not path.exists():
        return []
    return [json.loads(line) for line in path.read_text(encoding="utf-8").splitlines() if line.strip()]


def write_jsonl(path: Path, rows: list[dict]) -> None:
    path.write_text("".join(json.dumps(row, ensure_ascii=False) + "\n" for row in rows), encoding="utf-8")


def known_questions(*paths: Path) -> set[str]:
    return {normalize(row["question"]) for path in paths for row in read_jsonl(path)}


def candidates(rows: list[dict], documents: list[corpus.Document], known: set[str]) -> list[dict]:
    """Merge rows that differ only in case or accents, skip known questions, suggest gold ids."""
    by_href: dict[str, list[str]] = {}
    for doc in documents:
        by_href.setdefault(doc.href, []).append(doc.id)
    merged: dict[str, dict] = {}
    for row in rows:
        question = llm.scrub(" ".join(str(row["question"]).split()))[:300]
        key = normalize(question)
        if not key or key in known:
            continue
        item = merged.setdefault(key, {
            "question": question, "asked": 0, "down": 0, "up": 0, "unanswered": 0,
            "routes": set(), "comments": [], "suggested": [],
        })
        for field in ("asked", "down", "up", "unanswered"):
            item[field] += int(row.get(field) or 0)
        item["routes"].update(r for r in row.get("routes") or [] if r)
        item["comments"] += [llm.scrub(c)[:200] for c in row.get("comments") or [] if c]
        if not item["suggested"]:
            item["suggested"] = list(dict.fromkeys(
                doc_id for href in row.get("sources") or [] for doc_id in by_href.get(href, [])
            ))
    result = []
    for number, item in enumerate(merged.values(), start=1):
        # A liked answer's guide is probably right; a disliked or unanswered one needs a person.
        reason = "down" if item["down"] else "unanswered" if item["unanswered"] else "up"
        result.append({
            "id": f"cand-{number:04d}", "question": item["question"], "style": "real",
            "gold": item["suggested"] if reason == "up" else [],
            "suggested": item["suggested"], "reason": reason, "asked": item["asked"],
            "routes": sorted(item["routes"]), "comments": item["comments"][:3], "reviewed": False,
        })
    order = {"down": 0, "unanswered": 1, "up": 2}
    return sorted(result, key=lambda row: (order[row["reason"]], -row["asked"]))


def promote(rows: list[dict], existing: list[dict], documents: list[corpus.Document]) -> tuple[list[dict], list[dict], list[str]]:
    """Split reviewed rows out of ``rows``; returns (new real set, remaining candidates, errors)."""
    ids = {doc.id for doc in documents}
    taken = {row["id"] for row in existing}
    seen = {normalize(row["question"]) for row in existing}
    added, remaining, errors = [], [], []
    for row in rows:
        if not row.get("reviewed"):
            remaining.append(row)
            continue
        unknown = [doc_id for doc_id in row.get("gold") or [] if doc_id not in ids]
        if unknown:
            errors.append(f"{row.get('id')}: unknown guide ids {unknown}")
            remaining.append(row)
            continue
        if normalize(row["question"]) in seen:
            continue
        number = len(existing) + len(added) + 1
        while f"real-{number:04d}" in taken:
            number += 1
        case = {"id": f"real-{number:04d}", "question": row["question"], "style": "real",
                "gold": list(row.get("gold") or [])}
        if row.get("history"):
            case["history"] = row["history"]
        taken.add(case["id"])
        seen.add(normalize(row["question"]))
        added.append(case)
    return existing + added, remaining, errors
