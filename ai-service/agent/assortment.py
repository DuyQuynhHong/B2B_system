"""How many products a place holds: "chi nhánh Quận 7 đang có bao nhiêu mặt hàng",
"kho miền Trung có bao nhiêu mã sản phẩm", "tổng tồn ở kho Quận 1 là bao nhiêu".

A product counts once per question, however many warehouses hold it:

* in stock ("còn hàng") when quantity - reserved > 0 in at least one warehouse of the place;
* held for orders when the stock left is all reserved;
* out ("đã hết") when the place has an inventory line for it but nothing left.

Counts use active products by default. Inactive products enter the scope only on request.
Damaged-goods warehouses are not counted: their stock cannot be sold.

Places are read from the question: a branch or warehouse name ("Quận 7", "Kho Q1"), its code, or a
region ("miền Bắc", "miền Trung", "miền Nam") matched against the names and addresses of the
places. A name that matches nothing is reported back with the places that exist, instead of
answering for the whole chain as if no place had been named.
"""

import asyncio
import re
from collections import defaultdict
from decimal import Decimal

from . import trace
from .contracts import AgentError, Question, answer, normalize
from .ikiot import Actor, Ikiot
from .overview import list_rows
from .stock import amount_text, qty

count_words = re.compile(r"\b(bao nhieu|co may|may|tong so|tong cong|dem|so luong|tong)\b")
product_nouns = re.compile(
    r"\b(mat hang|san pham|ma san pham|ma hang|ma sp|sku|loai hang|hang hoa|mau hang|loai san pham)\b"
)
quantity_nouns = re.compile(r"\b(tong ton|tong so luong ton|so luong ton|ton bao nhieu|con bao nhieu hang"
                            r"|bao nhieu hang|tong (so )?hang)\b")
not_assortment = re.compile(
    r"\b(doanh thu|doanh so|lai gop|loi nhuan|ban chay|ban duoc|ban ra|da ban|nhap ve|nhap hang|don hang"
    r"|het hang|sap het|du bao|nao|top|xep hang|gia tri|tien|khach|nha cung cap|chuyen kho|tra hang|danh muc"
    r"|thuong hieu|combo|don ban)\b|\bdon\b(?! vi)"
)
stock_words = re.compile(r"\b(ton|con hang|dang co|hien co|co san|trong kho|o kho|tai kho|dang giu|chua)\b")
inactive_words = re.compile(r"\b(ngung (kinh doanh|ban|hoat dong)|khong con (kinh doanh|ban)|inactive)\b")
active_words = re.compile(r"\b(dang kinh doanh|dang ban|dang hoat dong|active)\b")
include_words = re.compile(r"\b(ke ca|bao gom|tinh ca|tinh luon|gom ca|ca hang)\b")


async def assortment_products(api: Ikiot, actor: Actor, phrase: str) -> tuple[set[str] | None, str]:
    inactive = inactive_words.search(phrase)
    if inactive and (include_words.search(phrase) or active_words.search(phrase)):
        return None, "Tính cả mã đang kinh doanh và đã ngừng kinh doanh."

    actor.require("products.read")
    status = "INACTIVE" if inactive else "ACTIVE"
    products = await list_rows(api, "products", {"status": status, "sort": "id", "direction": "asc"})
    label = "đã ngừng kinh doanh" if inactive else "đang kinh doanh"
    return {str(p["id"]) for p in products if p.get("status") == status}, f"Chỉ tính mã {label}."

regions = {
    "mien bac": ["ha noi", "hai phong", "quang ninh", "bac ninh", "hai duong", "hung yen", "thai binh", "nam dinh",
                 "ninh binh", "ha nam", "vinh phuc", "phu tho", "thai nguyen", "bac giang", "lang son", "cao bang",
                 "ha giang", "tuyen quang", "yen bai", "lao cai", "son la", "dien bien", "lai chau", "hoa binh",
                 "bac kan", "cau giay", "dong da", "hoan kiem", "long bien", "ha dong", "mien bac"],
    "mien trung": ["thanh hoa", "nghe an", "ha tinh", "quang binh", "quang tri", "thua thien hue", "hue", "da nang",
                   "quang nam", "hoi an", "quang ngai", "binh dinh", "quy nhon", "phu yen", "khanh hoa", "nha trang",
                   "ninh thuan", "binh thuan", "phan thiet", "kon tum", "gia lai", "pleiku", "dak lak", "dak nong",
                   "buon ma thuot", "lam dong", "da lat", "mien trung", "tay nguyen"],
    "mien nam": ["ho chi minh", "hcm", "sai gon", "tp hcm", "thu duc", "tan binh", "binh thanh", "go vap", "phu nhuan",
                 "tan phu", "binh tan", "binh chanh", "hoc mon", "cu chi", "nha be", "can gio", "quan \\d+",
                 "binh duong", "thu dau mot", "di an", "dong nai", "bien hoa", "ba ria", "vung tau", "long an",
                 "tien giang", "my tho", "ben tre", "can tho", "vinh long", "tra vinh", "an giang", "kien giang",
                 "phu quoc", "dong thap", "hau giang", "soc trang", "bac lieu", "ca mau", "tay ninh", "binh phuoc",
                 "mien nam"],
}
regions["mien tay"] = ["long an", "tien giang", "ben tre", "can tho", "vinh long", "tra vinh", "an giang",
                       "kien giang", "phu quoc", "dong thap", "hau giang", "soc trang", "bac lieu", "ca mau", "mien tay"]
regions["tay nguyen"] = ["kon tum", "gia lai", "pleiku", "dak lak", "dak nong", "buon ma thuot", "lam dong", "da lat",
                         "tay nguyen"]
region_names = {"mien bac": "miền Bắc", "mien trung": "miền Trung", "mien nam": "miền Nam", "mien tay": "miền Tây",
                "tay nguyen": "Tây Nguyên"}

# Words that may follow "chi nhánh"/"kho" without naming a place ("kho nào", "chi nhánh đang có").
not_a_name = (
    "dang|co|con|nao|nay|nhe|hang|hien|la|bao|toan|tat|cac|khac|kia|va|thi|duoc|se|da|ban|cua|o|tai|nhieu|it"
    "|lon|nho|chinh|tong|minh|toi|em|anh|chi|ma|ve|de|cho|trong|tren|duoi|so|phu|cung|hoat|chua|khong"
    "|ko|gi|moi|cu|rieng|chung|lien|truc|ton|nhap|xuat|ao|hong|loi|tam"
)
place_mention = re.compile(
    r"(?:\b(?:chi nhanh|cua hang)|(?<!ton )(?<!chuyen )(?<!nhap )(?<!xuat )(?<!kiem )(?<!so )(?<!thu )\b(?:kho hang|kho)) "
    rf"(?!(?:{not_a_name})\b)(?P<name>[a-z0-9]+(?: [a-z0-9]+)?)"
)


def assortment_question(phrase: str) -> bool:
    """A count of products (or of stock) held somewhere, not a catalogue, sales or ranking question."""
    if not_assortment.search(phrase):
        return False
    return bool((count_words.search(phrase) and product_nouns.search(phrase)) or quantity_nouns.search(phrase))


async def all_places(api: Ikiot, actor: Actor) -> list[tuple[str, dict]]:
    """Active branches and the active stand-alone warehouses (NestJS lists a branch's own warehouse with the branch)."""
    places: list[tuple[str, dict]] = []
    if "branches.read" in actor.permissions:
        places += [("branchId", row) for row in await list_rows(api, "branches", {"status": "ACTIVE"})]
    if "warehouses.read" in actor.permissions:
        places += [("warehouseId", row) for row in await list_rows(api, "warehouses", {"status": "ACTIVE"})]
    return [(key, row) for key, row in places if row.get("status", "ACTIVE") == "ACTIVE"]


def region_of(phrase: str) -> str | None:
    found = re.search(r"\b(mien bac|mien trung|mien nam|mien tay|tay nguyen)\b", phrase)
    return found.group(1) if found else None


def in_region(place: dict, region: str) -> bool:
    text = f" {normalize(' '.join(str(place.get(k) or '') for k in ('name', 'address', 'code')))} "
    return any(re.search(rf" {word} ", text) for word in regions[region])


def collapse(matches: list[tuple[str, dict]]) -> list[tuple[str, dict]]:
    """A branch already covers its own warehouses."""
    branches = {place["id"] for key, place in matches if key == "branchId"}
    return [(key, place) for key, place in matches if key == "branchId" or place.get("branchId") not in branches]


def unknown(name: str, places: list[tuple[str, dict]]) -> AgentError:
    names = [place["name"] for key, place in places if key == "branchId" or not place.get("branchId")]
    listed = ", ".join(names[:8]) + (", …" if len(names) > 8 else "")
    return AgentError(422, "LOCATION_UNKNOWN",
                      f"Chưa tìm thấy chi nhánh hoặc kho “{name}”." + (f" Hiện có: {listed}." if listed else ""))


async def find_places(api: Ikiot, actor: Actor, request: Question, phrase: str
                      ) -> tuple[list[tuple[str, dict]], str]:
    """The places a question is about, and how to name them in the answer. [] means the whole chain."""
    from .operations import core_name, loose_places, named_places, prefer_branch

    places = await all_places(api, actor)
    named = prefer_branch(named_places(places, phrase)) or loose_places(places, phrase)
    if not named:
        # "Quận 7" also matches "Chi nhánh Quận 7" and "Kho Quận 7"; keep only whole-word hits.
        named = prefer_branch([(k, p) for k, p in places
                               if len(core_name(p["name"])) >= 3 and f" {core_name(p['name'])} " in f" {phrase} "])
    if named:
        named = collapse(named)
        label = named[0][1]["name"] if len(named) == 1 else ", ".join(p["name"] for _, p in named)
        return named, label
    region = region_of(phrase)
    if region:
        matches = collapse([(k, p) for k, p in places if in_region(p, region)])
        if not matches:
            raise unknown(region_names[region], places)
        return matches, f"Các địa điểm ở {region_names[region]} ({', '.join(p['name'] for _, p in matches)})"
    mention = place_mention.search(phrase)
    if mention and not re.search(r"\b(toan chuoi|tat ca)\b", phrase):
        raise unknown(original_words(request.question, mention.group("name")) or mention.group("name"), places)
    if request.locationId:
        for key, place in places:
            if place["id"] == str(request.locationId):
                return [(key, place)], place["name"]
    return [], "Toàn chuỗi"


def original_words(question: str, normalized: str) -> str:
    """The words of ``question`` that normalize to ``normalized``, with their diacritics."""
    words = question.split()
    target = normalized.split()
    tokens = [normalize(w) for w in words]
    for start in range(len(tokens)):
        joined, end = [], start
        while end < len(tokens) and len(" ".join(joined).split()) < len(target):
            joined.append(tokens[end])
            end += 1
        if " ".join(joined).split() == target:
            return " ".join(w.strip(".,;:!?\"'“”()") for w in words[start:end])
    return ""


async def damaged_warehouses(api: Ikiot, actor: Actor, places: list[tuple[str, dict]]) -> set[str]:
    """Ids of damaged-goods warehouses: their stock cannot be sold, so it is not counted."""
    rows = [p for _, p in await all_places(api, actor)] + [p for _, p in places]
    damaged = {str(r["id"]) for r in rows if r.get("isDamagedWarehouse")}
    damaged |= {str(r["defaultDamagedWarehouseId"]) for r in rows if r.get("defaultDamagedWarehouseId")}
    return damaged


async def inventory_rows(api: Ikiot, places: list[tuple[str, dict]]) -> list[dict]:
    """Inventory lines of the places. A branch keeps its stock in the warehouse that shares its id,
    and NestJS filters by branchId to include it; a stand-alone warehouse is read by warehouseId."""
    filters = [{key: place["id"]} for key, place in places] or [{}]
    rows: dict[str, dict] = {}
    for start in range(0, len(filters), 6):
        # Inventory import batches can share createdAt; a unique sort keeps pages stable.
        batch = await asyncio.gather(*(
            list_rows(api, "inventory", {**f, "sort": "id", "direction": "asc"})
            for f in filters[start:start + 6]
        ))
        for part in batch:
            rows.update({str(row.get("id")): row for row in part})
    return list(rows.values())


def noun_of(phrase: str) -> str:
    for pattern, noun in ((r"\bma san pham\b|\bma sp\b", "mã sản phẩm"), (r"\bma hang\b", "mã hàng"),
                          (r"\bsku\b", "SKU"), (r"\bsan pham\b", "sản phẩm"), (r"\bloai hang\b", "loại hàng")):
        if re.search(pattern, phrase):
            return noun
    return "mặt hàng"


async def assortment(api: Ikiot, actor: Actor, request: Question, phrase: str,
                     product: str | None = None) -> dict | None:
    actor.require("inventory.read")
    places, label = await find_places(api, actor, request, phrase)
    explicit_status = inactive_words.search(phrase) or active_words.search(phrase)
    if not places and product and not explicit_status:
        return None                        # "sữa tươi còn bao nhiêu hàng": one product, not a place
    if not places and not explicit_status and not stock_words.search(phrase) and not quantity_nouns.search(phrase):
        return None                        # "có bao nhiêu sản phẩm": the catalogue count answers it
    product_ids, product_scope = await assortment_products(api, actor, phrase)
    damaged_ids = await damaged_warehouses(api, actor, places)
    all_rows = await inventory_rows(api, places)
    undamaged = [row for row in all_rows if str(row.get("warehouseId")) not in damaged_ids]
    rows = [row for row in undamaged if product_ids is None or str(row.get("productId")) in product_ids]
    warehouses = {str(row.get("warehouseId")) for row in rows}
    trace.note("Đếm mặt hàng theo địa điểm", f"{label} — {len(warehouses)} kho có dòng tồn")
    quantity: dict[str, Decimal] = defaultdict(Decimal)
    reserved: dict[str, Decimal] = defaultdict(Decimal)
    for row in rows:
        product = str(row.get("productId"))
        quantity[product] += qty(row.get("quantity"))
        reserved[product] += qty(row.get("reservedQuantity"))
    in_stock = [p for p in quantity if quantity[p] - reserved[p] > 0]
    held = [p for p in quantity if quantity[p] > 0 >= quantity[p] - reserved[p]]
    out = [p for p in quantity if quantity[p] <= 0]
    noun = noun_of(phrase)
    total_qty = sum((quantity[p] for p in quantity if quantity[p] > 0), Decimal(0))
    total_reserved = sum((reserved[p] for p in quantity), Decimal(0))

    subject = label if label != "Toàn chuỗi" else "Toàn chuỗi"
    if quantity_nouns.search(phrase) and not product_nouns.search(phrase):
        head = f"{subject} đang tồn tổng {amount_text(total_qty)} đơn vị hàng, thuộc {len(in_stock) + len(held)} {noun}."
    else:
        head = f"{subject} đang có {len(in_stock)} {noun} còn hàng (tổng tồn {amount_text(total_qty)} đơn vị)."
    lines = [head]
    if total_reserved > 0:
        lines.append(f"Trong số tồn có {amount_text(total_reserved)} đơn vị đã giữ cho đơn hàng.")
    if held:
        lines.append(f"{len(held)} {noun} còn số lượng nhưng đã giữ hết cho đơn.")
    if out:
        lines.append(f"{len(out)} {noun} khác có trong kho nhưng đã hết hàng.")
    if not quantity:
        lines = [f"{subject} chưa có dòng tồn kho nào thuộc phạm vi được hỏi."]
    if len(warehouses) > 1:
        lines.append(f"Số liệu cộng từ {len(warehouses)} kho; mỗi {noun} chỉ tính một lần.")
    if len(undamaged) < len(all_rows):
        lines.append("Không tính hàng trong kho hàng hỏng.")
    lines.append(product_scope)
    if not places:
        try:
            catalog = await api.request("GET", "products", params={"status": "ACTIVE", "limit": 1})
            lines.append(f"Danh mục đang bán có {catalog.get('meta', {}).get('total', 0)} sản phẩm.")
        except AgentError:
            pass
    return answer(" ".join(lines), "Tồn kho", "/inventory/stock")


def ranking_question(phrase: str) -> bool:
    """"Chi nhánh nào có nhiều mặt hàng nhất", "kho nào ít sản phẩm nhất"."""
    return bool(re.search(r"\b(chi nhanh|kho|cua hang|dia diem|noi) nao\b", phrase)
                and (product_nouns.search(phrase) or re.search(r"\b(ton|hang)\b", phrase))
                and re.search(r"\b(nhieu|it|cao|thap|lon|nho)\b.*\bnhat\b|\bxep hang\b", phrase)
                and not re.search(r"\b(doanh thu|doanh so|lai gop|loi nhuan|ban chay|ban duoc|het hang|sap het)\b",
                                  phrase))


async def assortment_ranking(api: Ikiot, actor: Actor, phrase: str) -> dict:
    """Every branch and stand-alone warehouse with its count of products in stock, most first."""
    actor.require("inventory.read")
    product_ids, product_scope = await assortment_products(api, actor, phrase)
    places = await all_places(api, actor)
    damaged_ids = await damaged_warehouses(api, actor, places)
    places = [(k, p) for k, p in places if str(p["id"]) not in damaged_ids]
    if re.search(r"\b(chi nhanh|cua hang) nao\b", phrase):
        places = [(k, p) for k, p in places if k == "branchId"]
    elif re.search(r"\bkho nao\b", phrase):
        places = [(k, p) for k, p in places if k == "warehouseId"] or places
    counts = []
    for key, place in places:
        rows = [r for r in await inventory_rows(api, [(key, place)])
                if str(r.get("warehouseId")) not in damaged_ids
                and (product_ids is None or str(r.get("productId")) in product_ids)]
        left: dict[str, Decimal] = defaultdict(Decimal)
        for row in rows:
            left[str(row.get("productId"))] += qty(row.get("quantity")) - qty(row.get("reservedQuantity"))
        stocked = sum(1 for value in left.values() if value > 0)
        total = sum((qty(r.get("quantity")) for r in rows), Decimal(0))
        counts.append((stocked, total, place["name"]))
    if not counts:
        return answer("Chưa có chi nhánh hoặc kho nào đang hoạt động.", "Cấu hình kho", "/account/configuration")
    fewest = bool(re.search(r"\b(it|thap|nho)\b.*\bnhat\b", phrase))
    counts.sort(key=lambda c: (c[0], c[1]), reverse=not fewest)
    noun = noun_of(phrase)
    best = counts[0]
    head = (f"{best[2]} có {'ít' if fewest else 'nhiều'} {noun} còn hàng nhất: {best[0]} {noun} "
            f"(tổng tồn {amount_text(best[1])} đơn vị).")
    lines = [head, product_scope]
    lines += [f"- {name}: {stocked} {noun}, tồn {amount_text(total)}" for stocked, total, name in counts]
    return answer("\n".join(lines), "Tồn kho", "/inventory/stock")


async def warehouse_count(api: Ikiot, actor: Actor, filters: dict, scope: str) -> dict:
    """NestJS lists only stand-alone warehouses under /warehouses; every branch also keeps its own
    sales warehouse. Both kinds are counted, damaged-goods warehouses apart."""
    actor.require("warehouses.read")
    branch = filters.get("branchId")
    standalone = [row for row in await list_rows(api, "warehouses", {"status": "ACTIVE"})
                  if row.get("status", "ACTIVE") == "ACTIVE" and not row.get("isDamagedWarehouse")
                  and (not branch or str(row.get("branchId")) == str(branch))]
    branches = []
    if "branches.read" in actor.permissions:
        branches = [row for row in await list_rows(api, "branches", {"status": "ACTIVE"})
                    if row.get("status", "ACTIVE") == "ACTIVE" and (not branch or str(row["id"]) == str(branch))]
    count = len(standalone) + len(branches)
    parts = []
    if standalone:
        parts.append(f"{len(standalone)} kho tổng ({', '.join(r['name'] for r in standalone)})")
    if branches:
        parts.append(f"{len(branches)} kho bán hàng của chi nhánh ({', '.join(r['name'] for r in branches)})")
    text = f"{scope} có {count} kho đang hoạt động" + (": " + " và ".join(parts) if parts else "") + "."
    return answer(text + " Không tính kho hàng hỏng.", "Cấu hình kho", "/account/configuration")


list_words = re.compile(r"\b(danh sach|liet ke|ke ten|gom nhung|nhung (chi nhanh|kho|cua hang) nao|"
                        r"cac (chi nhanh|kho|cua hang)( nao)?( dang hoat dong)?$|co (nhung )?(chi nhanh|kho|cua hang) nao)\b")


def place_list_question(phrase: str) -> bool:
    return bool(list_words.search(phrase) and re.search(r"\b(chi nhanh|kho|cua hang)\b", phrase)
                and not re.search(r"\b(doanh thu|lai gop|loi nhuan|don|nhan vien|ton kho|ton|san pham|mat hang|"
                                  r"het hang|sap het|ban chay|giao hang|van don|nhieu|it) ?", phrase)
                and not re.search(r"\b(ton|nhieu nhat|it nhat)\b", phrase))


async def place_list(api: Ikiot, actor: Actor, phrase: str) -> dict:
    """Branches and stand-alone warehouses by name, with code and address."""
    wants_branch = bool(re.search(r"\b(chi nhanh|cua hang)\b", phrase))
    wants_store = bool(re.search(r"\bkho\b", phrase))
    if not wants_branch and not wants_store:
        wants_branch = wants_store = True
    lines = []
    if wants_branch:
        actor.require("branches.read")
        rows = [r for r in await list_rows(api, "branches", {"status": "ACTIVE"}) if r.get("status", "ACTIVE") == "ACTIVE"]
        lines.append(f"Có {len(rows)} chi nhánh đang hoạt động:")
        lines += [f"- {r['name']} ({r.get('code') or '—'})" + (f": {r['address']}" if r.get("address") else "")
                  for r in rows]
    if wants_store:
        actor.require("warehouses.read")
        rows = [r for r in await list_rows(api, "warehouses", {"status": "ACTIVE"})
                if r.get("status", "ACTIVE") == "ACTIVE" and not r.get("isDamagedWarehouse")]
        lines.append(f"Có {len(rows)} kho tổng đang hoạt động" + (":" if rows else "."))
        lines += [f"- {r['name']} ({r.get('code') or '—'})" + (f": {r['address']}" if r.get("address") else "")
                  for r in rows]
        if wants_branch or re.search(r"\bkho\b", phrase):
            lines.append("Mỗi chi nhánh còn có kho bán hàng riêng mang tên chi nhánh.")
    return answer("\n".join(lines), "Chi nhánh và kho", "/account/configuration")
