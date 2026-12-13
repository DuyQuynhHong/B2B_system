"""Vietnamese question normalization: the NLP front end of the assistant.

Managers type the way they chat: "dt hqua cn q1 bn", "ton kho sp sua vinamilk", "doan thu thang rui".
Every later stage (rule router, intent classifier, retrieval, LLM planner) works better on one
canonical form, so each question goes through these steps once:

1. Clean-up: Unicode NFC, lower case, emoji and punctuation removed, words split from numbers
   ("2tr", "q1") and glued place codes ("q.1" -> "quận 1").
2. Shorthand: chat and shop-floor abbreviations expanded with simple context guards
   ("kh" is "khách hàng" but "được kh?" is "được không"; "500k" is money, not "không").
3. Spelling: an unknown word is corrected only when the fix forms a word pair already seen in
   the knowledge base or the labelled questions ("doan thu" -> "doanh thu", "tonkho" -> "tồn kho").
   Product and person names are left alone because they never form such a pair.
4. Diacritics: missing accents restored by the bigram/Viterbi model of ``diacritics.py``; words that
   already carry accents, and the expansions above, are kept fixed.
5. Amounts: money written as "2tr", "1tr5", "500k", "2 triệu" is read into numbers, with the bound
   ("trên", "dưới") when one is stated.

The result keeps the original question, an accented canonical text for embeddings and the LLM,
and an accent-free phrase in the exact format the rule router expects (``contracts.normalize``).
"""

import re
import unicodedata
from collections import Counter
from dataclasses import dataclass, field
from decimal import Decimal

from .contracts import normalize
from .diacritics import Restorer, has_diacritics, strip

# accent-free token -> accented expansion. Context-dependent entries are handled in ``expand``.
shorthand = {
    # shop-floor abbreviations
    "dh": "đơn hàng", "dhang": "đơn hàng", "donhang": "đơn hàng", "sp": "sản phẩm", "spham": "sản phẩm",
    "sanpham": "sản phẩm", "mh": "mặt hàng", "ncc": "nhà cung cấp", "nv": "nhân viên", "nvien": "nhân viên",
    "pn": "phiếu nhập", "px": "phiếu xuất", "km": "khuyến mãi", "hd": "hóa đơn", "vd": "vận đơn",
    "sl": "số lượng", "ck": "chuyển khoản", "tm": "tiền mặt", "mk": "mật khẩu", "bc": "báo cáo",
    "ln": "lợi nhuận", "tonkho": "tồn kho", "tkho": "tồn kho", "doanhthu": "doanh thu", "chinhanh": "chi nhánh",
    "laigop": "lãi gộp", "loinhuan": "lợi nhuận", "nhacungcap": "nhà cung cấp", "khachhang": "khách hàng",
    "nhanvien": "nhân viên", "ql": "quản lý", "qly": "quản lý", "cty": "công ty", "tphcm": "thành phố Hồ Chí Minh",
    "hcm": "Hồ Chí Minh", "tp": "thành phố",
    # chat shorthand
    "ko": "không", "k": "không", "hok": "không", "hong": "không", "khum": "không", "hk": "không",
    "khg": "không", "kg": "không", "dc": "được", "dk": "được", "duoc": "được", "j": "gì", "z": "vậy",
    "bn": "bao nhiêu", "bnh": "bao nhiêu", "bnhiu": "bao nhiêu", "bnhieu": "bao nhiêu", "baonhieu": "bao nhiêu",
    "ntn": "như thế nào", "lsao": "làm sao", "lamsao": "làm sao", "hnay": "hôm nay", "homnay": "hôm nay",
    "hqua": "hôm qua", "homqua": "hôm qua", "hkia": "hôm kia", "ngmai": "ngày mai", "trc": "trước",
    "ms": "mới", "r": "rồi", "vs": "với", "lm": "làm", "mn": "mọi người", "thg": "tháng", "ng": "người",
    "mik": "mình", "rui": "rồi", "hum": "hôm",
}
# entries that are a real word in their own right when written in full
weekday_tokens = {"t2", "t3", "t4", "t5", "t6", "t7", "thu"}
yes_no_verbs = {"co", "duoc", "dc", "phai", "chua", "roi", "het", "khong", "the", "dung", "sao"}
# Domain word pairs that a one-letter slip turns into other real words ("doan thu" for "doanh thu").
domain_pairs = {
    ("doanh", "thu"), ("doanh", "so"), ("ton", "kho"), ("lai", "gop"), ("loi", "nhuan"), ("chi", "nhanh"),
    ("san", "pham"), ("don", "hang"), ("cung", "cap"), ("khach", "hang"), ("nhan", "vien"), ("bao", "cao"),
    ("hoa", "don"), ("van", "don"), ("phieu", "nhap"), ("chuyen", "kho"), ("kiem", "kho"), ("mat", "hang"),
    ("nhap", "hang"), ("giao", "hang"), ("sap", "het"), ("het", "hang"), ("cong", "no"), ("dong", "tien"),
    ("bao", "nhieu"), ("hom", "nay"), ("hom", "qua"), ("tuan", "truoc"), ("thang", "truoc"), ("ban", "chay"),
    ("phan", "quyen"), ("ca", "lam"), ("cham", "cong"), ("khuyen", "mai"), ("tra", "hang"), ("hoan", "tien"),
}
# phrases fixed after token expansion (accent-free keys)
phrase_fixes = [
    (r"\btuan (roi|rui)\b", "tuần trước"), (r"\bthang (roi|rui)\b", "tháng trước"),
    (r"\bnam (roi|rui|ngoai)\b", "năm trước"), (r"\bhom (kia|kìa)\b", "hôm kia"),
]
unit_values = {
    "k": 1_000, "nghin": 1_000, "ngan": 1_000, "tr": 1_000_000, "trieu": 1_000_000, "cu": 1_000_000,
    "ty": 1_000_000_000, "ti": 1_000_000_000, "d": 1, "dong": 1, "vnd": 1,
}
money_pattern = re.compile(
    r"(?<![\w.,])(\d+(?:[.,]\d+)?)\s*(k|nghin|ngan|tr|trieu|cu|ty|ti|d|dong|vnd)(\d{1,3})?(?![a-z])"
)
lower_words = re.compile(r"\b(tren|hon|lon hon|cao hon|it nhat|toi thieu|tu|vuot|qua)\s*$")
upper_words = re.compile(r"\b(duoi|nho hon|thap hon|toi da|khong qua|khong vuot qua|chua toi|den)\s*$")

token_pattern = re.compile(r"[a-z]+\d+|\d+(?:[.,/]\d+)*[a-z]*|[^\W\d_]+", re.UNICODE)
emoji = re.compile("[\U0001F000-\U0001FAFF☀-➿️]")


@dataclass
class Normalized:
    original: str
    text: str                 # accented canonical text (embeddings, LLM, activity log)
    phrase: str               # accent-free, same format as contracts.normalize (rule router, features)
    tokens: list[str]
    changes: list[tuple[str, str, str]] = field(default_factory=list)   # (before, after, kind)
    amounts: list[dict] = field(default_factory=list)

    @property
    def changed(self) -> bool:
        return bool(self.changes)

    def describe(self) -> str:
        kinds = {"shorthand": "viết tắt", "spelling": "chính tả", "accents": "thêm dấu", "place": "địa danh"}
        seen = Counter(kind for _b, _a, kind in self.changes)
        return ", ".join(f"{kinds.get(kind, kind)} ({count})" for kind, count in seen.items())


def read_amounts(phrase: str) -> list[dict]:
    """Money in an accent-free phrase: "tren 2tr" -> {value: 2000000, bound: "min"}."""
    found = []
    for match in money_pattern.finditer(phrase):
        number, unit, tail = match.group(1), match.group(2), match.group(3)
        if unit in {"d", "dong", "vnd"} and len(number.replace(".", "").replace(",", "")) < 4:
            continue  # "3 d" is rarely money; "50.000 d" is
        if unit in {"k", "nghin", "ngan", "tr", "trieu", "cu", "ty", "ti"}:
            value = Decimal(number.replace(",", "."))
        else:
            value = Decimal(number.replace(".", "").replace(",", ""))
        value *= unit_values[unit]
        if tail and unit in {"tr", "trieu", "cu", "ty", "ti"}:
            value += Decimal(tail) * unit_values[unit] / Decimal(10) ** len(tail)
        before = phrase[:match.start()]
        bound = "min" if lower_words.search(before) else "max" if upper_words.search(before) else None
        found.append({"value": value.quantize(Decimal(1)), "bound": bound, "text": match.group(0).strip()})
    return found


def plain_money(text: str) -> str:
    """Accent-free, lower case, punctuation kept inside numbers ("1.5tr", "50.000đ")."""
    text = "".join(ch for ch in unicodedata.normalize("NFD", text.lower().replace("đ", "d"))
                   if unicodedata.category(ch) != "Mn")
    text = re.sub(r"[^a-z0-9.,]+", " ", text)
    return re.sub(r"(?<!\d)[.,]|[.,](?!\d)", " ", text)


def build(documents, questions: list[str] = ()) -> "Normalizer":
    """Normalizer whose language model counts the help articles and the labelled questions."""
    texts = []
    for doc in documents:
        texts += [doc.title, *doc.aliases, doc.body]
    # Only accented questions teach the accent model; chat-typed ones would teach it to leave words bare.
    accented = [q for q in questions if has_diacritics(q)]
    return Normalizer(Restorer([*texts, *accented]), list(questions))


class Normalizer:
    def __init__(self, restorer: Restorer, extra_texts: list[str] | None = None):
        self.restorer = restorer
        # vocabulary and word pairs (accent-free) used by the spelling step
        self.vocab: Counter[str] = Counter()
        self.pairs: set[tuple[str, str]] = set()
        for word, count in restorer.unigrams.items():
            self.vocab[strip(word)] += count
        for (left, right), _count in restorer.bigrams.items():
            self.pairs.add((strip(left), strip(right)))
        for text in extra_texts or []:
            words = normalize(text).split()
            self.vocab.update(words)
            self.pairs.update(zip(words, words[1:]))
        for expansion in shorthand.values():
            words = normalize(expansion).split()
            self.vocab.update(words)
            self.pairs.update(zip(words, words[1:]))

    # ------------------------------------------------------------------ steps
    @staticmethod
    def clean(text: str) -> str:
        text = unicodedata.normalize("NFC", text).lower()
        text = emoji.sub(" ", text)
        text = re.sub(r"\bq\.?\s?(\d{1,2})\b", r"quận \1", text)          # q1, q.1, q 1 -> quận 1
        text = re.sub(r"\bp\.?\s?(\d{1,2})\b", r"phường \1", text)
        text = re.sub(r"(\d)\s*(tr|trieu|triệu|k|ty|tỷ|tỉ)(\d{0,3})\b", r"\1\2\3", text)
        return text

    def expand(self, tokens: list[str], changes: list) -> list[str]:
        out: list[str] = []
        for i, token in enumerate(tokens):
            plain = strip(token)
            prev = strip(out[-1]) if out else ""
            nxt = strip(tokens[i + 1]) if i + 1 < len(tokens) else ""
            replacement = None
            if has_diacritics(token):
                replacement = None                                   # typed in full with accents
            elif plain == "cn":
                before = strip(out[-2]) if len(out) > 1 else ""
                after = strip(tokens[i + 2]) if i + 2 < len(tokens) else ""
                weekday = (prev in weekday_tokens - {"thu"} or nxt in weekday_tokens - {"thu"}
                           or (prev.isdigit() and before == "thu") or (nxt == "thu" and after.isdigit()))
                replacement = "chủ nhật" if weekday else "chi nhánh"
            elif plain == "kh":
                ends = nxt in {"", "vay", "z", "a", "ha", "nhi"}
                replacement = "không" if (prev in yes_no_verbs and ends) else "khách hàng"
            elif plain == "dt":
                replacement = None if re.fullmatch(r"\d{6,}", nxt) else "doanh thu"
            elif plain in {"ko", "k"} and prev == "ton":
                replacement = "kho"                                  # "tồn ko" is "tồn kho"
            elif plain == "v":
                replacement = "vậy" if nxt == "" else None
            elif plain == "t" and nxt in {"2", "3", "4", "5", "6", "7"}:
                replacement = "thứ"
            elif plain == "hong":
                replacement = "không" if nxt in {"", "vay", "z", "a"} else None   # else "hồng", a colour or a name
            elif plain == "hum":
                replacement = "hôm" if nxt in {"nay", "qua", "kia"} else None
            elif plain in shorthand:
                replacement = shorthand[plain]
            if replacement:
                if normalize(replacement) != plain:
                    changes.append((token, replacement, "shorthand"))
                out.extend(replacement.split())
            else:
                out.append(token)
        text = " ".join(out)
        for pattern, fixed in phrase_fixes:
            plain_text = " ".join(strip(w) for w in text.split())
            match = re.search(pattern, plain_text)
            if match:
                words = text.split()
                start = len(plain_text[:match.start()].split())
                count = len(match.group(0).split())
                changes.append((" ".join(words[start:start + count]), fixed, "shorthand"))
                text = " ".join(words[:start] + fixed.split() + words[start + count:])
        return text.split()

    def correct(self, tokens: list[str], changes: list, protect: set[str] = frozenset()) -> list[str]:
        out: list[str] = []
        for i, token in enumerate(tokens):
            plain = strip(token)
            if (has_diacritics(token) or plain in self.vocab or len(plain) < 4 or plain in protect
                    or any(ch.isdigit() for ch in plain)):
                out.append(token)
                continue
            prev = strip(out[-1]) if out else None
            nxt = strip(tokens[i + 1]) if i + 1 < len(tokens) else None
            fixed = self.split_glued(plain) or self.near(plain, prev, nxt)
            if fixed:
                changes.append((token, fixed, "spelling"))
                out.extend(fixed.split())
            else:
                out.append(token)
        return out

    def real_words(self, tokens: list[str], changes: list, protect: set[str] = frozenset()) -> list[str]:
        """Fix a slip that produced another real word, only inside a domain word pair."""
        out = list(tokens)
        for i in range(len(out) - 1):
            a, b = strip(out[i]), strip(out[i + 1])
            if a in protect or b in protect:
                continue
            if (a, b) in domain_pairs or has_diacritics(out[i]) and has_diacritics(out[i + 1]):
                continue
            for j, word, other, left in ((i, a, b, True), (i + 1, b, a, False)):
                if has_diacritics(out[j]) or len(word) < 2 or self.vocab[word] > 2:
                    continue                                         # common words are not slips
                fixes = [c for c in self.edits(word)
                         if ((c, other) if left else (other, c)) in domain_pairs]
                if len(fixes) == 1:
                    changes.append((out[j], fixes[0], "spelling"))
                    out[j] = fixes[0]
                    break
        return out

    @staticmethod
    def edits(word: str) -> set[str]:
        letters = "abcdefghijklmnopqrstuvwxyz"
        found = set()
        for i in range(len(word) + 1):
            left, right = word[:i], word[i:]
            if right:
                found.add(left + right[1:])
            if len(right) > 1:
                found.add(left + right[1] + right[0] + right[2:])
            for ch in letters:
                if right:
                    found.add(left + ch + right[1:])
                found.add(left + ch + right)
        found.discard(word)
        return found

    def split_glued(self, word: str) -> str | None:
        for cut in range(2, len(word) - 1):
            left, right = word[:cut], word[cut:]
            if (left, right) in self.pairs and self.vocab[left] > 1 and self.vocab[right] > 1:
                return f"{left} {right}"
        return None

    def near(self, word: str, prev: str | None, nxt: str | None) -> str | None:
        edits = self.edits(word)
        best = None
        for candidate in edits:
            if candidate not in self.vocab or len(candidate) < 3:
                continue
            fits = (prev is not None and (prev, candidate) in self.pairs) or (
                nxt is not None and (candidate, nxt) in self.pairs)
            if fits and (best is None or self.vocab[candidate] > self.vocab[best]):
                best = candidate
        return best

    def accents(self, tokens: list[str], changes: list) -> list[str]:
        """Viterbi over accented forms; accented tokens and digits stay as they are."""
        restorer = self.restorer

        def options(token: str) -> list[str]:
            if has_diacritics(token) or any(ch.isdigit() for ch in token):
                return [token]
            forms = restorer.forms.get(strip(token))
            return [form for form, _ in forms.most_common(6)] if forms else [token]

        if not tokens:
            return []
        lattice = [{form: (restorer.score(None, form), [form]) for form in options(tokens[0])}]
        for token in tokens[1:]:
            column = {}
            for form in options(token):
                column[form] = max(
                    ((value + restorer.score(prev, form), path + [form]) for prev, (value, path) in lattice[-1].items()),
                    key=lambda item: item[0],
                )
            lattice.append(column)
        restored = max(lattice[-1].values(), key=lambda item: item[0])[1]
        for before, after in zip(tokens, restored):
            if before != after:
                changes.append((before, after, "accents"))
        return restored

    # ------------------------------------------------------------------ entry point
    def __call__(self, question: str, names: list[str] = ()) -> Normalized:
        """``names``: place or product names of the business; their words are never "corrected"."""
        changes: list[tuple[str, str, str]] = []
        # Words written with a capital inside the sentence are names ("Long Biên", "Omo"): keep them.
        words = question.split()
        protect = {strip(w.strip(".,;:!?\"'“”()")) for w in words[1:] if w[:1].isupper()}
        protect |= {strip(w) for name in names for w in name.lower().split()}
        cleaned = self.clean(question)
        tokens = token_pattern.findall(cleaned)
        tokens = self.expand(tokens, changes)
        tokens = self.correct(tokens, changes, protect)
        tokens = self.real_words(tokens, changes, protect)
        tokens = self.accents(tokens, changes)
        text = " ".join(tokens)
        phrase = normalize(text)
        return Normalized(original=question, text=text, phrase=phrase, tokens=tokens, changes=changes,
                          amounts=read_amounts(plain_money(cleaned)))
