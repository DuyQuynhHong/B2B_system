"""Out-of-stock and low-stock lists, short and to the point.

The rules, for one inventory line (a product in a warehouse):

* available = quantity - reserved (stock already held for orders cannot be sold again);
* out of stock ("đã hết") when available <= 0;
* low ("sắp hết") when 0 < available < the low-stock threshold, 10 by default
  (``LOW_STOCK_THRESHOLD`` changes it).

The answer lists exactly what was asked: the lines and how many are left, grouped by warehouse
when several warehouses are involved. A restock suggestion is added to each line only when the
question asks what to restock ("cần nhập gì", "nên nhập", "gợi ý nhập"):

* transfer from another warehouse that can spare stock and still keep at least the threshold and
  its own reorder level;
* otherwise purchase enough to reach the threshold (or twice the reorder level, if that is higher).

Only candidate rows are read: the inventory is sorted by quantity and read until quantities exceed
the threshold plus the largest reservation, so a 100,000-row inventory is not read end to end.
"""

import asyncio
import os
import re
from collections import defaultdict
from decimal import Decimal, InvalidOperation

from . import trace
from .contracts import answer
from .ikiot import Actor, Ikiot

max_lines = 20000   # candidate rows read in one answer
shown = 30          # lines printed for a list question; the Tồn kho screen has the rest
shown_for_count = 10


def threshold() -> Decimal:
    """Available quantity below which a line counts as low (sắp hết)."""
    try:
        value = Decimal(str(os.getenv("LOW_STOCK_THRESHOLD") or "10").strip())
    except InvalidOperation:
        return Decimal(10)
    return value if value > 0 else Decimal(10)


def qty(value) -> Decimal:
    return Decimal(str(value if value is not None else 0))


def amount_text(value: Decimal) -> str:
    text = f"{value.normalize():f}" if value == value.to_integral() else f"{value:.2f}".rstrip("0")
    whole, _, fraction = text.partition(".")
    whole = f"{int(whole):,}".replace(",", ".")
    return f"{whole},{fraction}" if fraction else whole


def wants_suggestion(phrase: str) -> bool:
    """The question asks what to restock, not only which lines are short."""
    return bool(re.search(r"\b(can nhap|nen nhap|goi y nhap|de xuat nhap|bo sung|nhap them|chuyen kho|dat hang them)\b",
                          phrase))


def wants_count(phrase: str) -> bool:
    return bool(re.search(r"\b(bao nhieu|co may|so luong|tong so|dem)\b", phrase))


class Line:
    def __init__(self, row: dict):
        self.row = row
        self.product = row.get("productId")
        self.warehouse = row.get("warehouseId")
        self.name = row.get("productName") or row.get("productCode") or "Sản phẩm chưa có tên"
        self.code = row.get("productCode") or ""
        self.place = row.get("warehouseName") or "Kho chưa có tên"
        self.quantity = qty(row.get("quantity"))
        self.reserved = qty(row.get("reservedQuantity"))
        self.available = self.quantity - self.reserved
        self.reorder = qty(row.get("reorderLevel"))

    @property
    def out(self) -> bool:
        return self.available <= 0

    @property
    def low(self) -> bool:
        return 0 < self.available < threshold()

    @property
    def spare(self) -> Decimal:
        """What this warehouse can give away and still keep the threshold and its reorder level."""
        return max(Decimal(0), self.available - max(self.reorder, threshold()))

    def state(self) -> str:
        if not self.out:
            return f"còn {amount_text(self.available)}"
        if self.quantity > 0:
            return f"hết ({amount_text(self.quantity)} đã giữ cho đơn)"
        return "hết"


def suggestion(line: Line, donors: list[Line]) -> tuple[str, str]:
    """(kind, text) where kind is transfer or purchase."""
    target = max(line.reorder * 2, threshold())
    need = target - max(line.available, Decimal(0))
    best = max(donors, key=lambda d: d.spare, default=None)
    if best is not None and best.spare > 0:
        return "transfer", f"chuyển {amount_text(min(best.spare, need))} từ {best.place}"
    return "purchase", f"nhập thêm {amount_text(need)}"


async def bounded_rows(api: Ikiot, filters: dict, bound: Decimal) -> tuple[list[dict], bool]:
    """Inventory rows with quantity < ``bound`` (or <= for out of stock), read in ascending quantity order.

    Out of stock needs quantity <= reserved and low stock needs quantity < threshold + reserved, so
    with the largest reservation as part of the bound this returns every candidate without reading
    a 100,000-row inventory end to end."""
    params = {**filters, "sort": "quantity", "direction": "asc", "limit": 100}
    first = await api.request("GET", "inventory", params={**params, "page": 1})
    rows = list(first["data"])
    pages = first.get("meta", {}).get("totalPages", 1)
    page = 2
    while page <= pages and rows and qty(rows[-1].get("quantity")) <= bound and len(rows) < max_lines:
        batch = range(page, min(page + 8, pages + 1))
        payloads = await asyncio.gather(*(api.request("GET", "inventory", params={**params, "page": n})
                                          for n in batch))
        for payload in payloads:
            rows.extend(payload["data"])
        page += 8
    complete = not rows or page > pages or qty(rows[-1].get("quantity")) > bound
    return [row for row in rows if qty(row.get("quantity")) <= bound], complete


async def largest(api: Ikiot, filters: dict, field_name: str) -> Decimal:
    payload = await api.request("GET", "inventory", params={**filters, "sort": field_name, "direction": "desc",
                                                            "page": 1, "limit": 1})
    return qty(payload["data"][0].get(field_name)) if payload["data"] else Decimal(0)


async def candidates(api: Ikiot, filters: dict, level: str) -> tuple[list[Line], bool]:
    reserved = await largest(api, filters, "reservedQuantity")
    bound = reserved if level == "out" else reserved + threshold()
    rows, complete = await bounded_rows(api, filters, bound)
    return [Line(row) for row in rows], complete


async def other_warehouses(api: Ikiot, products: list[str]) -> dict[str, list[Line]]:
    """Stock of each product in every warehouse the user can see (a few rows per product)."""
    found: dict[str, list[Line]] = defaultdict(list)
    for start in range(0, len(products), 8):
        batch = products[start:start + 8]
        payloads = await asyncio.gather(*(api.request("GET", "inventory", params={"productId": p, "limit": 100})
                                          for p in batch))
        for product, payload in zip(batch, payloads):
            found[product] = [Line(row) for row in payload["data"]]
    return found


def headline(scope: str, level: str, wanted: list[Line], complete: bool) -> str:
    """One sentence that answers the question: how many lines, which state, where.

    A line is one product in one warehouse, so a product short in two warehouses counts twice."""
    limit = amount_text(threshold())
    places = len({line.warehouse for line in wanted})
    count = f"{'' if complete else 'ít nhất '}{len(wanted)} mặt hàng"
    if level == "out":
        what = f"{count} đã hết hàng"
    elif level == "low":
        what = f"{count} sắp hết (còn dưới {limit})"
    else:
        what = f"{count} đã hết hoặc sắp hết (còn dưới {limit})"
    breakdown = ""
    if level == "both":
        out_count = sum(1 for line in wanted if line.out)
        breakdown = f" — {out_count} đã hết, {len(wanted) - out_count} sắp hết"
    if places == 1:
        place = wanted[0].place
        where = "" if scope and place.lower() in scope.lower() else f", đều ở {place}"
    else:
        where = f", ở {places} kho"
    return f"{scope or 'Hiện'} có {what}{where}{breakdown}"


async def stock_alerts(api: Ikiot, actor: Actor, filters: dict, scope: str, level: str = "out",
                       suggest: bool = False, limit: int = shown) -> dict:
    actor.require("inventory.read")
    trace.note("Đọc tồn kho khả dụng", {"out": "các dòng đã hết", "low": f"các dòng còn dưới {threshold()}",
                                         "both": f"các dòng đã hết hoặc còn dưới {threshold()}"}[level]
               + (f" — {scope}" if scope else ""))
    lines, complete = await candidates(api, filters, level)
    wanted = [line for line in lines if (line.out if level == "out" else line.low if level == "low"
                                         else line.out or line.low)]
    sources = [{"title": "Tồn kho", "href": "/inventory/stock"}]
    if not wanted:
        label = {"out": "đã hết hàng", "low": f"sắp hết (còn dưới {amount_text(threshold())})",
                 "both": f"đã hết hoặc sắp hết (còn dưới {amount_text(threshold())})"}[level]
        subject = f"{scope}: không" if scope else "Không"
        return answer(f"{subject} có mặt hàng nào {label}.", "Tồn kho", "/inventory/stock")

    ordered = sorted(wanted, key=lambda x: (x.place, x.available, x.name))
    listed = ordered[:limit]
    by_product = (await other_warehouses(api, list(dict.fromkeys(line.product for line in listed)))
                  if suggest else {})
    if suggest:
        trace.note("Tìm kho khác còn dư để gợi ý chuyển, nếu không thì gợi ý nhập thêm")

    groups: dict[str, list[str]] = defaultdict(list)
    kinds: set[str] = set()
    for line in listed:
        text = f"- {line.name}: {line.state()}"
        if suggest:
            donors = [d for d in by_product.get(line.product, []) if d.warehouse != line.warehouse]
            kind, action = suggestion(line, donors)
            kinds.add(kind)
            text += f" → {action}"
        groups[line.place].append(text)

    out = [headline(scope, level, wanted, complete) + ":"]
    if len(groups) == 1:
        out += next(iter(groups.values()))
    else:
        for place, items in groups.items():
            out.append(f"{place}:")
            out += items
    if len(listed) < len(wanted):
        out.append(f"… và {len(wanted) - len(listed)} dòng nữa, xem đủ trên màn hình Tồn kho.")
    if "transfer" in kinds:
        sources.append({"title": "Chuyển kho", "href": "/exchange/exports"})
    if "purchase" in kinds:
        sources.append({"title": "Nhập hàng", "href": "/exchange/imports"})
    return {"status": "answered", "text": "\n".join(out), "sources": sources}


# ---------------------------------------------------------------- one product
product_noise = {"hang", "san pham", "mat hang", "kho", "ton", "ton kho", "tien", "don", "don hang", "gi", "nao",
                 "bao nhieu", "tat ca", "cac", "nhung", "toan chuoi"}
not_stock = re.compile(r"\b(doanh thu|lai gop|loi nhuan|tien|don hang|cong no|nhan vien|khach hang|nha cung cap|"
                       r"ca lam|luong|hoa don|phieu)\b")
asks_stock = [
    # "Sữa tươi còn bao nhiêu (ở kho Quận 1)?", "Sữa tươi còn hàng không?"
    re.compile(r"^(?:cho (?:toi|minh) (?:hoi|biet) )?(?:kiem tra |xem )?(?:ton kho |so luong ton |ton )?(?:cua )?"
               r"(?:san pham |mat hang |hang )?(?P<x>.+?) (?:hien )?con (?:bao nhieu|may|hang khong|hang ko|hang|khong|ko)\b"),
    # "Tồn kho (của) sữa tươi", "Kiểm tra tồn sữa tươi ở kho Quận 1"
    re.compile(r"^(?:cho (?:toi|minh) (?:xem|biet) )?(?:kiem tra |xem )?(?:ton kho|so luong ton|ton) (?:cua )?"
               r"(?:san pham |mat hang )?(?P<x>.+)$"),
]
place_tail = re.compile(r" (?:o|tai|trong) (?:kho|chi nhanh|cua hang)?.*$")


def product_phrase(question: str) -> str | None:
    """The product named in a stock question, copied from the question with its diacritics."""
    from .contracts import normalize

    words = [w.strip(".,;:!?\"'“”()") for w in question.split()]
    words = [w for w in words if w]
    tokens = [normalize(w) for w in words]
    phrase = " ".join(t for t in tokens if t)
    if not_stock.search(phrase):
        return None
    for pattern in asks_stock:
        match = pattern.search(phrase)
        if not match:
            continue
        wanted = place_tail.sub("", re.sub(r"^(?:o|tai|trong) ", "", match.group("x"))).strip()
        if (not wanted or wanted in product_noise or len(wanted) < 2
                or re.match(r"(kho|chi nhanh|cua hang|toan chuoi)\b", wanted) or re.search(r"\bnao\b", wanted)):
            return None
        parts = wanted.split()
        for start in range(len(tokens) - len(parts) + 1):
            if tokens[start:start + len(parts)] == parts:
                return " ".join(words[start:start + len(parts)])
        return wanted
    return None


def strip_marks(text: str) -> str:
    from .contracts import normalize
    return normalize(text)


async def search_rows(api: Ikiot, filters: dict, keyword: str, pages: int = 5) -> list[dict]:
    params = {**filters, "keyword": keyword, "limit": 100}
    first = await api.request("GET", "inventory", params={**params, "page": 1})
    rows = list(first["data"])
    total_pages = min(first.get("meta", {}).get("totalPages", 1), pages)
    if total_pages > 1:
        more = await asyncio.gather(*(api.request("GET", "inventory", params={**params, "page": n})
                                      for n in range(2, total_pages + 1)))
        for payload in more:
            rows.extend(payload["data"])
    return rows


async def accent_free_rows(api: Ikiot, filters: dict, keyword: str) -> list[dict]:
    """Typed without diacritics ("sua tuoi"): the API compares accented text, so match product names
    here and read the stock of the products found."""
    wanted = strip_marks(keyword)
    found: dict[str, dict] = {}
    page, pages = 1, 1
    while page <= pages and page <= 50 and len(found) < 30:
        payload = await api.request("GET", "products", params={"page": page, "limit": 100})
        pages = payload.get("meta", {}).get("totalPages", 1)
        for product in payload["data"]:
            text = " ".join(strip_marks(str(product.get(k) or "")) for k in ("name", "code", "sku"))
            if f" {wanted} " in f" {text} " or wanted in text:
                found[product["id"]] = product
        page += 1
    rows: list[dict] = []
    ids = list(found)[:30]
    for start in range(0, len(ids), 8):
        payloads = await asyncio.gather(*(api.request("GET", "inventory", params={**filters, "productId": p, "limit": 100})
                                          for p in ids[start:start + 8]))
        for payload in payloads:
            rows.extend(payload["data"])
    return rows


async def product_stock(api: Ikiot, actor: Actor, filters: dict, scope: str, product: str) -> dict:
    """How much of one named product is left, per warehouse."""
    from . import trace
    from .diacritics import has_diacritics

    actor.require("inventory.read")
    keyword = product.strip()[:100]
    trace.note("Tra tồn kho theo tên sản phẩm", f"“{keyword}”" + (f" — {scope}" if scope else ""))
    rows = await search_rows(api, filters, keyword)
    if not rows and not has_diacritics(keyword):
        trace.note("Tìm lại không phân biệt dấu", f"“{keyword}”")
        rows = await accent_free_rows(api, filters, keyword)
    where = f" trong {scope[:1].lower() + scope[1:] if scope.startswith('Toàn ') else scope}" if scope else ""
    if not rows:
        return answer(f"Không tìm thấy sản phẩm nào khớp “{keyword}”{where}.", "Tồn kho", "/inventory/stock")

    lines = [Line(row) for row in rows]
    products: dict[str, list[Line]] = defaultdict(list)
    for line in lines:
        products[line.product].append(line)
    limit = amount_text(threshold())

    def left(group: list[Line]) -> Decimal:
        return sum((max(line.available, Decimal(0)) for line in group), Decimal(0))

    def status(line: Line) -> str:
        text = line.state()
        if line.low:
            text += " (sắp hết)"
        if line.out:
            return text
        if line.reserved > 0:
            text += f", {amount_text(line.reserved)} đã giữ cho đơn"
        return text

    if len(products) == 1:
        group = sorted(next(iter(products.values())), key=lambda x: (-x.available, x.place))
        first = group[0]
        code = f" ({first.code})" if first.code and first.code not in first.name else ""
        if len(group) == 1:
            text = f"{first.name}{code} tại {first.place}: {status(first)}."
            if first.low or first.out:
                text += f" Mốc sắp hết là dưới {limit}."
            return answer(text, "Tồn kho", "/inventory/stock")
        out = [f"{first.name}{code} còn tổng cộng {amount_text(left(group))}{where}, ở {len(group)} kho:"]
        out += [f"- {line.place}: {status(line)}" for line in group]
        return answer("\n".join(out), "Tồn kho", "/inventory/stock")

    ordered = sorted(products.values(), key=lambda g: g[0].name)
    out = [f"Có {len(ordered)} sản phẩm khớp “{keyword}”{where}:"]
    for group in ordered[:10]:
        places = f" ({len(group)} kho)" if len(group) > 1 else f" ({group[0].place})"
        out.append(f"- {group[0].name}: còn {amount_text(left(group))}{places}")
    if len(ordered) > 10:
        out.append(f"… và {len(ordered) - 10} sản phẩm nữa. Hãy nêu tên đầy đủ hơn để xem từng kho.")
    else:
        out.append("Hãy nêu tên đầy đủ của một sản phẩm để xem số còn ở từng kho.")
    return answer("\n".join(out), "Tồn kho", "/inventory/stock")
