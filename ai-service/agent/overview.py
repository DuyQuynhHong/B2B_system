import asyncio
from datetime import datetime, timedelta
from decimal import Decimal
from zoneinfo import ZoneInfo

from .contracts import AgentError, insufficient
from .ikiot import Actor, Ikiot


async def list_rows(api: Ikiot, route: str, filters: dict) -> list[dict]:
    """Read every page, fetching up to eight pages at a time after the first."""
    first = await api.request("GET", route, params={**filters, "page": 1, "limit": 100})
    rows = list(first["data"])
    pages = first.get("meta", {}).get("totalPages", 1)
    for start in range(2, pages + 1, 8):
        batch = await asyncio.gather(*(
            api.request("GET", route, params={**filters, "page": page, "limit": 100})
            for page in range(start, min(start + 8, pages + 1))
        ))
        for payload in batch:
            rows.extend(payload["data"])
    return rows


async def tomorrow_schedule(api: Ikiot, actor: Actor, filters: dict, scope: str) -> dict:
    actor.require("orders.read")
    timezone = ZoneInfo("Asia/Ho_Chi_Minh")
    tomorrow = datetime.now(timezone).date() + timedelta(days=1)
    groups = await asyncio.gather(*(
        list_rows(api, "orders", {**filters, "status": status})
        for status in ("CONFIRMED", "PACKING", "READY_TO_DELIVER", "DELIVERING")
    ))
    due = {}
    for group in groups:
        for order in group:
            if order.get("scheduledAt"):
                scheduled = datetime.fromisoformat(order["scheduledAt"]).astimezone(timezone)
                if scheduled.date() == tomorrow:
                    due[order["id"]] = (scheduled, order["code"])
    title = f"Ngày mai ({tomorrow:%d/%m/%Y}) — {scope}"
    if due:
        rows = [f"• {scheduled:%H:%M} — {code}" for scheduled, code in sorted(due.values())[:5]]
        summary = [f"Có {len(due)} đơn chưa hoàn thành có lịch giao ngày mai.", *rows]
        if len(due) > 5:
            summary.append("Mở Đơn hàng để xem phần còn lại.")
    else:
        summary = ["Chưa thấy đơn chưa hoàn thành có lịch giao ngày mai."]
    return {"status": "answered", "text": "\n".join([title, *summary]),
            "sources": [{"title": "Đơn hàng", "href": "/sales/orders"}]}


async def delivery_counts(api: Ikiot, filters: dict, now: datetime) -> dict:
    open_delivery_statuses = ("PENDING", "ASSIGNED", "DELIVERING")
    open_order_statuses = ("DRAFT", "CONFIRMED", "PACKING", "READY_TO_DELIVER", "DELIVERING")
    groups = await asyncio.gather(*(
        list_rows(api, "deliveries", {**filters, "status": state}) for state in open_delivery_statuses
    ))
    deliveries = {row["id"]: row for group in groups for row in group}
    if not deliveries:
        return {"lateDeliveries": 0}

    order_groups = await asyncio.gather(*(
        list_rows(api, "orders", {**filters, "status": state}) for state in open_order_statuses
    ))
    orders = {row["id"]: row for group in order_groups for row in group}
    late = 0
    for delivery in deliveries.values():
        order = orders.get(delivery["orderId"])
        if order is None:
            continue
        due = order.get("scheduledAt")
        if due:
            late += datetime.fromisoformat(due) < now
        else:
            late += datetime.fromisoformat(delivery["createdAt"]) + timedelta(days=1) <= now
    return {"lateDeliveries": late}


async def stock_counts(api: Ikiot, filters: dict) -> dict:
    try:
        payload = (await api.request("GET", "dashboard/inventory-alerts", params=filters))["data"]
    except AgentError as exc:
        if exc.code != "RESULT_TOO_LARGE":
            raise
        return await count_inventory_pages(api, filters)
    return {"lowStock": len(payload["lowStock"]), "outOfStock": len(payload["outOfStock"])}


async def count_inventory_pages(api: Ikiot, filters: dict) -> dict:
    async def page(number: int) -> dict:
        params = {**filters, "sort": "id", "direction": "asc", "page": number, "limit": 100}
        return await api.request("GET", "inventory", params=params)

    first = await page(1)
    metadata = first["meta"]
    seen = set()
    counts = {"lowStock": 0, "outOfStock": 0}

    def accumulate(payload: dict) -> None:
        for row in payload["data"]:
            seen.add(row["id"])
            available = Decimal(str(row["quantity"])) - Decimal(str(row["reservedQuantity"]))
            if available <= 0:
                counts["outOfStock"] += 1
            elif available <= Decimal(str(row["reorderLevel"])):
                counts["lowStock"] += 1

    accumulate(first)
    for start in range(2, metadata["totalPages"] + 1, 8):
        for payload in await asyncio.gather(*(page(number) for number in range(
            start, min(start + 8, metadata["totalPages"] + 1),
        ))):
            if payload["meta"]["total"] != metadata["total"]:
                raise AgentError(409, "STOCK_SCOPE_CHANGED", "Phạm vi tồn kho thay đổi trong lúc tổng hợp.")
            accumulate(payload)
    if len(seen) != metadata["total"]:
        raise AgentError(409, "STOCK_SCOPE_CHANGED", "Phạm vi tồn kho thay đổi trong lúc tổng hợp.")
    return counts


async def attention_overview(api: Ikiot, actor: Actor, filters: dict, scope: str) -> dict:
    now = datetime.now(ZoneInfo("Asia/Ho_Chi_Minh"))
    jobs = []
    if {"deliveries.read", "orders.read"}.issubset(actor.permissions):
        jobs.append(("Vận đơn chậm", "/fulfillment/deliveries", delivery_counts(api, filters, now)))
    if {"dashboard.inventory-alerts", "inventory.read"}.issubset(actor.permissions):
        jobs.append(("Cảnh báo tồn kho", "/inventory/stock", stock_counts(api, filters)))
    data = {}
    sources = []
    unavailable = []
    for (title, href, _), result in zip(jobs, await asyncio.gather(
        *(job[2] for job in jobs), return_exceptions=True,
    ), strict=True):
        if isinstance(result, AgentError):
            unavailable.append(title)
        elif isinstance(result, BaseException):
            raise result
        else:
            data.update(result)
            sources.append({"title": title, "href": href})
    if not data:
        return insufficient("Chưa đọc được nguồn vận đơn hoặc cảnh báo tồn kho trong phạm vi này.")
    text = [f"Việc cần xử lý hôm nay ({now:%d/%m/%Y}) — {scope}."]
    if "lateDeliveries" in data:
        text.append(f"Vận đơn chậm: {data['lateDeliveries']} vận đơn đang mở đã quá hẹn hoặc mở ít nhất 24 giờ khi chưa có lịch hẹn.")
    if "lowStock" in data:
        text.append(f"Tồn kho: {data['lowStock']} dòng dưới hoặc bằng ngưỡng, {data['outOfStock']} dòng hết tồn khả dụng.")
    if unavailable:
        text.append("Chưa đọc được nguồn: " + ", ".join(unavailable) + ".")
    return {"status": "answered", "text": "\n".join(text), "sources": sources,
            "attentionCounts": data, "attentionAsOf": now.isoformat()}
