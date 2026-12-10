"""Count, total or list records of any kind through the NestJS list APIs.

Questions such as "có bao nhiêu nhà cung cấp" or "có bao nhiêu đơn trên 100.000 đ từ ngày
11/9/2026" are all the same shape: one record type, a few filters, one operation. This module
answers that shape for every list endpoint the backend exposes, instead of one rule per question.

Filters the API supports (status, period, branch or warehouse, keyword, type) are sent as query
parameters, so NestJS still applies the caller's permissions and data scope. Amount conditions
are not API filters, so the rows are sorted by the amount field and the boundary is found by
binary search over pages: counting orders above a threshold takes about log2(pages) requests,
not one request per page.
"""

import asyncio
import math
import re
from dataclasses import dataclass, field
from datetime import date, datetime
from decimal import Decimal, InvalidOperation
from typing import Literal
from zoneinfo import ZoneInfo

from pydantic import BaseModel, ConfigDict, Field, model_validator

from .contracts import AgentError, answer, insufficient
from .ikiot import Actor, Ikiot
from .operations import money, total

timezone = ZoneInfo("Asia/Ho_Chi_Minh")
page_size = 100
max_rows = 5000  # rows read for a total or a list; counting has no such limit

active = {"ACTIVE": "đang hoạt động", "INACTIVE": "ngừng hoạt động"}


@dataclass(frozen=True)
class Kind:
    param: str
    values: dict[str, str]


@dataclass(frozen=True)
class Resource:
    path: str
    permission: str
    noun: str
    title: str
    href: str
    keywords: tuple[str, ...]          # accent-free phrases that name this record type
    statuses: dict[str, str] = field(default_factory=dict)
    amount: str | None = None           # numeric field the rows can be sorted by
    amount_label: str = "tổng tiền"
    date_label: str | None = "ngày tạo"  # what the API's from/to filter applies to
    locations: tuple[str, ...] = ()
    kind: Kind | None = None
    extra: dict[str, str] = field(default_factory=dict)
    spent_params: bool = False          # customers: amount filter is minSpent/maxSpent on the server
    label_fields: tuple[str, ...] = ("code", "name")
    date_field: str | None = "createdAt"

    @property
    def defaults_active(self) -> bool:
        return set(self.statuses) >= {"ACTIVE", "INACTIVE"}


both = ("branchId", "warehouseId")
resources: dict[str, Resource] = {
    "orders": Resource(
        "orders", "orders.read", "đơn hàng", "Đơn hàng", "/sales/orders", ("don hang", "don ban"),
        {"DRAFT": "nháp", "CONFIRMED": "đã xác nhận", "PACKING": "đang đóng gói",
         "READY_TO_DELIVER": "chờ giao", "DELIVERING": "đang giao", "COMPLETED": "hoàn thành",
         "CANCELLED": "đã hủy"},
        amount="totalAmount", date_label="ngày đặt", locations=both, date_field="orderDate",
        kind=Kind("orderType", {"POS": "bán tại quầy", "PICKUP": "khách đến lấy", "DELIVERY": "giao hàng"}),
    ),
    "customers": Resource(
        "customers", "customers.read", "khách hàng", "Khách hàng", "/crm/customers", ("khach hang",),
        active, amount="totalSpent", amount_label="tổng chi tiêu", locations=both,
        extra={"excludeWalkIn": "true"}, spent_params=True, label_fields=("name", "code"),
    ),
    "suppliers": Resource(
        "suppliers", "suppliers.read", "nhà cung cấp", "Nhà cung cấp", "/exchange/suppliers",
        ("nha cung cap", "ncc"), active, label_fields=("name", "code"),
    ),
    "products": Resource(
        "products", "products.read", "sản phẩm", "Sản phẩm", "/products", ("san pham", "mat hang"),
        active, label_fields=("name", "code"),
    ),
    "combos": Resource("combos", "combos.read", "combo", "Combo", "/combos", ("combo",), active,
                       label_fields=("name", "code")),
    "categories": Resource("categories", "categories.read", "danh mục sản phẩm", "Danh mục", "/products",
                           ("danh muc",), active, label_fields=("name",)),
    "brands": Resource("brands", "brands.read", "thương hiệu", "Thương hiệu", "/products",
                       ("thuong hieu",), active, label_fields=("name",)),
    "purchases": Resource(
        "purchases", "purchases.read", "phiếu nhập hàng", "Nhập hàng", "/exchange/imports",
        ("phieu nhap", "don nhap", "don mua hang", "nhap hang"),
        {"DRAFT": "nháp", "CONFIRMED": "đã xác nhận", "IN_TRANSIT": "đang vận chuyển",
         "COMPLETED": "hoàn thành", "CANCELLED": "đã hủy"},
        amount="totalAmount", locations=both,
    ),
    "returns": Resource(
        "returns", "returns.read", "phiếu trả hàng", "Trả hàng", "/order-returns",
        ("phieu tra", "don tra", "tra hang"),
        {"DRAFT": "nháp", "CONFIRMED": "đã xác nhận", "RECEIVED": "đã nhận hàng",
         "PARTIALLY_REFUNDED": "hoàn tiền một phần", "REFUNDED": "đã hoàn tiền",
         "COMPLETED": "hoàn thành", "CANCELLED": "đã hủy"},
        amount="refundAmount", amount_label="tiền hoàn", locations=both,
    ),
    "deliveries": Resource(
        "deliveries", "deliveries.read", "vận đơn", "Giao hàng", "/fulfillment/deliveries",
        ("van don", "don giao"),
        {"PENDING": "chờ phân công", "ASSIGNED": "đã phân công", "DELIVERING": "đang giao",
         "DELIVERED": "đã giao", "FAILED": "giao thất bại", "CANCELLED": "đã hủy"},
        locations=both,
    ),
    "invoices": Resource(
        "invoices", "invoices.read", "hóa đơn", "Hóa đơn", "/sales/invoices", ("hoa don",),
        {"DRAFT": "nháp", "ISSUED": "đã phát hành", "CANCELLED": "đã hủy"},
        amount="totalAmount", locations=both,
        kind=Kind("paymentMethod", {"CASH": "tiền mặt", "BANK_TRANSFER": "chuyển khoản"}),
    ),
    "payments": Resource(
        "payments", "payments.read", "khoản thanh toán", "Thanh toán", "/sales/orders",
        ("khoan thanh toan", "giao dich thanh toan", "luot thanh toan"),
        {"PENDING": "đang chờ", "COMPLETED": "thành công", "FAILED": "thất bại", "CANCELLED": "đã hủy"},
        amount="amount", amount_label="số tiền", date_label="ngày thanh toán", locations=("branchId",),
        date_field="paymentDate",
        kind=Kind("method", {"CASH": "tiền mặt", "BANK_TRANSFER": "chuyển khoản", "CARD": "thẻ",
                             "E_WALLET": "ví điện tử", "OTHER": "khác"}),
    ),
    "cashbook": Resource(
        "cashbook", "cashbook.read", "phiếu thu chi", "Sổ quỹ", "/cashflow",
        ("phieu thu", "phieu chi", "thu chi", "so quy"),
        {"DRAFT": "nháp", "POSTED": "đã ghi sổ", "CANCELLED": "đã hủy"},
        amount="amount", amount_label="số tiền", date_label="ngày phát sinh", locations=("branchId",),
        date_field="occurredAt", kind=Kind("type", {"INCOME": "phiếu thu", "EXPENSE": "phiếu chi"}),
    ),
    "promotions": Resource(
        "promotions", "promotions.read", "chương trình khuyến mãi", "Khuyến mãi", "/promotions",
        ("khuyen mai", "chuong trinh giam gia"), {}, locations=("branchId",),
        kind=Kind("state", {"RUNNING": "đang chạy", "UPCOMING": "sắp diễn ra", "EXPIRED": "đã hết hạn",
                            "INACTIVE": "đã tắt"}),
        label_fields=("name", "code"),
    ),
    "stock_transfers": Resource(
        "stock-transfers", "stock-transfers.read", "phiếu chuyển kho", "Chuyển kho", "/exchange/exports",
        ("phieu chuyen kho", "chuyen kho"),
        {"DRAFT": "nháp", "PREPARING": "đang chuẩn bị", "CONFIRMED": "đã xác nhận",
         "IN_TRANSIT": "đang vận chuyển", "RECEIVED": "đã nhận", "CANCELLED": "đã hủy"},
        locations=both,
    ),
    "stock_adjustments": Resource(
        "stock-adjustments", "stock-adjustments.read", "phiếu kiểm kho", "Kiểm kho", "/exchange/adjustments",
        ("phieu kiem kho", "kiem kho", "dieu chinh kho"),
        {"DRAFT": "nháp", "CONFIRMED": "đã xác nhận", "POSTED": "đã ghi sổ", "CANCELLED": "đã hủy"},
        locations=both,
    ),
    "employees": Resource(
        "users", "users.read", "tài khoản nhân viên", "Nhân viên", "/staffs", ("nhan vien",),
        {**active, "LOCKED": "bị khóa"}, locations=both, label_fields=("fullName", "username"),
    ),
    "roles": Resource("roles", "roles.read", "vai trò", "Vai trò", "/staffs/roles", ("vai tro",), active,
                      label_fields=("name", "code")),
    "branches": Resource("branches", "branches.read", "chi nhánh", "Chi nhánh", "/account/configuration",
                         ("chi nhanh",), active, label_fields=("name", "code")),
    "warehouses": Resource("warehouses", "warehouses.read", "kho", "Kho", "/account/configuration",
                           ("kho hang",), active, locations=("branchId",), label_fields=("name", "code")),
    "cash_settlements": Resource(
        "cash-settlements", "cash-settlements.read", "phiên chốt két", "Chốt két", "/cash-drawers/today",
        ("chot ket", "phien ket"), {"OPEN": "đang mở", "CLOSED": "đã chốt"}, locations=("branchId",),
    ),
}


class RecordQueryArgs(BaseModel):
    model_config = ConfigDict(extra="forbid")
    resource: Literal[tuple(resources)]  # type: ignore[valid-type]
    operation: Literal["count", "sum", "list"] = "count"
    status: str | None = Field(default=None, max_length=40)
    kind: str | None = Field(default=None, max_length=40)
    from_date: date | None = None
    to_date: date | None = None
    location: str | None = Field(default=None, max_length=120)
    min_amount: Decimal | None = Field(default=None, ge=0)
    min_inclusive: bool = True
    max_amount: Decimal | None = Field(default=None, ge=0)
    max_inclusive: bool = True
    keyword: str | None = Field(default=None, max_length=100)
    limit: int = Field(default=10, ge=1, le=50)
    order: Literal["newest", "largest", "smallest"] = "newest"

    @model_validator(mode="after")
    def consistent(self):
        if self.from_date and self.to_date and self.from_date > self.to_date:
            raise ValueError("from_date must precede to_date")
        if self.min_amount is not None and self.max_amount is not None and self.min_amount > self.max_amount:
            raise ValueError("min_amount must not exceed max_amount")
        return self

    @property
    def has_amount(self) -> bool:
        return self.min_amount is not None or self.max_amount is not None


def amount_of(row: dict, name: str) -> Decimal:
    try:
        return Decimal(str(row.get(name) if row.get(name) is not None else 0))
    except InvalidOperation as exc:
        raise AgentError(502, "IKIOT_INVALID_RESPONSE", "Số tiền trong dữ liệu iKiot chưa hợp lệ.") from exc


def count_text(n: int) -> str:
    return f"{n:,}".replace(",", ".")


def day(value: date) -> str:
    return value.strftime("%d/%m/%Y")


def conditions(resource: Resource, args: RecordQueryArgs, dates: tuple[date | None, date | None]) -> list[str]:
    parts = []
    if args.status:
        parts.append(resource.statuses[args.status])
    elif resource.defaults_active:
        parts.append("đang hoạt động")
    if args.kind and resource.kind:
        parts.append(resource.kind.values[args.kind])
    start, end = dates
    if start or end:
        label = resource.date_label or "ngày"
        if start and end:
            parts.append(f"{label} từ {day(start)} đến {day(end)}")
        elif start:
            parts.append(f"{label} từ {day(start)} đến nay")
        else:
            parts.append(f"{label} đến {day(end)}")
    if args.min_amount is not None and args.max_amount is not None:
        parts.append(f"{resource.amount_label} từ {money(args.min_amount)} đến {money(args.max_amount)}")
    elif args.min_amount is not None:
        word = "từ" if args.min_inclusive else "trên"
        tail = " trở lên" if args.min_inclusive else ""
        parts.append(f"{resource.amount_label} {word} {money(args.min_amount)}{tail}")
    elif args.max_amount is not None:
        word = "tối đa" if args.max_inclusive else "dưới"
        parts.append(f"{resource.amount_label} {word} {money(args.max_amount)}")
    if args.keyword:
        parts.append(f"khớp “{args.keyword}”")
    return parts


class Pages:
    """Pages of one sorted listing, fetched at most once each."""

    def __init__(self, api: Ikiot, path: str, params: dict):
        self.api, self.path, self.params = api, path, params
        self.cache: dict[int, list[dict]] = {}

    async def get(self, page: int) -> list[dict]:
        if page not in self.cache:
            payload = await self.api.request("GET", self.path, params={**self.params, "page": page,
                                                                          "limit": page_size})
            self.cache[page] = list(payload["data"])
        return self.cache[page]

    async def rows(self, start: int, stop: int) -> list[dict]:
        """Rows at 0-based positions [start, stop)."""
        if stop <= start:
            return []
        first, last = start // page_size + 1, (stop - 1) // page_size + 1
        numbers = list(range(first, last + 1))
        for batch in range(0, len(numbers), 8):  # at most eight requests in flight
            await asyncio.gather(*(self.get(p) for p in numbers[batch:batch + 8]))
        flat = [row for p in numbers for row in self.cache[p]]
        offset = (first - 1) * page_size
        return flat[start - offset: stop - offset]


async def first_index(pages: Pages, n: int, field_name: str, predicate) -> int:
    """First 0-based position whose value satisfies ``predicate`` in an ascending listing of ``n`` rows
    (``n`` when none does). The predicate must be False then True along the order."""
    lo, hi, found = 1, math.ceil(n / page_size), None
    while lo <= hi:
        mid = (lo + hi) // 2
        rows = await pages.get(mid)
        if not rows:
            hi = mid - 1
            continue
        if predicate(amount_of(rows[-1], field_name)):
            found, hi = mid, mid - 1
        else:
            lo = mid + 1
    if found is None:
        return n
    rows = await pages.get(found)
    inside = next(i for i, row in enumerate(rows) if predicate(amount_of(row, field_name)))
    return (found - 1) * page_size + inside


def describe(resource: Resource, row: dict) -> str:
    label = next((str(row[f]) for f in resource.label_fields if row.get(f)), str(row.get("id", "")))
    extras = []
    if resource.amount and row.get(resource.amount) is not None and not resource.spent_params:
        extras.append(money(amount_of(row, resource.amount)))
    if resource.date_field and row.get(resource.date_field):
        try:
            moment = datetime.fromisoformat(str(row[resource.date_field]).replace("Z", "+00:00"))
            extras.append(day(moment.astimezone(timezone).date()))
        except ValueError:
            pass
    if row.get("status") in resource.statuses:
        extras.append(resource.statuses[row["status"]])
    return f"- {label}" + (f" ({', '.join(extras)})" if extras else "")


async def query_records(api: Ikiot, actor: Actor, args: RecordQueryArgs, filters: dict, scope: str) -> dict:
    resource = resources[args.resource]
    actor.require(resource.permission)
    if args.status and args.status not in resource.statuses:
        allowed = ", ".join(f"{v} ({k})" for k, v in resource.statuses.items()) or "không lọc được theo trạng thái"
        return insufficient(f"Trạng thái hợp lệ cho {resource.noun}: {allowed}.")
    if args.kind and (not resource.kind or args.kind not in resource.kind.values):
        return insufficient(f"Chưa lọc được {resource.noun} theo loại này.")
    if args.has_amount and not resource.amount:
        return insufficient(f"{resource.title} không có số tiền để lọc. Hãy bỏ điều kiện số tiền.")
    if args.operation == "sum" and (not resource.amount or resource.spent_params):
        return insufficient(f"Chưa cộng được số tiền của {resource.noun}. Hãy hỏi số lượng hoặc danh sách.")
    unsupported = [key for key in filters if key not in resource.locations]
    if unsupported:
        return insufficient(f"Danh sách {resource.noun} chưa lọc được theo địa điểm này.")
    if (args.from_date or args.to_date) and not resource.date_label:
        return insufficient(f"Danh sách {resource.noun} chưa lọc được theo ngày.")

    today = datetime.now(timezone).date()
    start = args.from_date
    end = args.to_date or (today if start else None)
    params: dict = {**resource.extra, **filters}
    if args.status:
        params["status"] = args.status
    if args.kind and resource.kind:
        params[resource.kind.param] = args.kind
    if start:
        params["from"] = start.isoformat()
    if end:
        params["to"] = end.isoformat()
    if args.keyword:
        params["keyword"] = args.keyword

    if resource.spent_params and args.has_amount:
        # Customer spending is computed by NestJS; its filter is inclusive on both ends, in whole đồng.
        if args.min_amount is not None:
            low = args.min_amount if args.min_inclusive else math.floor(args.min_amount) + 1
            params["minSpent"] = str(math.ceil(low))
        if args.max_amount is not None:
            high = args.max_amount if args.max_inclusive else math.ceil(args.max_amount) - 1
            params["maxSpent"] = str(math.floor(high))

    head = f"{scope}: " if scope else ""
    tail = conditions(resource, args, (start, end))
    described = f"{resource.noun}" + (f" ({'; '.join(tail)})" if tail else "")
    listing = await api.request("GET", resource.path, params={**params, "page": 1, "limit": 1})
    n = total(listing)

    by_amount_order = args.operation == "list" and args.order != "newest" and resource.amount \
        and not resource.spent_params
    sorted_by_amount = (args.has_amount or by_amount_order) and not resource.spent_params
    if sorted_by_amount:
        pages = Pages(api, resource.path, {**params, "sort": resource.amount, "direction": "asc"})
        low = 0
        if args.min_amount is not None:
            threshold, inclusive = args.min_amount, args.min_inclusive
            low = await first_index(pages, n, resource.amount,
                                    lambda v: v >= threshold if inclusive else v > threshold)
        high = n
        if args.max_amount is not None:
            threshold, inclusive = args.max_amount, args.max_inclusive
            high = await first_index(pages, n, resource.amount,
                                     lambda v: v > threshold if inclusive else v >= threshold)
        count = max(0, high - low)
    else:
        pages = None
        low, high, count = 0, n, n

    source = (resource.title, resource.href)
    if args.operation == "count" or count == 0:
        return answer(f"{head}Có {count_text(count)} {described}.", *source)

    if args.operation == "sum":
        if count > max_rows:
            return insufficient(f"Có {count_text(count)} {resource.noun}, quá nhiều để cộng trong chat. "
                                "Hãy thu hẹp kỳ hoặc xem báo cáo trên iKiot.")
        if pages is None:
            pages = Pages(api, resource.path, {**params, "sort": resource.amount, "direction": "asc"})
        rows = await pages.rows(low, high)
        amount = sum((amount_of(row, resource.amount) for row in rows), Decimal(0))
        return answer(f"{head}{count_text(count)} {described}, tổng {resource.amount_label} {money(amount)}.",
                      *source)

    # list: by amount when asked or when an amount limit is involved, otherwise the newest.
    size = min(args.limit, count)
    if pages is not None and args.order == "smallest":
        rows = await pages.rows(low, min(high, low + size))
        order = f"{size} {resource.noun} có {resource.amount_label} nhỏ nhất"
    elif pages is not None:
        rows = list(reversed(await pages.rows(max(low, high - size), high)))
        order = f"{size} {resource.noun} có {resource.amount_label} lớn nhất"
    else:
        payload = await api.request("GET", resource.path, params={**params, "page": 1, "limit": size})
        rows = list(payload["data"])
        order = (f"Danh sách {size} {resource.noun}" if size == count
                 else f"{size} {resource.noun} mới nhất")
    lines = [f"{head}Có {count_text(count)} {described}. {order[0].upper() + order[1:]}:"]
    lines += [describe(resource, row) for row in rows[:size]]
    if count > size:
        lines.append(f"… còn {count_text(count - size)} {resource.noun} khác, xem đủ trên màn hình {resource.title}.")
    return answer("\n".join(lines), *source)


# ---------------------------------------------------------------- routing helpers

condition_patterns = (
    r"\b(tren|duoi|lon hon|nho hon|it nhat|toi thieu|toi da|vuot|cao hon|thap hon|hon)\b[^?]*\d",
    r"\d[\d.,]*\s*(k|nghin|ngan|tr|trieu|d|dong|vnd)\b",
    r"\b(tu|ke tu|sau) ngay\b(?!.*\bden\b)",
    r"\btu \d{1,2}/\d{1,2}(/\d{2,4})?\b(?!.*\bden\b)",
    (r"\b(da huy|bi huy|hoan thanh|dang giao|chua giao|da giao|that bai|cho xac nhan|da xac nhan|"
     r"dang dong goi|ngung|bi khoa|het han|sap dien ra|dang chay|tien mat|chuyen khoan|phieu thu|phieu chi|"
     r"tai quay|giao hang)\b"),
    r"\b(nhieu nhat|lon nhat|cao nhat|top|tong tien|tong gia tri|danh sach|liet ke)\b",
)


def has_conditions(phrase: str) -> bool:
    """True when a count question carries filters that the simple rules would silently ignore."""
    return any(re.search(pattern, phrase) for pattern in condition_patterns)


def detect(phrase: str) -> str | None:
    """Record type named in an accent-free question, longest phrase first."""
    matches = [(len(k), key) for key, r in resources.items() for k in r.keywords
               if re.search(rf"\b{re.escape(k)}\b", phrase)]
    return max(matches)[1] if matches else None


plain_count = re.compile(
    r"(?:cho (?:toi|minh) (?:hoi|biet) )?(?:hien (?:tai|nay) )?"
    r"(?:(?:he thong|chuoi|cua hang|doanh nghiep|ben minh|minh|toi) )?(?:dang co |hien co |co )?"
    r"(?:bao nhieu|may|tong so) (?P<noun>[a-z ]+?)"
    r"(?: (?:dang hoat dong|hien co|tat ca|trong he thong|toan chuoi|hien tai))?"
    r"(?: (?:vay|a|nhi|the|nhe|ha))?"
)


def simple_count(phrase: str) -> str | None:
    """Record type for plain questions like "có bao nhiêu nhà cung cấp", answered without the LLM."""
    match = plain_count.fullmatch(phrase.strip(" ?"))
    if not match:
        return None
    noun = match["noun"].strip()
    return next((key for key, r in resources.items() if noun in r.keywords), None)
