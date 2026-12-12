"""Inline source numbers for RAG answers: "Bấm Lưu để hoàn tất. [1]".

Each answer carries ``references`` = [{n, title, heading, href, quote}], one per help-center
section it used, numbered in the order the answer first uses them. The frontend turns "[n]" into a
small link to that section with the quoted sentence as a tooltip, so a reader can check every
sentence against the document it came from.
"""

import re

marker = re.compile(r"\s?\[(\d{1,2})\]")


class References:
    def __init__(self) -> None:
        self.items: list[dict] = []
        self.keys: dict[str, int] = {}

    def number(self, key: str, title: str, heading: str | None, href: str, quote: str | None = None) -> int:
        if key not in self.keys:
            n = len(self.items) + 1
            self.keys[key] = n
            item = {"n": n, "title": title, "href": href}
            if heading and heading != title:
                item["heading"] = heading
            if quote:
                item["quote"] = quote.strip()[:200]
            self.items.append(item)
        return self.keys[key]

    def row(self, row: dict, quote: str | None = None) -> int:
        return self.number(row["chunk_id"], row["title"], row.get("heading"), row["href"], quote)


def tag(numbers) -> str:
    unique = list(dict.fromkeys(numbers))
    return (" " + "".join(f"[{n}]" for n in unique)) if unique else ""


def strip(text: str) -> str:
    return marker.sub("", text or "")


def used(text: str) -> set[int]:
    return {int(n) for n in marker.findall(text or "")}


def keep(text: str, references: list[dict] | None) -> list[dict]:
    """References that the text still points to (after a merge or a trim)."""
    numbers = used(text)
    return [r for r in references or [] if r.get("n") in numbers]
