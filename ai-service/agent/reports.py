"""Business reports from the NestJS ``reports/*`` endpoints, written as full answers.

Each report kind maps to one endpoint the Reports screen already uses, so the numbers match what
the manager sees there. Answers give the ranking or breakdown, the total and one short
observation computed in code (share of the top group, largest status, and so on); nothing in
the text is produced by the language model.

Group reports (customers, employees, products, suppliers) over a long period can exceed the
backend's 10,000-record limit. The period is then split in two, and the halves are merged by key
before ranking, exactly like revenue totals in ``operations.report_amount``.
"""

import asyncio
from collections.abc import Callable
from datetime import date, datetime, timedelta
from decimal import Decimal
from typing import Literal
from zoneinfo import ZoneInfo

from .contracts import AgentError, answer, insufficient
from .ikiot import Actor, Ikiot
from .operations import money

Kind = Literal["top_customers", "sales_by_employee", "revenue_by_product", "orders_by_status",
               "inventory_value", "purchases_by_supplier", "sales_summary", "branch_performance"]

specs = {
    #  kind: (route, permissions, title, href)
    "top_customers": ("reports/customers", ("reports.customers",), "Báo cáo khách hàng", "/reports"),
    "sales_by_employee": ("reports/employees", ("reports.employees",), "Báo cáo nhân viên", "/reports"),
    "revenue_by_product": ("reports/product-revenue", ("reports.products",), "Doanh thu theo sản phẩm", "/reports"),
    "orders_by_status": ("reports/order-status", ("orders.read",), "Đơn hàng theo trạng thái", "/sales/orders"),
    "inventory_value": ("reports/inventory", ("reports.inventory",), "Giá trị tồn kho", "/inventory/stock"),
    "purchases_by_supplier": ("reports/purchases", ("reports.purchases",), "Báo cáo nhập hàng", "/exchange/imports"),
    "sales_summary": ("reports/sales", ("reports.sales",), "Báo cáo bán hàng", "/reports"),
    "branch_performance": ("reports/branches", ("reports.branches",), "Hiệu quả chi nhánh", "/reports"),
}
order_status = {"DRAFT": "nháp", "CONFIRMED": "đã xác nhận", "PACKING": "đang đóng gói",
                "READY_TO_DELIVER": "chờ giao", "DELIVERING": "đang giao", "COMPLETED": "hoàn thành",
                "CANCELLED": "đã hủy"}


def dec(value) -> Decimal:
    return Decimal(str(value if value is not None else 0))


def num(value) -> str:
    value = dec(value)
    text = f"{value:,.0f}" if value == value.to_integral() else f"{value:,.2f}".rstrip("0")
    return text.replace(",", "_").replace(".", ",").replace("_", ".")


def day(value: date) -> str:
    return value.strftime("%d/%m/%Y")


def share(part: Decimal, whole: Decimal) -> str:
    return f"{(part * 100 / whole):.0f}%" if whole > 0 else "0%"


def merge_groups(parts: list[list[dict]]) -> list[dict]:
    merged: dict = {}
    for part in parts:
        for row in part:
            key = row.get("key")
            item = merged.setdefault(key, {"key": key, "name": row.get("name"), "count": 0, "amount": Decimal(0)})
            item["count"] += int(row.get("count") or 0)
            item["amount"] += dec(row.get("amount"))
            item["name"] = item["name"] or row.get("name")
    return list(merged.values())


def merge_products(parts: list[list[dict]]) -> list[dict]:
    merged: dict = {}
    for part in parts:
        for row in part:
            item = merged.setdefault(row.get("code") or row.get("name"), {
                "code": row.get("code"), "name": row.get("name"), "quantity": Decimal(0), "revenue": Decimal(0)})
            item["quantity"] += dec(row.get("quantity"))
            item["revenue"] += dec(row.get("revenue"))
    return list(merged.values())


def merge_statuses(parts: list[list[dict]]) -> list[dict]:
    merged: dict = {}
    for part in parts:
        for row in part:
            item = merged.setdefault(row.get("status"), {"status": row.get("status"), "count": 0, "amount": Decimal(0)})
            item["count"] += int(row.get("count") or 0)
            item["amount"] += dec(row.get("amount"))
    return list(merged.values())


def merge_sums(parts: list[dict]) -> dict:
    merged: dict = {}
    for part in parts:
        for key, value in part.items():
            if isinstance(value, (int, float, str)) and not isinstance(value, bool):
                try:
                    merged[key] = merged.get(key, Decimal(0)) + dec(value)
                except ArithmeticError:
                    continue
            elif isinstance(value, list) and key == "suppliers":
                merged.setdefault("_suppliers", []).append(value)
    if "_suppliers" in merged:
        merged["suppliers"] = merge_groups(merged.pop("_suppliers"))
    return merged


async def fetch(api: Ikiot, route: str, filters: dict, first: date, last: date,
                merge: Callable[[list], object], depth: int = 0):
    try:
        payload = await api.request("GET", route, params={**filters, "from": first.isoformat(),
                                                          "to": last.isoformat()})
        return payload["data"]
    except AgentError as exc:
        if exc.code != "RESULT_TOO_LARGE" or first >= last or depth >= 5:
            raise
        middle = first + timedelta(days=(last - first).days // 2)
        halves = await asyncio.gather(
            fetch(api, route, filters, first, middle, merge, depth + 1),
            fetch(api, route, filters, middle + timedelta(days=1), last, merge, depth + 1),
        )
        return merge(list(halves))


async def inventory_value(api: Ikiot, route: str, filters: dict, as_of: date | None) -> dict | None:
    """The valuation report loads every inventory row and stops at 10,000. Large chains are valued
    warehouse by warehouse; a warehouse still too large is valued from the paged inventory list
    (current value only: quantity x average cost, the same formula as the report)."""
    params = {**filters, **({"to": as_of.isoformat()} if as_of else {})}
    try:
        return (await api.request("GET", route, params=params))["data"]
    except AgentError as exc:
        if exc.code != "RESULT_TOO_LARGE":
            raise
    if "warehouseId" in filters:
        warehouses = [filters["warehouseId"]]
    else:
        listing = await api.request("GET", "warehouses", params={**filters, "limit": 100})
        warehouses = [w["id"] for w in listing["data"]]
    total_value, items = Decimal(0), []
    base = {key: value for key, value in params.items() if key != "branchId"}
    for warehouse in warehouses:
        try:
            part = (await api.request("GET", route, params={**base, "warehouseId": warehouse}))["data"]
            total_value += dec(part.get("stockValue"))
            items += part.get("items") or []
            continue
        except AgentError as exc:
            if exc.code != "RESULT_TOO_LARGE":
                raise
            if as_of:
                return None
        from .overview import list_rows

        for row in await list_rows(api, "inventory", {"warehouseId": warehouse}):
            value = dec(row.get("quantity")) * dec(row.get("averageCost"))
            total_value += value
            items.append({**row, "stockValue": str(value)})
    return {"stockValue": str(total_value), "items": items, "asOf": as_of.isoformat() if as_of else None}


def ranking(rows: list[dict], label: Callable[[dict], str], value: str, limit: int,
            noun: str, extra: Callable[[dict], str] | None = None) -> list[str]:
    ordered = sorted(rows, key=lambda r: dec(r.get(value)), reverse=True)
    whole = sum((dec(r.get(value)) for r in ordered), Decimal(0))
    lines = []
    for index, row in enumerate(ordered[:limit], start=1):
        detail = f" ({extra(row)})" if extra else ""
        lines.append(f"{index}. {label(row)}: {money(dec(row.get(value)))}{detail}")
    if len(ordered) > limit:
        top = sum((dec(r.get(value)) for r in ordered[:limit]), Decimal(0))
        lines.append(f"Top {limit} chiếm {share(top, whole)} tổng {money(whole)} của {len(ordered)} {noun}.")
    elif ordered:
        lines.append(f"Tổng cộng {money(whole)}.")
    return lines


async def business_report(api: Ikiot, actor: Actor, kind: str, filters: dict, scope: str,
                          dates: tuple[date, date] | None, limit: int = 10) -> dict:
    route, permissions, title, href = specs[kind]
    actor.require(*permissions)
    head = f"{scope}: " if scope else ""
    if kind == "inventory_value":
        as_of = dates[1] if dates else None
        if as_of and as_of >= datetime.now(ZoneInfo("Asia/Ho_Chi_Minh")).date():
            as_of = None  # "today" is the live stock value, not a replay of every movement
        data = await inventory_value(api, route, filters, as_of)
        if data is None:
            return insufficient("Tồn kho quá lớn để tính giá trị tại một ngày trong quá khứ cho cả chuỗi. "
                                "Hãy chọn một kho, hoặc hỏi giá trị tồn hiện tại.")
        items = sorted(data.get("items") or [], key=lambda r: dec(r.get("stockValue")), reverse=True)
        when = f" tại ngày {day(as_of)}" if as_of else " hiện tại"
        lines = [f"{head}Giá trị tồn kho{when}: {money(dec(data.get('stockValue')))} ({len(items)} dòng tồn)."]
        valued = [r for r in items if r.get("stockValue") is not None][:limit]
        if valued:
            lines.append(f"{len(valued)} dòng có giá trị lớn nhất:")
            lines += [f"{i}. {r.get('productName') or r.get('productCode')} – {r.get('warehouseName') or ''}: "
                      f"{num(r.get('quantity'))} → {money(dec(r.get('stockValue')))}"
                      for i, r in enumerate(valued, start=1)]
        return answer("\n".join(lines), title, href)

    if dates is None:
        return insufficient("Hãy cho biết kỳ báo cáo, ví dụ tháng này, tháng trước hoặc từ ngày … đến ngày ….")
    first, last = dates
    period = f"từ {day(first)} đến {day(last)}"

    if kind in {"top_customers", "sales_by_employee"}:
        rows = await fetch(api, route, filters, first, last, merge_groups)
        noun = "khách hàng" if kind == "top_customers" else "nhân viên"
        if not rows:
            return answer(f"{head}Chưa có đơn hoàn thành nào {period}.", title, href)
        anonymous = [r for r in rows if r.get("key") is None] if kind == "top_customers" else []
        named = [r for r in rows if r not in anonymous]
        lines = [f"{head}{noun.capitalize()} theo giá trị đơn hoàn thành {period}:"]
        lines += ranking(named, lambda r: r.get("name") or "Không rõ", "amount", limit, noun,
                         lambda r: f"{r.get('count', 0)} đơn")
        for row in anonymous:
            # Walk-in sales are not one customer, so they are reported beside the ranking, not in it.
            lines.append(f"Ngoài ra khách vãng lai (không lưu thông tin): {money(dec(row.get('amount')))}"
                         f" ({row.get('count', 0)} đơn).")
        return answer("\n".join(lines), title, href)

    if kind == "revenue_by_product":
        rows = await fetch(api, route, filters, first, last, merge_products)
        if not rows:
            return answer(f"{head}Chưa có doanh thu sản phẩm nào {period}.", title, href)
        lines = [f"{head}Doanh thu theo sản phẩm {period}:"]
        lines += ranking(rows, lambda r: f"{r.get('code') or ''} {r.get('name') or ''}".strip(), "revenue",
                         limit, "sản phẩm", lambda r: f"bán {num(r.get('quantity'))}")
        return answer("\n".join(lines), title, href)

    if kind == "orders_by_status":
        rows = await fetch(api, route, filters, first, last, merge_statuses)
        if not rows:
            return answer(f"{head}Không có đơn nào được tạo {period}.", title, href)
        count = sum(int(r.get("count") or 0) for r in rows)
        lines = [f"{head}{count} đơn được tạo {period}, theo trạng thái:"]
        for row in sorted(rows, key=lambda r: int(r.get("count") or 0), reverse=True):
            lines.append(f"- {order_status.get(row.get('status'), row.get('status'))}: {row.get('count')} đơn, "
                         f"{money(dec(row.get('amount')))} ({share(Decimal(int(row.get('count') or 0)), Decimal(count))})")
        cancelled = next((r for r in rows if r.get("status") == "CANCELLED"), None)
        if cancelled and count:
            lines.append(f"Tỉ lệ hủy: {share(Decimal(int(cancelled.get('count') or 0)), Decimal(count))}.")
        return answer("\n".join(lines), title, href)

    if kind == "purchases_by_supplier":
        data = await fetch(api, route, filters, first, last, merge_sums)
        suppliers = data.get("suppliers") or []
        if suppliers and any(not s.get("name") for s in suppliers):
            names = {}
            payload = await api.request("GET", "suppliers", params={"limit": 100})
            for s in payload.get("data") or []:
                names[s.get("id")] = s.get("name")
            for s in suppliers:
                s["name"] = s.get("name") or names.get(s.get("key"))
        lines = [(f"{head}Nhập hàng {period}: {num(data.get('count'))} phiếu, tổng {money(dec(data.get('total')))}"
                  f", đã nhận {money(dec(data.get('receivedTotal')))}.")]
        if suppliers:
            lines.append("Theo nhà cung cấp:")
            lines += ranking(suppliers, lambda r: r.get("name") or "Không rõ", "amount", limit, "nhà cung cấp",
                             lambda r: f"{r.get('count', 0)} phiếu")
        return answer("\n".join(lines), title, href)

    if kind == "sales_summary":
        data = await fetch(api, route, filters, first, last, merge_sums)
        lines = [f"{head}Bán hàng {period}:",
                 f"- Đơn hoàn thành: {num(data.get('completedOrders'))}, đơn có trả hàng: {num(data.get('returnedOrders'))}",
                 f"- Khách mua hàng: {num(data.get('purchasingCustomers'))}",
                 (f"- Doanh thu: {money(dec(data.get('grossRevenue')))}, trừ hoàn trả còn "
                  f"{money(dec(data.get('netRevenue')))}")]
        if "grossProfit" in data and data.get("grossProfit") is not None:
            lines.append(f"- Lãi gộp: {money(dec(data.get('grossProfit')))}")
        completed = dec(data.get("completedOrders"))
        if completed > 0:
            # Recomputed from the totals, so it stays right when the period was split.
            lines.append(f"- Giá trị trung bình mỗi đơn: {money(dec(data.get('grossRevenue')) / completed)}")
        return answer("\n".join(lines), title, href)

    # branch_performance
    rows = await fetch(api, route, filters, first, last,
                       lambda parts: [dict(r) for part in parts for r in part])
    totals: dict = {}
    for row in rows:
        item = totals.setdefault(row.get("branchId"), {"name": row.get("name"), "orders": 0,
                                                       "revenue": Decimal(0), "refunded": Decimal(0),
                                                       "netRevenue": Decimal(0)})
        item["orders"] += int(row.get("orders") or 0)
        for key in ("revenue", "refunded", "netRevenue"):
            item[key] += dec(row.get(key))
    ranked = sorted(totals.values(), key=lambda r: r["netRevenue"], reverse=True)
    if not ranked:
        return answer(f"{head}Chưa có số liệu chi nhánh {period}.", title, href)
    whole = sum((r["netRevenue"] for r in ranked), Decimal(0))
    lines = [f"{head}Hiệu quả chi nhánh {period} (xếp theo doanh thu thuần):"]
    for index, row in enumerate(ranked, start=1):
        lines.append(f"{index}. {row['name']}: {money(row['netRevenue'])} ({share(row['netRevenue'], whole)}), "
                     f"{row['orders']} đơn, hoàn trả {money(row['refunded'])}")
    return answer("\n".join(lines), title, href)
