"""Out-of-stock and low-stock lists with a restock suggestion for every line.

A manager asking "sản phẩm nào đang hết hàng" wants the whole list and what to do about each
line, not a count. The rules follow the backend exactly: available = quantity - reserved;
out of stock when available <= 0, low when 0 < available <= reorder level (same filters as
``GET inventory/out-of-stock`` and ``GET inventory/low-stock``). For each line the suggestion is:

* transfer from another warehouse that holds more than its own reorder level, if one exists;
* otherwise purchase enough to bring the line to twice its reorder level;
* if no reorder level is set, say so instead of inventing a quantity.

Only candidate rows are read: the inventory is sorted by quantity and read until quantities
exceed the largest reorder level plus the largest reservation, so a 100,000-row inventory is not
read end to end. Other warehouses are looked up per product for the lines shown.
"""

import asyncio
from collections import defaultdict
from decimal import Decimal

from .contracts import answer
from .ikiot import Actor, Ikiot

max_lines = 20000   # candidate rows read in one answer
shown = 100         # lines printed in the chat; the screen has the rest


def qty(value) -> Decimal:
    return Decimal(str(value if value is not None else 0))


def amount_text(value: Decimal) -> str:
    text = f"{value.normalize():f}" if value == value.to_integral() else f"{value:.2f}".rstrip("0")
    whole, _, fraction = text.partition(".")
    whole = f"{int(whole):,}".replace(",", ".")
    return f"{whole},{fraction}" if fraction else whole


class Line:
    def __init__(self, row: dict):
        self.row = row
        self.product = row.get("productId")
        self.warehouse = row.get("warehouseId")
        self.name = row.get("productName") or row.get("productCode") or "Sản phẩm chưa có tên"
        self.code = row.get("productCode") or ""
        self.place = row.get("warehouseName") or "Kho chưa có tên"
        self.reserved = qty(row.get("reservedQuantity"))
        self.available = qty(row.get("quantity")) - self.reserved
        self.reorder = qty(row.get("reorderLevel"))

    @property
    def out(self) -> bool:
        return self.available <= 0

    @property
    def low(self) -> bool:
        return 0 < self.available <= self.reorder

    @property
    def spare(self) -> Decimal:
        """What this warehouse can give away and still stay above its own reorder level."""
        return max(Decimal(0), self.available - self.reorder)


def suggestion(line: Line, donors: list[Line]) -> tuple[str, str]:
    """(kind, text) where kind is transfer, purchase or unknown."""
    if line.reorder <= 0:
        need = None
    else:
        need = line.reorder * 2 - max(line.available, Decimal(0))
    best = max(donors, key=lambda d: d.spare, default=None)
    if best is not None and best.spare > 0:
        amount = min(best.spare, need) if need else best.spare
        return "transfer", f"chuyển {amount_text(amount)} từ {best.place} (kho đó còn dư {amount_text(best.spare)})"
    if need:
        return "purchase", f"nhập thêm {amount_text(need)} (đưa tồn lên gấp đôi mức đặt lại {amount_text(line.reorder)})"
    return "unknown", "cần nhập; chưa đặt mức tồn tối thiểu nên chưa gợi ý số lượng"


async def bounded_rows(api: Ikiot, filters: dict, bound: Decimal) -> tuple[list[dict], bool]:
    """Inventory rows with quantity <= ``bound``, read in ascending quantity order.

    Out of stock needs quantity <= reserved, low stock needs quantity <= reorder level + reserved,
    so with the largest reserved and reorder values as the bound this returns every candidate
    without reading a 100,000-row inventory end to end."""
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
    bound = reserved if level == "out" else reserved + await largest(api, filters, "reorderLevel")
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


async def stock_alerts(api: Ikiot, actor: Actor, filters: dict, scope: str, level: str = "out") -> dict:
    actor.require("inventory.read")
    lines, complete = await candidates(api, filters, level)
    wanted = [line for line in lines if (line.out if level == "out" else line.low if level == "low"
                                         else line.out or line.low)]
    label = {"out": "hết hàng", "low": "sắp hết", "both": "hết hoặc sắp hết"}[level]
    prefix = f"{scope}: " if scope else ""
    sources = [{"title": "Tồn kho", "href": "/inventory/stock"}]
    if not wanted:
        return answer(f"{prefix}Không có sản phẩm nào {label}.", "Tồn kho", "/inventory/stock")

    ordered = sorted(wanted, key=lambda x: (x.place, x.available, x.name))
    shown_lines = ordered[:shown]
    by_product = await other_warehouses(api, list(dict.fromkeys(line.product for line in shown_lines)))

    groups: dict[str, list[tuple[Line, str, str]]] = defaultdict(list)
    kinds = defaultdict(int)
    for line in shown_lines:
        donors = [d for d in by_product[line.product] if d.warehouse != line.warehouse]
        kind, text = suggestion(line, donors)
        kinds[kind] += 1
        groups[line.place].append((line, kind, text))

    products = len({line.product for line in wanted})
    out_count = sum(1 for line in wanted if line.out)
    low_count = len(wanted) - out_count
    places = len({line.warehouse for line in wanted})
    at_least = "" if complete else "ít nhất "
    summary = [f"{prefix}{at_least}{len(wanted)} dòng tồn {label} ({products} sản phẩm, {places} kho)"]
    if level == "both":
        summary[0] += f": {out_count} hết hàng, {low_count} sắp hết"
    lines_out = [summary[0] + "."]
    printed = 0
    for place, items in groups.items():
        lines_out.append(f"\n{place} ({len(items)} dòng):")
        for line, _kind, text in items:
            if printed >= shown:
                break
            state = "hết" if line.out else f"còn {amount_text(line.available)}"
            held = f", đang giữ {amount_text(line.reserved)} cho đơn" if line.reserved > 0 else ""
            code = f"{line.code} " if line.code and line.code not in line.name else ""
            lines_out.append(f"- {code}{line.name}: {state}{held} → {text}")
            printed += 1
    if printed < len(wanted):
        lines_out.append(f"\n… và {len(wanted) - printed} dòng nữa, xem đủ trên màn hình Tồn kho.")

    advice = []
    if kinds["transfer"]:
        advice.append(f"{kinds['transfer']} dòng có thể chuyển từ kho khác trước, nhanh và không tốn tiền nhập")
        sources.append({"title": "Chuyển kho", "href": "/exchange/exports"})
    if kinds["purchase"] or kinds["unknown"]:
        advice.append(f"{kinds['purchase'] + kinds['unknown']} dòng cần tạo phiếu nhập hàng")
        sources.append({"title": "Nhập hàng", "href": "/exchange/imports"})
    if kinds["unknown"]:
        advice.append(f"{kinds['unknown']} dòng chưa đặt mức tồn tối thiểu, nên đặt để hệ thống cảnh báo sớm")
    within = f" (trong {len(shown_lines)} dòng đầu)" if len(shown_lines) < len(wanted) else ""
    lines_out.append(f"\nĐề xuất{within}: " + "; ".join(advice) + ".")
    return {"status": "answered", "text": "\n".join(lines_out), "sources": sources}
