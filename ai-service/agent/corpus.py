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
# Knowledge sources the agent can search separately. "guide" = how to use a screen, "faq" = why
# the app behaves a certain way, "metrics" = how the assistant's figures are defined and computed,
# "policy" = the business's own internal procedures (added by the business, not shipped here).
sources = ("guide", "faq", "metrics", "policy")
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
    source: str = "guide"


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
    strategy: str = "heading"
    context: str = ""
    source: str = "guide"

    @property
    def embedding_text(self) -> str:
        return f"{self.title}\n{self.heading}\n{plain(self.body)}"

    @property
    def answer_body(self) -> str:
        """Text shown to the reader: the whole section for parent-child chunks."""
        return self.context or self.body


strategies = ("heading", "fixed", "parent")


class Vocabulary:
    """Domain phrases for Vietnamese word segmentation.

    Vietnamese writes one syllable per space, so "phân quyền" and "phân công" share the token
    "phan". Multi-syllable terms taken from titles, headings, aliases and bold UI labels are
    joined into one token ("phanquyen") so full-text search can match whole words.
    """

    def __init__(self, phrases: set[str]):
        self.phrases = {p for p in phrases if 2 <= len(p.split()) <= 4}
        self.longest = max((len(p.split()) for p in self.phrases), default=0)

    @classmethod
    def from_documents(cls, documents: list[Document]) -> "Vocabulary":
        found: set[str] = set()
        for doc in documents:
            labels = [doc.title, *doc.aliases, *re.findall(r"\*\*(.+?)\*\*", doc.body)]
            labels += re.findall(r"^##\s+(.+)$", doc.body, re.M)
            for label in labels:
                for part in re.split(r"[→/,()]|\bvà\b|\bhoặc\b", label):
                    words = normalize(part).split()
                    if 2 <= len(words) <= 4:
                        found.add(" ".join(words))
        return cls(found)

    def compounds(self, normalized: str) -> list[str]:
        return [phrase.replace(" ", "") for phrase in self.phrases_in(normalized)]

    def phrases_in(self, normalized: str) -> list[str]:
        words = normalized.split()
        found = []
        i = 0
        while i < len(words):
            for size in range(min(self.longest, len(words) - i), 1, -1):
                phrase = " ".join(words[i:i + size])
                if phrase in self.phrases:
                    found.append(phrase)
                    i += size - 1
                    break
            i += 1
        return found

    def segment(self, normalized: str) -> str:
        """Syllables plus joined compounds, e.g. 'chuyen kho' -> 'chuyen kho chuyenkho'."""
        extra = self.compounds(normalized)
        return f"{normalized} {' '.join(extra)}".strip() if extra else normalized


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
    source = str(meta.get("source") or ("faq" if meta["module"] == "faq" else "guide"))
    if source not in sources:
        raise CorpusError(f"{where}: source must be one of {', '.join(sources)}")
    body = match[2].strip()
    if not body:
        raise CorpusError(f"{where}: empty body")
    return Document(
        id=str(meta["id"]), title=str(meta["title"]), module=str(meta["module"]),
        href=str(meta["href"]), permissions=tuple(sorted(set(permissions))),
        aliases=tuple(aliases), status=meta["status"], body=body, path=where, source=source,
    )


def load(root: Path = docs_root, include_drafts: bool = True) -> list[Document]:
    documents = [parse(path, root) for path in sorted(root.rglob("*.md")) if path.name != "README.md"]
    seen: dict[str, str] = {}
    for doc in documents:
        if doc.id in seen:
            raise CorpusError(f"{doc.path}: duplicate id {doc.id} (also in {seen[doc.id]})")
        seen[doc.id] = doc.path
    return [doc for doc in documents if include_drafts or doc.status == "approved"]


def sections(doc: Document) -> list[tuple[str, str]]:
    found: list[tuple[str, list[str]]] = [("Tổng quan", [])]
    for line in doc.body.splitlines():
        heading = re.match(r"^##\s+(.+?)\s*$", line)
        if heading:
            found.append((heading[1], []))
        else:
            found[-1][1].append(line)
    return [(heading, "\n".join(lines).strip()) for heading, lines in found if "\n".join(lines).strip()]


def make_chunk(doc: Document, chunk_id: str, position: int, heading: str, body: str,
               vocabulary: "Vocabulary | None", strategy: str, context: str = "") -> Chunk:
    search = normalize(" ".join([doc.title, heading, plain(body), " ".join(doc.aliases)]))
    if vocabulary:
        search = vocabulary.segment(search)
    digest = hashlib.sha256(json.dumps(
        [doc.title, heading, doc.href, doc.permissions, body, context, search], ensure_ascii=False,
    ).encode()).hexdigest()
    return Chunk(
        id=chunk_id, doc_id=doc.id, position=position, title=doc.title, heading=heading,
        href=doc.href, permissions=doc.permissions, body=body, search=search, hash=digest,
        strategy=strategy, context=context, source=doc.source,
    )


def split(doc: Document, strategy: str = "heading", vocabulary: "Vocabulary | None" = None,
          window: int = 60, overlap: int = 20) -> list[Chunk]:
    """Cut one guide into retrieval units.

    heading: one chunk per "##" section (default).
    fixed:   overlapping windows of about ``window`` words, ignoring headings.
    parent:  one chunk per step or paragraph, answered with its whole section.
    """
    chunks: list[Chunk] = []
    if strategy == "fixed":
        words = plain(doc.body).split()
        step = max(1, window - overlap)
        for n, start in enumerate(range(0, max(1, len(words) - overlap), step)):
            body = " ".join(words[start:start + window])
            chunks.append(make_chunk(doc, f"{doc.id}~w{n}", n, doc.title, body, vocabulary, strategy))
        return chunks

    used: set[str] = set()
    for heading, body in sections(doc):
        key = slug(heading)
        while key in used:
            key += "-2"
        used.add(key)
        if strategy == "parent":
            units = [u.strip() for u in re.split(r"\n(?=\d+\.\s|-\s)|\n{2,}", body) if u.strip()]
            for n, unit in enumerate(units):
                chunks.append(make_chunk(
                    doc, f"{doc.id}#{key}~{n}", len(chunks), heading, unit, vocabulary, strategy, body,
                ))
        else:
            chunks.append(make_chunk(doc, f"{doc.id}#{key}", len(chunks), heading, body, vocabulary, strategy))
    return chunks


def chunks(documents: list[Document], strategies: tuple[str, ...] = ("heading",),
           segmentation: bool = True) -> list[Chunk]:
    vocabulary = Vocabulary.from_documents(documents) if segmentation else None
    return [c for s in strategies for doc in documents for c in split(doc, s, vocabulary)]


def corpus_hash(root: Path = docs_root) -> str:
    digest = hashlib.sha256()
    for path in sorted(root.rglob("*.md"), key=lambda path: path.relative_to(root).as_posix()):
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


# Screens that need no guide: sign-in and public pages, and the staff app's own entry.
public_routes = {"/", "/sign-in", "/register", "/landing", "/forgot-password", "/reset-password/[token]",
                 "/staff", "/staff/login", "/manage/[kind]"}


def gaps(repo: Path, root: Path = docs_root) -> list[str]:
    """Frontend screens no guide points to: the list of guides still to write.

    A screen counts as covered when a guide's ``href`` is the screen, a parent of it
    (/sales/orders covers /sales/orders/[id]) or one of its children. Pages that only redirect
    elsewhere are skipped."""
    app = repo / "frontend" / "src" / "app"
    if not app.exists():
        return []
    hrefs = {doc.href.rstrip("/") or "/" for doc in load(root)}
    missing = []
    for page in sorted(app.rglob("page.tsx")):
        parts = [part for part in page.parent.relative_to(app).parts if not part.startswith("(")]
        route = "/" + "/".join(parts)
        if route in public_routes or "redirect(" in page.read_text(encoding="utf-8", errors="ignore"):
            continue
        if any(route == h or route.startswith(h + "/") or h.startswith(route + "/") for h in hrefs if h != "/"):
            continue
        missing.append(route)
    return sorted(set(missing))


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
    finding = sub.add_parser("gaps", help="List frontend screens that no guide covers yet")
    finding.add_argument("--repo", type=Path, required=True, help="Monorepo root")
    sub.add_parser("stats", help="Show documents, chunks and review status")
    args = parser.parse_args(argv)

    if args.command == "hash":
        print(corpus_hash())
        return 0
    if args.command == "gaps":
        missing = gaps(args.repo.resolve())
        print(json.dumps({"screens_without_guide": missing, "count": len(missing)}, ensure_ascii=False, indent=2))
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
