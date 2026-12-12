"""Analyses that used to exist only in the NestJS assistant, rebuilt on the public report APIs.

Every number comes from NestJS with the caller's token. Periods that NestJS rejects as too large
are split in two and summed, because each figure is a sum over orders and refunds in the period.
"""

import asyncio
from datetime import date, timedelta
from decimal import Decimal

from .contracts import AgentError, answer, insufficient
from .ikiot import Actor, Ikiot
from .operations import money, span

summary_fields = ("grossRevenue", "creditedRevenue", "netRevenue", "salesCost", "recoveredCost", "grossProfit")


def quantity(value) -> str:
    number = Decimal(str(value))
    text = f"{number:,.3f}".rstrip("0").rstrip(".")
    return text.replace(",", "X").replace(".", ",").replace("X", ".")


def prior(first: date, last: date) -> tuple[date, date]:
    days = (last - first).days + 1
    return first - timedelta(days=days), first - timedelta(days=1)


async def sales_summary(api: Ikiot, filters: dict, first: date, last: date, depth: int = 0) -> dict:
    try:
        data = (await api.request("GET", "reports/sales", params={
            **filters, "from": first.isoformat(), "to": last.isoformat(),
        }))["data"]
    except AgentError as exc:
        if exc.code != "RESULT_TOO_LARGE" or first >= last or depth >= 5:
            raise
        middle = first + timedelta(days=(last - first).days // 2)
        left, right = await asyncio.gather(
            sales_summary(api, filters, first, middle, depth + 1),
            sales_summary(api, filters, middle + timedelta(days=1), last, depth + 1),
        )
        return {key: left[key] + right[key] for key in left}
    result = {key: Decimal(str(data.get(key) or 0)) for key in summary_fields}
    result["completedOrders"] = Decimal(int(data.get("completedOrders") or 0))
    return result


async def profit_change(api: Ikiot, actor: Actor, filters: dict, scope: str, first: date, last: date) -> dict:
    """Explain the change in gross profit against the previous period of the same length."""
    actor.require("reports.sales", "reports.profit", "data.profit.read")
    before_first, before_last = prior(first, last)
    now, before = await asyncio.gather(
        sales_summary(api, filters, first, last),
        sales_summary(api, filters, before_first, before_last),
    )
    if not now["completedOrders"] and not before["completedOrders"]:
        return insufficient("Hai kỳ đều chưa có đơn hoàn thành để so sánh.")
    net_cost = lambda s: s["salesCost"] - s["recoveredCost"]  # noqa: E731
    drivers = sorted([
        ("Doanh thu bán hàng", now["grossRevenue"] - before["grossRevenue"]),
        ("Doanh thu ghi giảm do trả hàng", before["creditedRevenue"] - now["creditedRevenue"]),
        ("Giá vốn sau thu hồi hàng trả", net_cost(before) - net_cost(now)),
    ], key=lambda item: -abs(item[1]))
    change = now["grossProfit"] - before["grossProfit"]
    lines = [
        f"Biến động lãi gộp — {scope}",
        f"Kỳ trước {span(before_first, before_last)}; kỳ hỏi {span(first, last)}.",
        f"Lãi gộp: {money(before['grossProfit'])} → {money(now['grossProfit'])} "
        f"({'+' if change >= 0 else ''}{money(change)}).",
        f"Doanh thu thuần: {money(before['netRevenue'])} → {money(now['netRevenue'])}.",
        f"Đơn hoàn thành: {quantity(before['completedOrders'])} → {quantity(now['completedOrders'])}.",
        "Yếu tố đóng góp vào chênh lệch lãi gộp:",
        *(f"• {title}: {'+' if value >= 0 else ''}{money(value)}" for title, value in drivers),
    ]
    return answer("\n".join(lines), "Báo cáo tổng hợp", "/reports")


async def top_products(
    api: Ikiot, actor: Actor, filters: dict, scope: str, first: date, last: date, slow: bool, limit: int,
) -> dict:
    actor.require("dashboard.products")
    rows = (await api.request("GET", "dashboard/products", params={
        **filters, "from": first.isoformat(), "to": last.isoformat(), "type": "slow" if slow else "fast",
    }))["data"]
    if not rows:
        return insufficient(f"{scope} chưa có dữ liệu bán hàng {span(first, last)}.")
    title = "bán chậm nhất" if slow else "bán chạy nhất"
    lines = [f"Sản phẩm {title} theo số lượng — {scope}, {span(first, last)}:"]
    lines += [f"• {row['code']} {row['name']}: {quantity(row['quantity'])}" for row in rows[:limit]]
    return answer("\n".join(lines), "Báo cáo theo hàng hóa", "/reports")


async def cash_summary(api: Ikiot, actor: Actor, filters: dict, scope: str, first: date, last: date) -> dict:
    actor.require("reports.cashflow")
    data = (await api.request("GET", "reports/cashflow", params={
        **filters, "from": first.isoformat(), "to": last.isoformat(),
    }))["data"]
    inflow, outflow, net = (Decimal(str(data.get(k) or 0)) for k in ("inflow", "outflow", "net"))
    text = (f"Dòng tiền — {scope}, {span(first, last)}:\n"
            f"Tiền vào {money(inflow)}, tiền ra {money(outflow)}, ròng {money(net)}.")
    return answer(text, "Sổ thu chi", "/cashflow")
