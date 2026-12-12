"""Which products will run out in the next N days, from how fast they sold recently.

For each product in each warehouse:

* sold per day = units that left the warehouse on sales (``SALE_OUT`` inventory transactions) in the
  last ``window`` days, divided by ``window``;
* days left = available stock (quantity - reserved) / sold per day;
* the line is at risk when it still has stock and days left <= the horizon the user asked about.

Lines that did not sell in the window are never at risk, however low they are; "mặt hàng nào sắp
hết" (the current low-stock list) covers those. Sales transactions are read newest first and capped,
so a busy chain gets an estimate over the most recent part of the window, which the answer states.
"""

import asyncio
import math
import re
from collections import defaultdict
from datetime import datetime, timedelta
from decimal import Decimal
from zoneinfo import ZoneInfo

from . import trace
from .contracts import answer, insufficient
from .ikiot import Actor, Ikiot
from .stock import Line, amount_text, bounded_rows, largest, qty

window_days = 28
max_transactions = 20000
shown = 30
timezone = ZoneInfo("Asia/Ho_Chi_Minh")


def horizon(phrase: str, default: int = 7) -> int:
    """Days ahead asked about: "7 ngày tới" -> 7, "tuần tới" -> 7, "2 tuần" -> 14, "tháng tới" -> 30."""
    match = re.search(r"\b(\d{1,2}) (ngay|tuan|thang)\b", phrase)
    if match:
        unit = {"ngay": 1, "tuan": 7, "thang": 30}[match.group(2)]
        return max(1, min(60, int(match.group(1)) * unit))
    if re.search(r"\bthang (toi|sau)\b", phrase):
        return 30
    if re.search(r"\b(tuan toi|tuan sau)\b", phrase):
        return 7
    if re.search(r"\b(ngay mai)\b", phrase):
        return 1
    return default


async def sales_by_line(api: Ikiot, filters: dict, days: int) -> tuple[dict[tuple, Decimal], int, float]:
    """Units sold per (product, warehouse) over the last ``days`` days.

    Returns (sold, transactions read, days actually covered)."""
    now = datetime.now(timezone)
    start = (now - timedelta(days=days)).date()
    params = {**filters, "type": "SALE_OUT", "from": start.isoformat(), "to": now.date().isoformat(),
              "sort": "createdAt", "direction": "desc", "limit": 100}
    first = await api.request("GET", "inventory/transactions", params={**params, "page": 1})
    rows = list(first["data"])
    pages = first.get("meta", {}).get("totalPages", 1)
    page = 2
    while page <= pages and len(rows) < max_transactions:
        batch = range(page, min(page + 8, pages + 1))
        payloads = await asyncio.gather(*(api.request("GET", "inventory/transactions", params={**params, "page": n})
                                          for n in batch))
        for payload in payloads:
            rows.extend(payload["data"])
        page += 8
    covered = float(days)
    if page <= pages and rows:
        # Capped: the rate is computed over the period the rows we read actually cover.
        oldest = min(datetime.fromisoformat(str(r["createdAt"]).replace("Z", "+00:00")) for r in rows if r.get("createdAt"))
        covered = max(1.0, (now - oldest.astimezone(timezone)).total_seconds() / 86400)
    sold: dict[tuple, Decimal] = defaultdict(Decimal)
    for row in rows:
        sold[(row.get("productId"), row.get("warehouseId"))] += abs(qty(row.get("quantity")))
    return sold, len(rows), covered


async def stock_forecast(api: Ikiot, actor: Actor, filters: dict, scope: str, days: int = 7,
                         suggest: bool = False, window: int = window_days) -> dict:
    actor.require("inventory.read")
    trace.note("Đọc lịch sử xuất bán", f"{window} ngày gần nhất" + (f" — {scope}" if scope else ""))
    sold, read, covered = await sales_by_line(api, filters, window)
    if not sold:
        return insufficient(f"{scope + ': c' if scope else 'C'}hưa có giao dịch bán hàng nào trong {window} ngày qua "
                            "để ước tính tốc độ bán.")
    rate = {key: units / Decimal(str(covered)) for key, units in sold.items()}
    # Only lines that can run out within the horizon: available <= rate * days. Read the inventory in
    # ascending quantity order up to that bound plus the largest reservation.
    bound = max(rate.values()) * days + await largest(api, filters, "reservedQuantity")
    rows, _complete = await bounded_rows(api, filters, bound)
    trace.note("So tồn khả dụng với tốc độ bán", f"{len(sold)} mặt hàng có bán, đọc {len(rows)} dòng tồn thấp")

    at_risk: list[tuple[Line, Decimal, Decimal]] = []
    for row in rows:
        line = Line(row)
        per_day = rate.get((line.product, line.warehouse))
        if not per_day or line.available <= 0:
            continue
        left = line.available / per_day
        if left <= days:
            at_risk.append((line, per_day, left))
    basis = f"theo tốc độ bán {window} ngày qua" if covered >= window - 0.5 else \
        f"theo tốc độ bán {math.ceil(covered)} ngày gần nhất"
    subject = scope or "Hiện"
    if not at_risk:
        return answer(f"{subject} không có mặt hàng nào dự kiến hết trong {days} ngày tới ({basis}).",
                      "Tồn kho", "/inventory/stock")

    at_risk.sort(key=lambda item: (item[2], item[0].name))
    places = {line.warehouse for line, _, _ in at_risk}
    where = f", đều ở {at_risk[0][0].place}" if len(places) == 1 and at_risk[0][0].place.lower() not in scope.lower() \
        else ("" if len(places) == 1 else f", ở {len(places)} kho")
    out = [f"{subject} có {len(at_risk)} mặt hàng có thể hết trong {days} ngày tới{where} ({basis}):"]
    groups: dict[str, list[str]] = defaultdict(list)
    for line, per_day, left in at_risk[:shown]:
        text = (f"- {line.name}: còn {amount_text(line.available)}, bán khoảng {amount_text(per_day.quantize(Decimal('0.1')))}"
                f"/ngày → hết sau khoảng {max(1, math.floor(left))} ngày")
        if suggest:
            need = math.ceil(per_day * days - line.available)
            text += f"; cần thêm khoảng {need} để đủ bán {days} ngày"
        groups[line.place].append(text)
    if len(groups) == 1:
        out += next(iter(groups.values()))
    else:
        for place, items in groups.items():
            out.append(f"{place}:")
            out += items
    if len(at_risk) > shown:
        out.append(f"… và {len(at_risk) - shown} mặt hàng nữa.")
    sources = [{"title": "Tồn kho", "href": "/inventory/stock"}]
    if suggest:
        sources.append({"title": "Nhập hàng", "href": "/exchange/imports"})
    return {"status": "answered", "text": "\n".join(out), "sources": sources}
