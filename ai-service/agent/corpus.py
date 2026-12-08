"""Load the Markdown knowledge base, split it into sections and validate it.

Each file in ``knowledge/docs`` is one task guide with YAML front matter. Every ``##`` heading
becomes a chunk so retrieval can return the exact section that answers a question.
"""

import argparse
import hashlib
import json
import re
import sys
from dataclasses import dataclass, field
from datetime import date
from pathlib import Path

import yaml

from .contracts import normalize

docs_root = Path(__file__).resolve().parent.parent / "knowledge" / "docs"
required = ("id", "title", "module", "href", "permissions", "status")
statuses = {"draft", "approved"}
front_matter = re.compile(r"\A---\r?\n(.*?)\r?\n---\r?\n(.*)\Z", re.S)


@dataclass(frozen=True)
class Document:
    id: str
    title: str
    module: str
    href: str
    permissions: tuple[str, ...]
    aliases: tuple[str, ...]
    status: str
    body: str
    path: str


@dataclass(frozen=True)
class Chunk:
    id: str
    doc_id: str
    position: int
    title: str
    heading: str
    href: str
    permissions: tuple[str, ...]
    body: str
    search: str
    hash: str = field(compare=False)

    @property
    def embedding_text(self) -> str:
        return f"{self.title}\n{self.heading}\n{plain(self.body)}"


class CorpusError(ValueError):
    pass


def plain(text: str) -> str:
    """Strip the Markdown emphasis that the chat window would show literally."""
    return re.sub(r"\*\*(.+?)\*\*", r"\1", text).replace("`", "")


def slug(text: str) -> str:
    return normalize(text).replace(" ", "-") or "section"


def parse(path: Path, root: Path = docs_root) -> Document:
    raw = path.read_text(encoding="utf-8")
    match = front_matter.match(raw)
    where = path.relative_to(root).as_posix()
    if not match:
        raise CorpusError(f"{where}: missing front matter")
    try:
        meta = yaml.safe_load(match[1]) or {}
    except yaml.YAMLError as exc:
        raise CorpusError(f"{where}: invalid front matter ({exc})") from exc
    missing = [key for key in required if key not in meta]
    if missing:
        raise CorpusError(f"{where}: missing {', '.join(missing)}")
    if meta["status"] not in statuses:
        raise CorpusError(f"{where}: status must be draft or approved")
    permissions = meta.get("permissions") or []
    aliases = meta.get("aliases") or []
    if not isinstance(permissions, list) or not all(isinstance(p, str) for p in permissions):
        raise CorpusError(f"{where}: permissions must be a list of strings")
    if not isinstance(aliases, list) or not all(isinstance(a, str) for a in aliases):
        raise CorpusError(f"{where}: aliases must be a list of strings")
    if not re.fullmatch(r"[a-z0-9][a-z0-9-]{1,80}", str(meta["id"])):
        raise CorpusError(f"{where}: id must be lowercase letters, digits and dashes")
    if not str(meta["href"]).startswith("/"):
        raise CorpusError(f"{where}: href must be an app route")
    body = match[2].strip()
    if not body:
        raise CorpusError(f"{where}: empty body")
    return Document(
        id=str(meta["id"]), title=str(meta["title"]), module=str(meta["module"]),
        href=str(meta["href"]), permissions=tuple(sorted(set(permissions))),
        aliases=tuple(aliases), status=meta["status"], body=body, path=where,
    )


def load(root: Path = docs_root, include_drafts: bool = True) -> list[Document]:
    documents = [parse(path, root) for path in sorted(root.rglob("*.md")) if path.name != "README.md"]
    seen: dict[str, str] = {}
    for doc in documents:
        if doc.id in seen:
            raise CorpusError(f"{doc.path}: duplicate id {doc.id} (also in {seen[doc.id]})")
        seen[doc.id] = doc.path
    return [doc for doc in documents if include_drafts or doc.status == "approved"]


def split(doc: Document) -> list[Chunk]:
    sections: list[tuple[str, list[str]]] = [("Tổng quan", [])]
    for line in doc.body.splitlines():
        heading = re.match(r"^##\s+(.+?)\s*$", line)
        if heading:
            sections.append((heading[1], []))
        else:
            sections[-1][1].append(line)
    chunks = []
    used: set[str] = set()
    for heading, lines in sections:
        body = "\n".join(lines).strip()
        if not body:
            continue
        key = slug(heading)
        while key in used:
            key += "-2"
        used.add(key)
        search = normalize(" ".join([doc.title, heading, plain(body), " ".join(doc.aliases)]))
        digest = hashlib.sha256(
            json.dumps([doc.title, heading, doc.href, doc.permissions, body], ensure_ascii=False).encode()
        ).hexdigest()
        chunks.append(Chunk(
            id=f"{doc.id}#{key}", doc_id=doc.id, position=len(chunks), title=doc.title,
            heading=heading, href=doc.href, permissions=doc.permissions, body=body,
            search=search, hash=digest,
        ))
    return chunks


def chunks(documents: list[Document]) -> list[Chunk]:
    return [chunk for doc in documents for chunk in split(doc)]


def corpus_hash(root: Path = docs_root) -> str:
    digest = hashlib.sha256()
    for path in sorted(root.rglob("*.md")):
        digest.update(path.relative_to(root).as_posix().encode() + b"\x00")
        digest.update(path.read_bytes().replace(b"\r\n", b"\n") + b"\x00")
    return digest.hexdigest()


def known_permissions(repo: Path) -> set[str] | None:
    source = repo / "backend" / "src" / "common" / "authorization" / "permissions.ts"
    if not source.exists():
        return None
    return set(re.findall(r"'([a-z-]+(?:\.[a-z-]+)+)'", source.read_text(encoding="utf-8")))


def known_routes(repo: Path) -> list[re.Pattern] | None:
    app = repo / "frontend" / "src" / "app"
    if not app.exists():
        return None
    patterns = []
    for page in app.rglob("page.tsx"):
        parts = [part for part in page.parent.relative_to(app).parts if not part.startswith("(")]
        route = "/" + "/".join(parts)
        patterns.append(re.compile("^" + re.sub(r"\\\[[^/]+?\\\]", "[^/]+", re.escape(route)) + "/?$"))
    return patterns


def check(root: Path = docs_root, repo: Path | None = None) -> list[str]:
    problems = []
    try:
        documents = load(root)
    except CorpusError as exc:
        return [str(exc)]
    permissions = known_permissions(repo) if repo else None
    routes = known_routes(repo) if repo else None
    for doc in documents:
        if permissions is not None:
            unknown = [p for p in doc.permissions if p not in permissions]
            if unknown:
                problems.append(f"{doc.path}: unknown permissions {', '.join(unknown)}")
        if routes is not None and not any(route.match(doc.href) for route in routes):
            problems.append(f"{doc.path}: href {doc.href} does not match a frontend page")
        for chunk in split(doc):
            if len(chunk.embedding_text) > 6000:
                problems.append(f"{doc.path}: section '{chunk.heading}' is too long, split it")
    return problems


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Inspect the iKiot assistant knowledge base")
    sub = parser.add_subparsers(dest="command", required=True)
    checking = sub.add_parser("check", help="Validate front matter, permissions and routes")
    checking.add_argument("--repo", type=Path, help="Monorepo root for permission and route checks")
    sub.add_parser("hash", help="Print the corpus hash used by the QA OpenAI guard")
    sub.add_parser("stats", help="Show documents, chunks and review status")
    args = parser.parse_args(argv)

    if args.command == "hash":
        print(corpus_hash())
        return 0
    if args.command == "stats":
        documents = load()
        drafts = [doc.path for doc in documents if doc.status == "draft"]
        print(json.dumps({
            "documents": len(documents), "chunks": len(chunks(documents)),
            "approved": len(documents) - len(drafts), "drafts": drafts,
            "checkedAt": date.today().isoformat(),
        }, ensure_ascii=False, indent=2))
        return 0
    problems = check(repo=args.repo.resolve() if args.repo else None)
    for problem in problems:
        print(problem, file=sys.stderr)
    if not problems:
        documents = load()
        print(f"OK: {len(documents)} documents, {len(chunks(documents))} sections")
    return 1 if problems else 0


if __name__ == "__main__":
    raise SystemExit(main())
