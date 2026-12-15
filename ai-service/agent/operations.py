import asyncio
import hashlib
import re
from datetime import date, datetime, timedelta
from decimal import Decimal
from uuid import UUID
from zoneinfo import ZoneInfo

from .contracts import AgentError, BusinessContext, Question, answer, insufficient, normalize
from .ikiot import Actor, Ikiot
from .overview import attention_overview, list_rows, tomorrow_schedule
from .storage import Store


def action_command(phrase: str) -> bool:
    return bool(
        re.match(r"^(?:(?:hay|vui long|giup toi) )?(?:phan cong (?:giao lai|lai)|giao lai (?:don|ord|pos))\b", phrase)
        and not re.search(r"\b(lam sao|the nao|o dau)\b", phrase)
    )


def guide_question(phrase: str) -> bool:
    return bool(re.search(r"\b(cach|huong dan|o dau|lam sao|lam the nao|nhu the nao|quy trinh|cac buoc)\b", phrase))


def total(payload: dict) -> int:
    value = payload.get("meta", {}).get("total")
    if type(value) is not int or value < 0:
        raise AgentError(502, "IKIOT_INVALID_RESPONSE", "iKiot chưa trả tổng số bản ghi.")
    return value


def money(amount: Decimal) -> str:
    return f"{amount:,.0f}".replace(",", ".") + " đ"


def day(value: date) -> str:
    """Vietnamese date as people write it: 01/12/2026."""
    return value.strftime("%d/%m/%Y")


def span(first: date, last: date) -> str:
    return f"ngày {day(first)}" if first == last else f"từ {day(first)} đến {day(last)}"


def inline(scope: str) -> str:
    """Scope inside a sentence: "Toàn chuỗi" becomes "toàn chuỗi", place names keep their case."""
    return scope[:1].lower() + scope[1:] if scope.startswith("Toàn ") else scope


def month_range(year: int, month: int) -> tuple[date, date]:
    first = date(year, month, 1)
    following = date(year + month // 12, month % 12 + 1, 1)
    return first, following - timedelta(days=1)


def period(question: str, phrase: str, today: date | None = None) -> tuple[date, date] | None:
    """Read a reporting period from the question. Returns None when no period is stated."""
    today = today or datetime.now(ZoneInfo("Asia/Ho_Chi_Minh")).date()
    explicit = re.findall(r"\b\d{4}-\d{2}-\d{2}\b", question)
    try:
        if not explicit:
            explicit = [
                date(int(y) if y else today.year, int(m), int(d)).isoformat()
                for d, m, y in re.findall(r"\b(\d{1,2})/(\d{1,2})(?:/(\d{4}))?\b", question)
            ]
    except ValueError:
        return None
    if explicit:
        if len(explicit) > 2:
            return None
        try:
            first, last = date.fromisoformat(explicit[0]), date.fromisoformat(explicit[-1])
        except ValueError:
            return None
        return (first, last) if 0 <= (last - first).days <= 365 else None
    if "hom nay" in phrase:
        return today, today
    if "hom qua" in phrase:
        yesterday = today - timedelta(days=1)
        return yesterday, yesterday
    recent = re.search(r"\b(\d{1,3}) ngay (?:qua|gan day|gan nhat|vua qua|truoc)\b", phrase)
    if recent and 1 <= int(recent[1]) <= 366:
        return today - timedelta(days=int(recent[1]) - 1), today
    week = today - timedelta(days=today.weekday())
    if "tuan truoc" in phrase:
        return week - timedelta(days=7), week - timedelta(days=1)
    if "tuan nay" in phrase:
        return week, today
    if "thang truoc" in phrase:
        last_month = today.replace(day=1) - timedelta(days=1)
        return month_range(last_month.year, last_month.month)
    if "thang nay" in phrase:
        return today.replace(day=1), today
    named = re.search(r"\bthang (\d{1,2})(?: (?:nam )?(\d{4}))?\b", phrase)
    if named and 1 <= int(named[1]) <= 12:
        month = int(named[1])
        year = int(named[2]) if named[2] else today.year - (month > today.month)
        first, last = month_range(year, month)
        return (first, min(last, today)) if first <= today else None
    quarter_start = date(today.year, 3 * ((today.month - 1) // 3) + 1, 1)
    if "quy truoc" in phrase:
        previous_end = quarter_start - timedelta(days=1)
        return date(previous_end.year, previous_end.month - 2, 1), previous_end
    if "quy nay" in phrase:
        return quarter_start, today
    if "nam nay" in phrase:
        return date(today.year, 1, 1), today
    return None


async def load_places(api: Ikiot, actor: Actor) -> list[tuple[str, dict]]:
    """Active branches and warehouses visible to the session. A warehouse inside a branch is kept so
    "kho Quận 7" can be named; prefer_branch() picks the branch when a short name fits both."""
    places = []
    for resource, key in (("branches", "branchId"), ("warehouses", "warehouseId")):
        if f"{resource}.read" not in actor.permissions:
            continue
        page = 1
        while True:
            payload = await api.request("GET", resource, params={"limit": 100, "page": page})
            places.extend(
                (key, row) for row in payload["data"]
                if row.get("status") == "ACTIVE"
            )
            if page >= payload.get("meta", {}).get("totalPages", 1):
                break
            page += 1
    return places


def named_places(places: list[tuple[str, dict]], phrase: str) -> list[tuple[str, dict]]:
    padded = f" {phrase} "
    return [
        (key, place)
        for key, place in places
        if f" {normalize(place['name'])} " in padded
        or (len(place["code"]) > 4 and f" {normalize(place['code'])} " in padded)
    ]


def core_name(name: str) -> str:
    """"Chi nhánh Quận 7" -> "quan 7", so a question saying only "Quận 7" still finds the place."""
    return re.sub(r"^(chi nhanh|cua hang|kho hang|kho)\s+", "", normalize(name))


def prefer_branch(matches: list[tuple[str, dict]]) -> list[tuple[str, dict]]:
    """"Quận 7" can name both a branch and its warehouse; the branch covers the warehouse."""
    branches = [m for m in matches if m[0] == "branchId"]
    return branches if len(matches) > 1 and len(branches) == 1 else matches


def loose_places(places: list[tuple[str, dict]], phrase: str) -> list[tuple[str, dict]]:
    padded = f" {phrase} "
    return prefer_branch([
        (key, place) for key, place in places
        if len(core_name(place["name"])) >= 3 and f" {core_name(place['name'])} " in padded
    ])


async def location_filters(api: Ikiot, actor: Actor, request: Question, phrase: str):
    places = await load_places(api, actor)
    named = prefer_branch(named_places(places, phrase)) or loose_places(places, phrase)
    if len(named) > 1:
        raise AgentError(422, "LOCATION_AMBIGUOUS", "Hãy chọn một chi nhánh hoặc kho.")
    if named:
        key, place = named[0]
        return {key: place["id"]}, place["name"]
    if re.search(r"\b(toan chuoi|tat ca chi nhanh|tat ca cac kho)\b", phrase):
        return {}, "Toàn chuỗi"
    from .assortment import collapse, in_region, original_words, place_mention, region_names, region_of
    from .assortment import unknown

    region = region_of(phrase)
    if region:
        matches = collapse([(k, p) for k, p in places if in_region(p, region)])
        if len(matches) == 1:
            key, place = matches[0]
            return {key: place["id"]}, place["name"]
        if matches:
            raise AgentError(422, "LOCATION_AMBIGUOUS", f"{region_names[region][:1].upper()}{region_names[region][1:]} có "
                             f"{len(matches)} địa điểm: {', '.join(p['name'] for _, p in matches)}. Hãy chọn một.")
        raise unknown(region_names[region], places)
    mention = place_mention.search(phrase)
    if mention:
        raise unknown(original_words(request.question, mention.group("name")) or mention.group("name"), places)
    if re.search(r"\b(?:tai|o|cua|thuoc|cho) (?:chi nhanh|kho)\b", phrase) and not re.search(
        r"\b(chi nhanh|kho) nay\b", phrase
    ):
        raise AgentError(422, "LOCATION_UNKNOWN", "Chưa xác định được địa điểm được nhắc tới.")
    if request.locationId:
        for key, place in places:
            if place["id"] == str(request.locationId):
                return {key: place["id"]}, place["name"]
        raise AgentError(422, "LOCATION_UNKNOWN", "Chưa xác định được chi nhánh hoặc kho.")
    if re.search(r"\b(chi nhanh|kho) nay\b", phrase):
        raise AgentError(422, "LOCATION_UNKNOWN", "Hãy chọn chi nhánh hoặc kho cần xem.")
    return {}, "Toàn chuỗi"


async def report_amount(
    api: Ikiot, route: str, filters: dict, first: date, last: date, depth: int = 0,
) -> Decimal:
    """Revenue and gross profit are sums over the orders and refunds dated in the period, so a
    period NestJS rejects as too large can be split in two and the halves added up."""
    try:
        result = await api.request(
            "GET", route, params={**filters, "from": first.isoformat(), "to": last.isoformat()},
        )
    except AgentError as exc:
        if exc.code != "RESULT_TOO_LARGE" or first >= last or depth >= 5:
            raise
        middle = first + timedelta(days=(last - first).days // 2)
        halves = await asyncio.gather(
            report_amount(api, route, filters, first, middle, depth + 1),
            report_amount(api, route, filters, middle + timedelta(days=1), last, depth + 1),
        )
        return halves[0] + halves[1]
    data = result["data"]
    if route == "reports/profit":
        return Decimal(str(data["grossProfit"]))
    return sum((Decimal(str(row["revenue"])) for row in data), Decimal(0))


async def branch_follow_up(api: Ikiot, actor: Actor, request: Question, phrase: str, compare: bool) -> dict:
    actor.require("branches.read")
    rows = await list_rows(api, "branches", {"status": "ACTIVE"})
    visible = {row["id"]: row["name"] for row in rows}
    history = [item for item in request.businessHistory if str(item.branchId) in visible]
    named = [branch_id for branch_id, name in visible.items() if f" {normalize(name)} " in f" {phrase} "]
    if not history and not (compare and len(named) == 2):
        return insufficient("Hãy nêu chi nhánh và chỉ số bạn muốn hỏi tiếp hoặc so sánh.")

    if compare:
        recorded = list(dict.fromkeys(str(item.branchId) for item in reversed(history)))
        selected = named or list(reversed(recorded[:2]))
        if len(selected) != 2:
            return insufficient("Hãy chọn đúng hai chi nhánh cần so sánh.")
    else:
        previous = str(history[-1].branchId)
        selected = [branch_id for branch_id in visible if branch_id != previous]
        if len(selected) != 1:
            return insufficient("Có nhiều chi nhánh để chọn. Hãy cho biết tên chi nhánh muốn xem.")

    latest = history[-1] if history else None
    if "ton kho" in phrase:
        metric = "inventory"
    elif "doanh thu" in phrase or "doanh so" in phrase:
        metric = "revenue"
    elif "lai gop" in phrase or "loi nhuan" in phrase:
        metric = "profit"
    elif latest:
        metric = latest.metric
    else:
        return insufficient("Hãy nêu chỉ số cần so sánh, ví dụ tồn kho hoặc doanh thu theo kỳ.")

    if metric == "inventory":
        actor.require("inventory.read")
        title, href = "Dòng tồn kho theo sản phẩm và địa điểm", "/inventory/stock"
        dates = None
    else:
        dates = period(request.question, phrase)
        if dates is None and latest and latest.metric == metric and latest.fromDate and latest.toDate:
            dates = latest.fromDate, latest.toDate
        if dates is None or not 0 <= (dates[1] - dates[0]).days <= 365:
            return insufficient("Hãy nêu kỳ báo cáo cần so sánh.")
        if metric == "profit":
            actor.require("reports.profit", "data.profit.read")
            title, href, route = "Lãi gộp", "/reports/profit", "reports/profit"
        else:
            actor.require("dashboard.branch-performance")
            title, href, route = "Doanh thu", "/reports/revenue", "dashboard/branch-performance"

    async def value(branch: str) -> Decimal | int:
        if dates:
            return await report_amount(api, route, {"branchId": branch}, *dates)
        return total(await api.request("GET", "inventory", params={"branchId": branch, "limit": 1}))

    values = await asyncio.gather(*(value(branch) for branch in selected))
    shown = [money(item) if isinstance(item, Decimal) else f"{item:,}".replace(",", ".") for item in values]
    text = [f"{title}" + (f" {span(*dates)}" if dates else "") + ":",
            *(f"{visible[branch]}: {formatted}" for branch, formatted in zip(selected, shown, strict=True))]
    if compare:
        delta = abs(values[0] - values[1])
        gap = money(delta) if isinstance(delta, Decimal) else f"{delta:,}".replace(",", ".") + " dòng"
        text.append(f"{visible[selected[0 if values[0] > values[1] else 1]]} cao hơn {gap}." if delta else "Hai chi nhánh bằng nhau.")
    context = BusinessContext(metric=metric, branchId=selected[-1],
                              fromDate=dates[0] if dates else None, toDate=dates[1] if dates else None)
    return answer("\n".join(text), title, href, businessContext=context.model_dump(mode="json"),
                  branchValues=[{"branchId": branch, "value": str(item)}
                                for branch, item in zip(selected, values, strict=True)])


def forecast_question(phrase: str) -> bool:
    """"Hàng nào sẽ hết trong 7 ngày tới", "dự báo hết hàng tuần tới", "nguy cơ hết hàng"."""
    future = re.search(r"\b(ngay|tuan|thang) (toi|sau)\b|\b\d{1,2} (ngay|tuan)\b|\bngay mai\b", phrase)
    running_out = re.search(r"\b(het hang|sap het|se het|co the het)\b|\b(hang|san pham|mat hang) nao (bi )?het\b",
                            phrase)
    return bool(re.search(r"\b(nguy co het|du bao het|du bao hang|du bao ton)\b", phrase)
                or (future and running_out))


async def business_answer(api: Ikiot, actor: Actor, request: Question, phrase: str) -> dict | None:
    if re.search(r"\bngay mai\b", phrase) and re.search(r"\b(lam gi|viec gi|viec can xu ly|lich giao)\b", phrase):
        filters, scope = await location_filters(api, actor, request, phrase)
        return await tomorrow_schedule(api, actor, filters, scope)
    if re.search(r"\b(het hang|sap het|can nhap (them )?(nhung )?(gi|hang|mat hang|san pham))\b", phrase) and not re.search(
        r"\b(ngay toi|tuan toi|thang toi|ngay mai|\d{1,2} (ngay|tuan)|du bao|nguy co|vi sao|tai sao|lam sao|cach"
        r"|bao nhieu ngay)\b", phrase
    ):
        from .stock import shown, shown_for_count, stock_alerts, wants_count, wants_suggestion

        low = bool(re.search(r"\bsap het\b", phrase))
        suggest = wants_suggestion(phrase)
        level = "both" if (suggest and not low) or (low and re.search(r"\b(da|dang) het\b", phrase)) \
            else "low" if low else "out"
        filters, scope = await location_filters(api, actor, request, phrase)
        return await stock_alerts(api, actor, filters, scope, level, suggest=suggest,
                                  limit=shown_for_count if wants_count(phrase) else shown)
    if forecast_question(phrase):
        from .forecast import horizon, stock_forecast
        from .stock import wants_suggestion

        filters, scope = await location_filters(api, actor, request, phrase)
        return await stock_forecast(api, actor, filters, scope, horizon(phrase), suggest=wants_suggestion(phrase))
    from .stock import product_phrase, product_stock

    named = product_phrase(request.question)
    from .assortment import assortment, assortment_question, assortment_ranking, ranking_question

    from .assortment import place_list, place_list_question

    if place_list_question(phrase):
        return await place_list(api, actor, phrase)
    if ranking_question(phrase) and "inventory.read" in actor.permissions:
        return await assortment_ranking(api, actor, phrase)
    if re.search(r"\b(gia tri (hang )?ton( kho)?|tong gia tri hang ton|von (nam trong )?hang ton)\b", phrase) \
            and not re.search(r"\b(ngay|thang|tuan|nam|quy|hom qua|truoc|cuoi|dau|luc)\b", phrase) \
            and not re.search(r"\b(san pham|mat hang) nao\b", phrase):
        from .reports import business_report

        filters, scope = await location_filters(api, actor, request, phrase)
        return await business_report(api, actor, "inventory_value", filters, scope, None)
    if assortment_question(phrase) and "inventory.read" in actor.permissions:
        # Before the count rules below: "chi nhánh Quận 7 có bao nhiêu mặt hàng" is about products
        # at a place, not about how many branches there are.
        result = await assortment(api, actor, request, phrase, product=named)
        if result is not None:
            return result
    if named and "inventory.read" in actor.permissions:
        filters, scope = await location_filters(api, actor, request, phrase)
        return await product_stock(api, actor, filters, scope if filters else "", named)
    if re.search(r"(?<!the )\b(nao|cao nhat|thap nhat|nhieu nhat|it nhat|xep hang|top|lon nhat|nho nhat)\b", phrase) and re.search(
        r"\b(doanh thu|lai gop|loi nhuan|ban|chi nhanh|nhan vien|khach hang|san pham|mat hang|nha cung cap)\b", phrase
    ):
        # Rankings ("chi nhánh nào doanh thu cao nhất") are answered by the report tools; the rules
        # would return the chain total and look like an answer.
        return None
    if re.search(r"\bso sanh\b", phrase) and re.search(r"\bchi nhanh\b", phrase):
        return await branch_follow_up(api, actor, request, phrase, compare=True)
    if re.search(r"\bcon chi nhanh (kia|con lai|khac)\b", phrase):
        return await branch_follow_up(api, actor, request, phrase, compare=False)
    if re.search(r"\b(viec gi can xu ly|viec can xu ly|can xu ly viec gi)\b", phrase):
        filters, scope = await location_filters(api, actor, request, phrase)
        return await attention_overview(api, actor, filters, scope)
    if re.search(r"\b(so sanh|vi sao|tai sao|du bao|bien dong|ban chay)\b", phrase):
        return None

    from .records import RecordQueryArgs, has_conditions, query_records, simple_count

    is_count = bool(re.search(r"\b(bao nhieu|co may|tong so|dem)\b", phrase))
    if re.search(r"\b(bao nhieu|co may|tong so|dem|danh sach|liet ke)\b", phrase) and has_conditions(phrase):
        # Amount limits, statuses or open-ended dates: the rules below would ignore them and give a
        # confident wrong number, so the planner's record query answers instead.
        return None
    resource = simple_count(phrase)
    if resource and resource not in {"employees", "orders", "warehouses", "branches"}:
        from .records import resources as record_types
        supported = record_types[resource].locations
        filters, scope = await location_filters(api, actor, request, phrase) if supported else ({}, "")
        if any(key not in supported for key in filters):
            return None
        return await query_records(api, actor, RecordQueryArgs(resource=resource), filters, scope)
    if is_count and re.search(r"\bnhan vien\b", phrase):
        actor.require("users.read")
        filters, scope = await location_filters(api, actor, request, phrase)
        response = await api.request("GET", "users", params={**filters, "status": "ACTIVE", "limit": 1})
        return answer(f"{scope} có {total(response)} nhân viên đang hoạt động.", "Báo cáo nhân viên", "/reports/employees")

    if is_count and re.search(r"\bdon hang\b", phrase) and not re.search(r"\b(van don|giao that bai)\b", phrase):
        actor.require("orders.read")
        filters, scope = await location_filters(api, actor, request, phrase)
        dates = period(request.question, phrase)
        when = ""
        if dates:
            filters.update({"from": dates[0].isoformat(), "to": dates[1].isoformat()})
            when = f" {span(*dates)}"
        response = await api.request("GET", "orders", params={**filters, "limit": 1})
        return answer(f"{scope} có {total(response)} đơn hàng{when}.", "Đơn hàng", "/sales/orders")

    product_words = r"\b(mat hang|san pham|ma san pham|ma hang|sku|hang hoa|ton)\b"
    if is_count and re.search(r"\bkho\b", phrase) and not re.search(r"\b(ton kho|chuyen kho)\b", phrase) \
            and not re.search(product_words, phrase):
        actor.require("warehouses.read")
        filters, scope = await location_filters(api, actor, request, phrase)
        if "warehouseId" in filters:
            return insufficient("Hãy chọn một chi nhánh hoặc toàn chuỗi để đếm kho.")
        from .assortment import warehouse_count

        return await warehouse_count(api, actor, filters, scope)
    if re.search(r"\b(bao nhieu|co may|tong so|dem|danh sach)\b", phrase) and re.search(
        r"\bchi nhanh\b", phrase
    ) and not re.search(r"\b(ton kho|don hang|van don|giao hang|nhan vien|doanh thu|kho)\b", phrase) \
            and not re.search(product_words, phrase):
        actor.require("branches.read")
        response = await api.request("GET", "branches", params={"status": "ACTIVE", "limit": 1})
        return answer(f"Có {total(response)} chi nhánh đang hoạt động.", "Chi nhánh", "/account/configuration")

    route = permission = title = href = metric = ""
    date_required = False
    if re.search(r"\b(ton kho|kiem tra kho|check kho)\b", phrase):
        # The inventory API returns rows per SKU per location, and includes zero-quantity rows.
        if not re.fullmatch(
            r"(?:(?:hay|giup toi) )?(?:kiem tra|check|xem|tong quan)? ?(?:ton kho|kho)(?: (?:giup toi|giup minh|nhe|toan chuoi))*(?: (?:(?:tai|o|cua|cho) )?(?:chi nhanh|kho|cua hang) .+| (?:(?:tai|o) )?(?:mien bac|mien trung|mien nam|mien tay|tay nguyen))?",
            phrase,
        ):
            return None
        actor.require("inventory.read")
        from .assortment import assortment

        # "Tồn kho chi nhánh Quận 7": how many products are held there and how much, not the number
        # of inventory rows (one per product per warehouse, empty ones included).
        result = await assortment(api, actor, request, phrase)
        try:
            filters, _scope = await location_filters(api, actor, request, phrase) if result else ({}, "")
        except AgentError:
            filters = {}                   # a region with several places: no single branch to follow up on
        if result and "branchId" in filters:
            result["businessContext"] = BusinessContext(metric="inventory", branchId=filters["branchId"]).model_dump(
                mode="json")
        return result
    elif re.search(r"\b(?:bao nhieu|co may|tong so|dem)\b", phrase) and re.search(
        r"\b(?:giao that bai|van don that bai)\b", phrase
    ):
        # The public list uses creation date, which cannot answer when the delivery actually failed.
        if re.search(r"\b(hom nay|hom qua|tuan|thang|ngay)\b", phrase) or re.search(r"\d{4}-\d{2}-\d{2}", request.question):
            return None
        route, permission, title, href, metric = (
            "deliveries", "deliveries.read", "Giao hàng", "/fulfillment/deliveries", "vận đơn đang có trạng thái giao thất bại",
        )
    elif re.search(r"\b(loi nhuan|lai gop)\b", phrase):
        route, permission, title, href = "reports/profit", "reports.profit", "Báo cáo lãi gộp", "/reports/profit"
        actor.require("data.profit.read")
        date_required = True
    elif re.search(r"\b(doanh thu|doanh so)\b", phrase):
        route, permission, title, href = (
            "dashboard/branch-performance", "dashboard.branch-performance", "Báo cáo doanh thu", "/reports/revenue",
        )
        date_required = True
    else:
        return None

    actor.require(permission)
    filters, scope = await location_filters(api, actor, request, phrase)
    if date_required:
        dates = period(request.question, phrase)
        if dates is None:
            return insufficient("Hãy nêu kỳ báo cáo, ví dụ “hôm nay”, “tháng trước” hoặc “từ 01/12/2026 đến 07/12/2026”.")
        if "warehouseId" in filters:
            return insufficient("Hãy chọn chi nhánh bán hàng cần đối chiếu.")
        first, last = dates
        amount = await report_amount(api, route, filters, first, last)
        name = title.removeprefix("Báo cáo ")
        result = answer(f"{name[:1].upper() + name[1:]} của {inline(scope)} {span(first, last)} là {money(amount)}.",
                        title, href)
        if "branchId" in filters:
            metric = "profit" if route == "reports/profit" else "revenue"
            result["businessContext"] = BusinessContext(
                metric=metric, branchId=filters["branchId"], fromDate=first, toDate=last,
            ).model_dump(mode="json")
        return result
    if route == "deliveries":
        filters["status"] = "FAILED"
    response = await api.request("GET", route, params={**filters, "limit": 1})
    result = answer(f"{scope} có {total(response)} {metric}.", title, href)
    if route == "inventory" and "branchId" in filters:
        result["businessContext"] = BusinessContext(metric="inventory", branchId=filters["branchId"]).model_dump(mode="json")
    return result


class DeliveryActions:
    def __init__(self, store: Store, enabled: bool):
        self.store = store
        self.enabled = enabled

    def require(self, actor: Actor) -> None:
        actor.require("orders.read", "deliveries.read", "deliveries.assign")
        if not self.enabled:
            raise AgentError(503, "ACTION_DISABLED", "Phân công từ chat chưa được bật.")

    def owner(self, api: Ikiot, actor: Actor) -> tuple[str, str, str]:
        return actor.business_id, actor.id, hashlib.sha256(api.session_token.encode()).hexdigest()

    async def find(self, api: Ikiot, actor: Actor, code: str) -> tuple[dict, dict]:
        orders = (await api.request("GET", "orders", params={"code": code, "limit": 3}))["data"]
        orders = [
            row for row in orders
            if row["businessId"] == actor.business_id and row["code"].casefold() == code.casefold()
        ]
        if len(orders) != 1:
            raise AgentError(404, "ORDER_NOT_FOUND", "Chưa xác định được đúng đơn trong doanh nghiệp của bạn.")
        order = orders[0]
        delivery = (await api.request("GET", f"orders/{order['id']}/delivery"))["data"]
        if not delivery or delivery.get("status") != "FAILED" or not delivery.get("updatedAt"):
            raise AgentError(409, "DELIVERY_NOT_FAILED", "Đơn cần ở trạng thái giao thất bại để phân công lại.")
        if delivery["businessId"] != actor.business_id or delivery["orderId"] != order["id"]:
            raise AgentError(404, "DELIVERY_NOT_FOUND", "Không tìm thấy vận đơn.")
        return order, delivery

    async def employees(self, api: Ikiot, delivery_id: str) -> list[dict]:
        return (await api.request("GET", f"deliveries/{delivery_id}/shippers"))["data"]

    async def branch(self, api: Ikiot, order: dict) -> str:
        result = await api.request("GET", f"branches/{order['branchId']}")
        return result["data"]["name"]

    async def prepare(self, api: Ikiot, actor: Actor, request: Question) -> dict:
        self.require(actor)
        match = re.search(r"(?:đơn hàng|đơn|don hang|don)\s+([A-Za-z0-9][A-Za-z0-9_-]{2,49})\b", request.question, re.I)
        match = match or re.search(r"\b((?:ORD|POS|RAG)[_-][A-Za-z0-9_-]{1,46})\b", request.question, re.I)
        if not match:
            return insufficient("Nhập mã đơn cần giao lại, ví dụ “Phân công giao lại đơn ORD_123”.")
        order, delivery = await self.find(api, actor, match[1])
        if request.locationId and str(request.locationId) not in {order["branchId"], order["warehouseId"]}:
            return insufficient("Đơn thuộc địa điểm khác. Hãy chọn đúng địa điểm hoặc Toàn chuỗi.")
        employees = await self.employees(api, delivery["id"])
        if not employees:
            return insufficient("Chi nhánh chưa có nhân viên đủ quyền giao đơn.")
        previous = next((person["fullName"] for person in employees if person["id"] == delivery["assignedTo"]), None)
        return answer("Chọn nhân viên để xem trước việc phân công giao lại.", "Chi tiết đơn hàng",
                      f"/sales/orders/{order['id']}", reassignment={
                          "orderCode": order["code"], "branch": await self.branch(api, order),
                          "failureReason": delivery["failureReason"], "previousAssignee": previous,
                          "employees": employees,
                      })

    async def preview(self, api: Ikiot, actor: Actor, code: str, assigned_to: UUID) -> dict:
        self.require(actor)
        order, delivery = await self.find(api, actor, code)
        name = next((person["fullName"] for person in await self.employees(api, delivery["id"])
                     if person["id"] == str(assigned_to)), None)
        if name is None:
            raise AgentError(409, "SHIPPER_NOT_ELIGIBLE", "Nhân viên không đủ điều kiện giao đơn.")
        branch = await self.branch(api, order)
        proposal = await self.store.preview(
            self.owner(api, actor), order["id"], delivery["id"], assigned_to, delivery["updatedAt"]
        )
        return {"id": proposal["id"], "expiresAt": proposal["expires_at"],
                "branch": branch, "orderCode": order["code"], "employeeName": name}

    async def confirm(self, api: Ikiot, actor: Actor, proposal_id: UUID) -> dict:
        self.require(actor)
        row = await self.store.claim(proposal_id, self.owner(api, actor))
        if row["state"] == "confirmed":
            return {"confirmed": True}
        path = f"deliveries/{row['delivery_id']}"
        try:
            employee_id = str(row["employee_id"])
            employees = await self.employees(api, str(row["delivery_id"]))
            delivery = (await api.request("GET", path))["data"]
            if (
                delivery["businessId"] != actor.business_id
                or delivery["orderId"] != str(row["order_id"])
                or delivery["status"] != "FAILED"
                or delivery["updatedAt"] != row["expected_version"]
            ):
                raise AgentError(409, "PREVIEW_STALE", "Đơn đã thay đổi. Hãy xem lại trước khi phân công.")
            if not any(person["id"] == employee_id for person in employees):
                raise AgentError(409, "SHIPPER_NOT_ELIGIBLE", "Nhân viên không còn đủ điều kiện giao đơn.")
        except AgentError:
            await self.store.finish(proposal_id, "rejected")
            raise
        try:
            result = (await api.request("POST", f"{path}/assign", body={"assignedTo": employee_id}))["data"]
        except AgentError as exc:
            await self.store.finish(proposal_id, "uncertain" if exc.status >= 500 else "rejected")
            raise
        if result.get("assignedTo") != employee_id or result.get("status") != "ASSIGNED":
            await self.store.finish(proposal_id, "uncertain")
            raise AgentError(502, "ASSIGNMENT_UNCERTAIN", "Hãy kiểm tra kết quả trên màn hình giao hàng.")
        await self.store.finish(proposal_id, "confirmed")
        return {"confirmed": True}
