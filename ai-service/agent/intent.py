"""Intent classification and entity extraction for the assistant's questions.

A question is first normalized (``textnorm``), then:

* the intent classifier (multinomial logistic regression over word and character n-gram TF-IDF
  features) picks one of the assistant's tools, with a probability;
* the entity extractor reads the arguments that tool needs: period, place, product, metric,
  stock level, forecast horizon, record type, amounts, document code, report kind;
* ``Router.plan`` turns both into a tool call that ``Planner.execute`` can run without the LLM,
  or says what is missing.

Everything is plain Python: the trained weights are a gzip JSON file loaded at start-up and a
prediction takes well under a millisecond, so the service gains no new dependency.
"""

import gzip
import json
import math
import random
import re
from collections import Counter, defaultdict
from dataclasses import dataclass, field
from datetime import date, datetime, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo

from .contracts import normalize
from .diacritics import has_diacritics
from .llm import scrub
from .operations import month_range, period as rule_period
from .textnorm import Normalized, Normalizer

model_path = Path(__file__).resolve().parent.parent / "knowledge" / "nlp" / "intent-model.json.gz"
timezone = ZoneInfo("Asia/Ho_Chi_Minh")

# Intents the router may run on its own: read-only tools whose arguments come from the question.
direct_intents = {
    "business_metric", "compare_branches", "top_products", "profit_change", "cash_summary", "stock_alerts",
    "stock_forecast", "product_stock", "query_records", "business_report", "today_attention",
    "tomorrow_deliveries", "how_to", "out_of_scope",
}
intent_labels = {
    "business_metric": "Tra chỉ số kinh doanh", "compare_branches": "So sánh hai chi nhánh",
    "top_products": "Xếp hạng sản phẩm", "profit_change": "Phân tích biến động lãi gộp",
    "cash_summary": "Tổng hợp dòng tiền", "stock_alerts": "Hàng đã hết hoặc sắp hết",
    "stock_forecast": "Dự báo hết hàng", "product_stock": "Tồn kho của một sản phẩm",
    "query_records": "Truy vấn danh sách bản ghi", "business_report": "Lấy báo cáo",
    "today_attention": "Việc cần xử lý hôm nay", "tomorrow_deliveries": "Lịch giao ngày mai",
    "supplier_debt": "Công nợ nhà cung cấp", "shift_coverage": "Ca làm thiếu người",
    "document_lookup": "Tra chứng từ theo mã", "reassign_failed_delivery": "Phân công giao lại",
    "how_to": "Hướng dẫn sử dụng", "out_of_scope": "Ngoài phạm vi trợ lý",
}


# ---------------------------------------------------------------------- features
def features(phrase: str) -> Counter:
    """Word unigrams and bigrams plus character 3-5-grams of each word (robust to typos)."""
    words = phrase.split()
    feats: Counter = Counter()
    for word in words:
        feats["w:" + word] += 1
        padded = f" {word} "
        for size in (3, 4, 5):
            for i in range(len(padded) - size + 1):
                feats["c:" + padded[i:i + size]] += 1
    for left, right in zip(words, words[1:]):
        feats[f"b:{left}_{right}"] += 1
    if re.search(r"\b[a-z]{1,5}\s?\d{3,}", phrase):
        feats["x:code"] += 1
    if re.search(r"\d", phrase):
        feats["x:number"] += 1
    if len(words) <= 3:
        feats["x:short"] += 1
    return feats


class Vectorizer:
    def __init__(self, idf: dict[str, float] | None = None):
        self.idf = idf or {}

    def fit(self, phrases: list[str], min_df: int = 2) -> "Vectorizer":
        df: Counter = Counter()
        for phrase in phrases:
            df.update(set(features(phrase)))
        n = len(phrases)
        self.idf = {f: math.log((1 + n) / (1 + c)) + 1 for f, c in df.items() if c >= min_df}
        return self

    def __call__(self, phrase: str) -> dict[str, float]:
        raw = features(phrase)
        vec = {f: (1 + math.log(c)) * self.idf[f] for f, c in raw.items() if f in self.idf}
        norm = math.sqrt(sum(v * v for v in vec.values())) or 1.0
        return {f: v / norm for f, v in vec.items()}


# ---------------------------------------------------------------------- models
class SoftmaxModel:
    """Multinomial logistic regression trained with AdaGrad, L2 penalty and class weights."""

    def __init__(self, classes: list[str], vectorizer: Vectorizer, weights=None, bias=None):
        self.classes = classes
        self.vectorizer = vectorizer
        self.weights: dict[str, list[float]] = weights or {}
        self.bias = bias or [0.0] * len(classes)

    def scores(self, vec: dict[str, float]) -> list[float]:
        out = list(self.bias)
        for f, v in vec.items():
            row = self.weights.get(f)
            if row:
                for k, w in enumerate(row):
                    out[k] += w * v
        return out

    @staticmethod
    def softmax(scores: list[float]) -> list[float]:
        top = max(scores)
        exps = [math.exp(s - top) for s in scores]
        total = sum(exps)
        return [e / total for e in exps]

    def proba(self, phrase: str) -> list[float]:
        return self.softmax(self.scores(self.vectorizer(phrase)))

    @classmethod
    def train(cls, phrases: list[str], labels: list[str], epochs: int = 30, rate: float = 0.6,
              l2: float = 1e-4, seed: int = 13) -> "SoftmaxModel":
        classes = sorted(set(labels))
        index = {c: i for i, c in enumerate(classes)}
        vectorizer = Vectorizer().fit(phrases)
        data = [(vectorizer(p), index[l]) for p, l in zip(phrases, labels)]
        counts = Counter(y for _, y in data)
        class_weight = {k: len(data) / (len(classes) * c) for k, c in counts.items()}
        model = cls(classes, vectorizer)
        size = len(classes)
        weights: dict[str, list[float]] = defaultdict(lambda: [0.0] * size)
        grads: dict[str, list[float]] = defaultdict(lambda: [1e-8] * size)
        bias, bias_grad = [0.0] * size, [1e-8] * size
        model.weights, model.bias = weights, bias
        rng = random.Random(seed)
        for _ in range(epochs):
            rng.shuffle(data)
            for vec, y in data:
                probs = cls.softmax(model.scores(vec))
                scale = class_weight[y]
                errors = [(p - (1.0 if k == y else 0.0)) * scale for k, p in enumerate(probs)]
                for k, e in enumerate(errors):
                    bias_grad[k] += e * e
                    bias[k] -= rate * e / math.sqrt(bias_grad[k])
                for f, v in vec.items():
                    row, acc = weights[f], grads[f]
                    for k, e in enumerate(errors):
                        g = e * v + l2 * row[k]
                        acc[k] += g * g
                        row[k] -= rate * g / math.sqrt(acc[k])
        model.weights = {f: [round(w, 4) for w in row] for f, row in weights.items()
                         if max(abs(w) for w in row) >= 1e-3}
        return model

    def save(self, path: Path, meta: dict | None = None) -> None:
        payload = {"classes": self.classes, "idf": {f: round(v, 4) for f, v in self.vectorizer.idf.items()},
                   "weights": self.weights, "bias": [round(b, 4) for b in self.bias], "meta": meta or {}}
        path.parent.mkdir(parents=True, exist_ok=True)
        with gzip.open(path, "wt", encoding="utf-8") as out:
            json.dump(payload, out, ensure_ascii=False, separators=(",", ":"))

    @classmethod
    def load(cls, path: Path = model_path) -> "SoftmaxModel":
        with gzip.open(path, "rt", encoding="utf-8") as source:
            payload = json.load(source)
        model = cls(payload["classes"], Vectorizer(payload["idf"]), payload["weights"], payload["bias"])
        model.meta = payload.get("meta", {})
        return model


class NaiveBayes:
    """Multinomial Naive Bayes on the same features: the baseline in the evaluation."""

    def __init__(self, alpha: float = 0.3):
        self.alpha = alpha

    def fit(self, phrases: list[str], labels: list[str]) -> "NaiveBayes":
        self.classes = sorted(set(labels))
        self.prior = Counter(labels)
        self.counts = {c: Counter() for c in self.classes}
        for phrase, label in zip(phrases, labels):
            self.counts[label].update(features(phrase))
        self.vocab = set().union(*self.counts.values())
        self.totals = {c: sum(v.values()) for c, v in self.counts.items()}
        return self

    def proba(self, phrase: str) -> list[float]:
        feats = features(phrase)
        n = sum(self.prior.values())
        scores = []
        for c in self.classes:
            s = math.log(self.prior[c] / n)
            denominator = self.totals[c] + self.alpha * len(self.vocab)
            for f, k in feats.items():
                if f in self.vocab:
                    s += k * math.log((self.counts[c][f] + self.alpha) / denominator)
            scores.append(s)
        return SoftmaxModel.softmax(scores)


# ---------------------------------------------------------------------- entities
metric_words = [
    ("failed_deliveries", r"\b(giao that bai|van don that bai|giao hong)\b"),
    ("gross_profit", r"\b(lai gop|loi nhuan|loi)\b|(?<!con )(?<!giao )(?<!phan cong )\blai\b"),
    ("revenue", r"\b(doanh thu|doanh so|ban duoc|ban ra|thu duoc|thu ve|tien hang|tien ban|ket qua ban hang"
                r"|bao nhieu tien|ban kha|ban tot)\b"),
    ("employee_count", r"\bnhan vien\b"),
    ("product_count", r"\b(bao nhieu|may|tong so) (loai |cai |ma )?(mat hang|san pham|ma san pham|ma hang|sku|hang hoa)\b"),
    ("branch_count", r"\b(bao nhieu|may|tong so|tat ca) (cai )?chi nhanh\b"),
    ("warehouse_count", r"\b(bao nhieu|may|tong so|tat ca) (cai )?kho\b"),
    ("inventory_lines", r"\b(ton kho|ton)\b"),
    ("order_count", r"\b(so don|bao nhieu don|may don|don hang|don)\b"),
]
report_words = [
    ("top_customers", r"\b(khach|khach hang)\b.*\b(nhieu nhat|chi tieu|mua nhieu|top)\b|\btop \d+ khach"),
    ("sales_by_employee", r"\b(nhan vien|ai)\b.*\b(ban gioi|ban duoc nhieu|ban nhieu)\b|\b(doanh so|doanh thu) (theo |tung |cua tung )?nhan vien\b"),
    ("revenue_by_product", r"\bdoanh thu (chia )?theo (tung )?(san pham|mat hang)\b"),
    ("orders_by_status", r"\b(theo|chia theo) trang thai\b"),
    ("inventory_value", r"\b(gia tri (hang )?ton|hang ton .*(dang gia|gia tri)|tong gia tri hang ton)\b"),
    ("purchases_by_supplier", r"\bnhap hang theo nha cung cap\b|\bbao cao nhap hang\b"),
    ("branch_performance", r"\b(hieu qua (cac |hai )?(chi nhanh|cua hang)|chi nhanh nao .*(doanh thu|dan dau|cao nhat)|xep hang chi nhanh)\b"),
    ("sales_summary", r"\b(bao cao ban hang|tinh hinh ban hang|tong hop ban hang)\b"),
]
code_pattern = re.compile(r"\b([A-Za-z]{2,5}-?\d{3,}(?:-\d+)*)\b")
limit_pattern = re.compile(r"\btop (\d{1,2})\b|\b(\d{1,2}) (?:mon|san pham|mat hang|hang|khach)\b")


def read_period(question: str, phrase: str, today: date) -> tuple[date, date] | None:
    """The rule router's periods plus a few more ways of saying them."""
    found = rule_period(question, phrase, today)
    if found:
        return found
    if re.search(r"\bhom kia\b", phrase):
        day = today - timedelta(days=2)
        return day, day
    recent = re.search(r"\b(\d{1,2}) (tuan|thang) (?:qua|gan day|gan nhat|vua qua)\b", phrase)
    if recent:
        size = int(recent[1]) * (7 if recent[2] == "tuan" else 30)
        if 1 <= size <= 366:
            return today - timedelta(days=size - 1), today
    if re.search(r"\bnam (truoc|ngoai|roi)\b", phrase):
        return date(today.year - 1, 1, 1), date(today.year - 1, 12, 31)
    quarter = re.search(r"\bquy (\d)(?: (?:nam )?(\d{4}))?\b", phrase)
    if quarter and 1 <= int(quarter[1]) <= 4:
        year = int(quarter[2]) if quarter[2] else today.year
        first = date(year, 3 * int(quarter[1]) - 2, 1)
        last = month_range(year, 3 * int(quarter[1]))[1]
        return (first, min(last, today)) if first <= today else None
    if re.search(r"\b(dau thang|tu dau thang)\b", phrase):
        return today.replace(day=1), today
    return None


# Words that are never part of a product name in a stock question.
product_stop = set("""
con bao nhieu may khong ko chua het ton kho cua o tai la xem so luong lai thung goi chai hop cai kg vay nhe a
kiem tra hang san pham mat cho toi minh biet hien nay dang trong the nao sao roi duoc va voi tat ca nhung
chi nhanh cua hang toan chuoi bn ntn ha nhi oi giup check thong tin muon hoi tim
""".split())


product_stop_accented = set("""
còn bao nhiêu mấy không ko chưa hết tồn kho của ở tại là xem số lượng lại thùng gói chai hộp cái kg vậy nhé à
kiểm tra hàng sản phẩm mặt cho tôi mình biết hiện nay đang trong thế nào sao rồi được và với tất cả những
chi nhánh cửa toàn chuỗi hả nhỉ ơi giúp check thông tin muốn hỏi tìm
""".split())


def product_span(question: str, places: list[str] | None = None) -> str | None:
    """The product named in a stock question: the longest run of words left once question words,
    stock words, units and the place are removed. Keeps the user's spelling ("Omo", "P/S")."""
    words = [w.strip(".,;:!?\"'“”()") for w in question.split()]
    words = [w for w in words if w]
    plain = [normalize(w) for w in words]
    # A question typed with accents is checked in accented form: "chua" in "sữa chua" is not "chưa".
    accented = has_diacritics(question)
    drop = [(w.lower() in product_stop_accented or not p) if accented else (p in product_stop or not p)
            for w, p in zip(words, plain)]
    owner = [i for i, p in enumerate(plain) for _part in p.split()]      # word index of each plain token
    joined = " ".join(p for p in plain if p)
    for name in places or []:
        for key in {normalize(name), re.sub(r"^(chi nhanh|cua hang|kho hang)\s+", "", normalize(name))}:
            match = re.search(rf"\b{re.escape(key)}\b", joined) if len(key) >= 3 else None
            if match:
                first = len(joined[:match.start()].split())
                for i in range(first, min(first + len(key.split()), len(owner))):
                    drop[owner[i]] = True
    runs, current = [], []
    for word, dropped in zip(words, drop):
        if dropped:
            if current:
                runs.append(current)
            current = []
        else:
            current.append(word)
    if current:
        runs.append(current)
    runs = [r for r in runs if 1 <= len(r) <= 6 and not all(re.fullmatch(r"\d+", w) for w in r)]
    return " ".join(max(runs, key=len)) if runs else None


def places_in(phrase: str, places: list[str]) -> list[str]:
    """Place names (from the business's branches and warehouses) mentioned in the phrase, in order."""
    found = []
    for name in places:
        key = normalize(name)
        core = re.sub(r"^(chi nhanh|cua hang|kho hang)\s+", "", key)
        for candidate in {key, core}:
            if len(candidate) >= 3:
                match = re.search(rf"\b{re.escape(candidate)}\b", phrase)
                if match:
                    found.append((match.start(), name))
                    break
    found.sort()
    names = []
    for _pos, name in found:
        if name not in names and not any(normalize(name) in normalize(other) for other in names):
            names.append(name)
    return names


location_stop = {"nao", "nay", "doanh", "thu", "lai", "loi", "ban", "co", "con", "bao", "nhieu", "la", "gi", "hom",
                 "tuan", "thang", "nam", "quy", "dang", "het", "sap", "giao", "voi", "va", "hay", "hien", "luc", "bay", "gio"}


def location_text(phrase: str) -> str | None:
    """A place written after "chi nhánh / kho / ở / tại" when the place list is not at hand."""
    match = re.search(
        r"(?:\b(?:chi nhanh|cua hang)|(?<!ton )(?<!chuyen )(?<!nhap )(?<!xuat )(?<!kiem )\bkho)\s+((?:[a-z0-9]+\s?){1,3}?)(?=\s(?:hom|tuan|thang|nam|quy|tu|den|co|con|bao|ban|la|"
        r"the|nhu|voi|va|so|thu|giao|het|sap|nhung|dang|trong|cua|nao|duoc|bi|lai|loi|doanh)\b|$)",
        phrase,
    )
    if not match:
        return None
    words = []
    for word in match.group(1).split():
        if word in location_stop:
            break
        words.append(word)
    text = " ".join(words)
    return text if text and text not in {"tong hop", "hang"} else None


@dataclass
class Entities:
    period: tuple[date, date] | None = None
    locations: list[str] = field(default_factory=list)
    product: str | None = None
    metric: str | None = None
    level: str | None = None
    days: int | None = None
    code: str | None = None
    limit: int | None = None
    slow: bool = False
    amount_min: int | None = None
    amount_max: int | None = None
    resource: str | None = None
    report_kind: str | None = None
    suggest: bool = False

    def as_dict(self) -> dict:
        out = {}
        for key, value in self.__dict__.items():
            if value in (None, [], False):
                continue
            if key == "period":
                value = [value[0].isoformat(), value[1].isoformat()]
            out[key] = value
        return out


def extract(norm: Normalized, places: list[str] | None = None, today: date | None = None) -> Entities:
    from .forecast import horizon
    from .records import detect
    from .stock import product_phrase, wants_suggestion

    today = today or datetime.now(timezone).date()
    phrase, original = norm.phrase, norm.original
    found = Entities()
    found.period = read_period(original, phrase, today)
    if places:
        found.locations = places_in(phrase, places)
    if not found.locations:
        text = location_text(phrase)
        found.locations = [text] if text else []
    typed = original if has_diacritics(original) else norm.text      # names keep the accents we restored
    found.product = product_span(typed, places) or product_phrase(typed)
    for name, pattern in metric_words:
        if re.search(pattern, phrase):
            found.metric = name
            break
    out_words = re.search(r"\b(da het|het sach|het hang|het roi|dang thieu|thieu hang)\b", phrase)
    low_words = re.search(r"\b(sap het|sap can|gan het|duoi muc|ton thap)\b", phrase)
    found.level = "both" if (out_words and low_words) or re.search(r"\b(nhap them|bo sung)\b", phrase) else (
        "low" if low_words else "out" if out_words else None)
    if re.search(r"\b(ngay|tuan|thang) (toi|sau|nua)\b|\b\d{1,2} (ngay|tuan)\b|\bngay mai\b", phrase):
        found.days = horizon(re.sub(r"\b(\d{1,2}) (ngay|tuan) nua\b", r"\1 \2", phrase))
    code = code_pattern.search(original)
    if code and any(ch.isdigit() for ch in code.group(1)) and not re.fullmatch(r"\d+", code.group(1)):
        found.code = code.group(1).upper()
    limit = limit_pattern.search(phrase)
    if limit:
        found.limit = int(limit.group(1) or limit.group(2))
    found.slow = bool(re.search(r"\b(ban cham|ban e|e nhat|it mua|it ban|ban it|khong ban duoc|it nhat)\b", phrase))
    for amount in norm.amounts:
        if amount["bound"] == "min":
            found.amount_min = int(amount["value"])
        elif amount["bound"] == "max":
            found.amount_max = int(amount["value"])
    found.resource = detect(phrase)
    for name, pattern in report_words:
        if re.search(pattern, phrase):
            found.report_kind = name
            break
    found.suggest = wants_suggestion(phrase)
    return found


# ---------------------------------------------------------------------- analysis and routing
@dataclass
class Analysis:
    normalized: Normalized
    intent: str
    confidence: float
    ranking: list[tuple[str, float]]
    entities: Entities

    @property
    def margin(self) -> float:
        return self.ranking[0][1] - (self.ranking[1][1] if len(self.ranking) > 1 else 0.0)

    def hint(self) -> dict:
        """What the LLM planner is told about the question (a hint, not an instruction)."""
        return {"intent": self.intent, "confidence": round(self.confidence, 2),
                "alternatives": [name for name, _p in self.ranking[1:3]],
                "entities": self.entities.as_dict(), "normalized_question": scrub(self.normalized.text)}


period_tools = {"top_products", "profit_change", "cash_summary"}
ranking = re.compile(r"\b(nao|cao nhat|thap nhat|nhieu nhat|it nhat|dan dau|xep hang|top)\b")


class Router:
    def __init__(self, normalizer: Normalizer, model: SoftmaxModel, threshold: float = 0.8, margin: float = 0.3):
        self.normalizer = normalizer
        self.model = model
        self.threshold = threshold
        self.min_margin = margin

    def analyze(self, question: str, places: list[str] | None = None, today: date | None = None) -> Analysis:
        norm = self.normalizer(question, places or [])
        probs = self.model.proba(norm.phrase)
        ranking = sorted(zip(self.model.classes, probs), key=lambda item: -item[1])
        return Analysis(norm, ranking[0][0], ranking[0][1], ranking, extract(norm, places, today))

    def confident(self, analysis: Analysis) -> bool:
        return analysis.confidence >= self.threshold and analysis.margin >= self.min_margin

    def plan(self, analysis: Analysis) -> tuple[str, dict] | None:
        """Tool call for a confident analysis, or None when the LLM planner should decide."""
        if analysis.intent not in direct_intents or not self.confident(analysis):
            return None
        e = analysis.entities
        dates = {"from_date": e.period[0].isoformat(), "to_date": e.period[1].isoformat()} if e.period else {
            "from_date": None, "to_date": None}
        location = e.locations[0] if len(e.locations) == 1 else None
        if len(e.locations) > 1 and analysis.intent != "compare_branches":
            return None                                       # two places: let the planner read the question
        intent = analysis.intent
        phrase = analysis.normalized.phrase
        if intent == "out_of_scope":
            # Turning a real question away costs more than one LLM call: only when very sure.
            return ("clarify", {"missing": "out_of_scope"}) if analysis.confidence >= max(self.threshold, 0.95) else None
        if intent == "how_to":
            return "how_to", {"topic": analysis.normalized.text[:200] or "?"}
        if intent in period_tools and not e.period:
            return None                    # a how-to question about cash can look like this: let the planner ask
        if intent == "business_metric":
            if not e.metric or ranking.search(phrase):
                return None                # "chi nhánh nào dẫn đầu doanh thu" is a ranking, not a total
            if e.metric in {"revenue", "gross_profit"} and not e.period:
                return None
            return intent, {"metric": e.metric, "location": location, "same_location_as_before": False, **dates}
        if intent == "compare_branches":
            if len(e.locations) != 2:
                return None
            metric = e.metric if e.metric in {"revenue", "gross_profit", "inventory_lines"} else "revenue"
            if metric != "inventory_lines" and not e.period:
                return None
            return intent, {"metric": metric, "branches": e.locations, **dates}
        if intent == "top_products":
            return intent, {"location": location, "slow": e.slow, "limit": min(e.limit or 5, 10), **dates}
        if intent in {"profit_change", "cash_summary"}:
            return intent, {"location": location, **dates}
        if intent == "stock_alerts":
            return intent, {"level": e.level or "out", "location": location, "suggest": e.suggest}
        if intent == "stock_forecast":
            return intent, {"days": e.days or 7, "location": location, "suggest": e.suggest}
        if intent == "product_stock":
            return (intent, {"product": e.product, "location": location}) if e.product else None
        if intent == "query_records":
            if not e.resource:
                return None
            if re.search(r"\b(huy|hoan thanh|dang giao|chua giao|da giao|that bai|cho xac nhan|chuyen khoan|tien mat|"
                         r"tai quay|moi|lon nhat|nhieu nhat|nho nhat|dang chay|dang ap dung)\b", phrase):
                return None                                   # statuses and orderings: the planner maps them
            operation = "list" if re.search(r"\b(liet ke|danh sach|cac|nhung)\b", phrase) else "count"
            args = {"resource": e.resource, "operation": operation, "location": location, **dates}
            if e.amount_min is not None:
                args["min_amount"] = e.amount_min
            if e.amount_max is not None:
                args["max_amount"] = e.amount_max
            return intent, {k: v for k, v in args.items() if v is not None}
        if intent == "business_report":
            if not e.report_kind:
                return None
            if e.report_kind != "inventory_value" and not e.period:
                return None
            return intent, {"kind": e.report_kind, "location": location, "limit": e.limit or 10, **dates}
        if intent in {"today_attention", "tomorrow_deliveries"}:
            return intent, {"location": location}
        return None


def load_router(documents, threshold: float = 0.8) -> Router | None:
    """Router with the trained model, or None when the model file is missing."""
    if not model_path.exists():
        return None
    from .textnorm import build

    train = model_path.parent / "intents-train.jsonl"
    questions = [json.loads(line)["q"] for line in train.open(encoding="utf-8")] if train.exists() else []
    return Router(build(documents, questions), SoftmaxModel.load(), threshold=threshold)
