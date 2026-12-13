"""Train and evaluate the NLP layer (normalization, intent classifier, entity extractor).

    python -m agent.nlp_eval train            # fit the classifier on knowledge/nlp/intents-train.jsonl
    python -m agent.nlp_eval eval             # report on the held-out set, written to .local-run/nlp-report.md
    python -m agent.nlp_eval eval --llm       # also ask the LLM planner (needs OPENAI_API_KEY and a model)

The held-out set is ``knowledge/nlp/intents-test.jsonl`` (written by hand, with gold entities) plus
the how-to and off-topic questions of ``knowledge/eval/guides.jsonl``. Each question is scored as
written, typed like a chat message (no diacritics, shorthand) and with one typo per long word.
Runs offline in a few seconds; only ``--llm`` calls an API.
"""

import argparse
import asyncio
import json
import os
import random
import re
import statistics
import time
from collections import Counter
from datetime import date
from pathlib import Path

from . import corpus
from .contracts import normalize
from .diacritics import Restorer, has_diacritics, strip, word_pattern
from .intent import NaiveBayes, SoftmaxModel, extract, model_path
from .nlp_data import chat_style, train_path
from .textnorm import build

root = Path(__file__).resolve().parent.parent
test_path = root / "knowledge" / "nlp" / "intents-test.jsonl"
guides_path = root / "knowledge" / "eval" / "guides.jsonl"
report_path = root / ".local-run" / "nlp-report.md"
eval_today = date(2026, 12, 13)
eval_places = ["Chi nhánh Quận 1", "Chi nhánh Thủ Đức", "Chi nhánh Gò Vấp", "Chi nhánh Bình Thạnh",
               "Chi nhánh Tân Bình", "Chi nhánh Quận 7", "Cửa hàng Cầu Giấy", "Chi nhánh Biên Hòa",
               "Cửa hàng Hà Đông", "Chi nhánh Quận 3", "Kho tổng", "Kho Long Biên", "Kho Đà Nẵng"]


def load_jsonl(path: Path) -> list[dict]:
    return [json.loads(line) for line in path.open(encoding="utf-8") if line.strip()]


def test_rows() -> list[dict]:
    rows = load_jsonl(test_path)
    for row in load_jsonl(guides_path):
        off_topic = not row["gold"] and not re.search(r"(máy in|Shopee|hóa đơn điện tử)", row["question"])
        rows.append({"q": row["question"], "intent": "out_of_scope" if off_topic else "how_to", "entities": {},
                     "source": "guides"})
    return rows


def typo(text: str, rng: random.Random) -> str:
    """One slip (drop, double or swap a letter) in each word of five letters or more."""
    words = []
    for word in text.split():
        letters = [i for i, ch in enumerate(word) if ch.isalpha()]
        if len(letters) >= 5 and rng.random() < 0.6:
            i = rng.choice(letters[1:-1])
            kind = rng.choice(["drop", "double", "swap"])
            word = (word[:i] + word[i + 1:] if kind == "drop" else word[:i] + word[i] + word[i:] if kind == "double"
                    else word[:i] + word[i + 1] + word[i] + word[i + 2:])
        words.append(word)
    return " ".join(words)


def variants(rows: list[dict]) -> dict[str, list[tuple[str, dict]]]:
    rng = random.Random(2026)
    return {
        "as_written": [(r["q"], r) for r in rows],
        "chat_style": [(chat_style(r["q"], rng) if has_diacritics(r["q"]) else r["q"], r) for r in rows],
        "typos": [(typo(r["q"], rng), r) for r in rows],
    }


# ---------------------------------------------------------------- baselines
def keyword_intent(question: str) -> str | None:
    """What the regular-expression router recognises today (None: left to the LLM)."""
    from .main import other_tenants
    from .operations import action_command, forecast_question, guide_question
    from .records import simple_count
    from .stock import product_phrase

    phrase = normalize(question)
    if action_command(phrase):
        return "reassign_failed_delivery"
    if other_tenants.search(phrase):
        return "out_of_scope"
    if guide_question(phrase):
        return "how_to"
    if re.search(r"\bngay mai\b", phrase) and re.search(r"\b(lam gi|viec gi|viec can xu ly|lich giao)\b", phrase):
        return "tomorrow_deliveries"
    if forecast_question(phrase):
        return "stock_forecast"
    if re.search(r"\b(het hang|sap het|can nhap (them )?(nhung )?(gi|hang|mat hang|san pham))\b", phrase):
        return "stock_alerts"
    if product_phrase(question):
        return "product_stock"
    if re.search(r"\bso sanh\b", phrase) and re.search(r"\bchi nhanh\b", phrase):
        return "compare_branches"
    if re.search(r"\b(viec gi can xu ly|viec can xu ly|can xu ly viec gi)\b", phrase):
        return "today_attention"
    if simple_count(phrase):
        return "query_records"
    if re.search(r"\b(bao nhieu|co may|tong so|dem)\b", phrase) and re.search(r"\b(nhan vien|don hang|kho|chi nhanh)\b", phrase):
        return "business_metric"
    if re.search(r"\b(ton kho|kiem tra kho|check kho|loi nhuan|lai gop|doanh thu|doanh so)\b", phrase):
        return "business_metric"
    return None


# ---------------------------------------------------------------- metrics
def prf(gold: list[str], pred: list[str | None]) -> dict:
    labels = sorted(set(gold))
    per = {}
    for label in labels:
        tp = sum(1 for g, p in zip(gold, pred) if g == label and p == label)
        fp = sum(1 for g, p in zip(gold, pred) if g != label and p == label)
        fn = sum(1 for g, p in zip(gold, pred) if g == label and p != label)
        precision = tp / (tp + fp) if tp + fp else 0.0
        recall = tp / (tp + fn) if tp + fn else 0.0
        f1 = 2 * precision * recall / (precision + recall) if precision + recall else 0.0
        per[label] = {"precision": precision, "recall": recall, "f1": f1, "support": tp + fn}
    accuracy = sum(g == p for g, p in zip(gold, pred)) / len(gold)
    return {"accuracy": accuracy, "macro_f1": statistics.mean(v["f1"] for v in per.values()), "per_class": per}


no_period = {"stock_alerts", "stock_forecast", "product_stock", "document_lookup", "reassign_failed_delivery",
             "how_to", "out_of_scope", "supplier_debt", "today_attention", "tomorrow_deliveries"}
# an entity is scored only for the intents whose tool takes it
relevant = {
    "metric": {"business_metric", "compare_branches"}, "level": {"stock_alerts"}, "days": {"stock_forecast"},
    "product": {"product_stock"}, "resource": {"query_records"}, "report_kind": {"business_report"},
    "code": {"document_lookup", "reassign_failed_delivery"}, "limit": {"top_products", "business_report"},
    "slow": {"top_products"}, "amount_min": {"query_records"}, "amount_max": {"query_records"},
    "branches": {"compare_branches"},
}


def entity_scores(pairs: list[tuple[str, dict, dict]]) -> dict:
    keys = ["period", "location", "branches", "product", "metric", "level", "days", "code", "limit", "slow",
            "amount_min", "amount_max", "resource", "report_kind"]
    out = {}
    for key in keys:
        tp = fp = fn = 0
        for intent, gold, got in pairs:
            if key == "period" and intent in no_period or key == "location" and intent == "compare_branches":
                continue
            if key in relevant and intent not in relevant[key]:
                continue
            g, p = gold.get(key), got.get(key)
            if g is None and p is None:
                continue
            same = g is not None and p is not None and (
                normalize(str(g)) == normalize(str(p)) if key in {"location", "product"} else g == p)
            if same:
                tp += 1
            else:
                fp += p is not None and g is not None or (p is not None and g is None)
                fn += g is not None
        if tp + fp + fn:
            precision = tp / (tp + fp) if tp + fp else 0.0
            recall = tp / (tp + fn) if tp + fn else 0.0
            out[key] = {"precision": precision, "recall": recall,
                        "f1": 2 * precision * recall / (precision + recall) if precision + recall else 0.0,
                        "support": tp + fn}
    return out


def predicted_entities(entities, intent: str) -> dict:
    found = entities.as_dict()
    got = {k: found.get(k) for k in ["period", "product", "metric", "level", "days", "code", "limit", "slow",
                                     "amount_min", "amount_max", "resource", "report_kind"]}
    locations = found.get("locations") or []
    if intent == "compare_branches":
        got["branches"] = [re.sub(r"^(Chi nhánh|Cửa hàng) ", "", n) for n in locations] or None
    elif locations:
        got["location"] = re.sub(r"^(Chi nhánh|Cửa hàng) ", "", locations[0])
    return {k: v for k, v in got.items() if v is not None}


def restoration_accuracy(questions: list[str], restore) -> tuple[float, float]:
    words = right = sentences = whole = 0
    for question in questions:
        gold = [w.lower() for w in word_pattern.findall(question)]
        guess = word_pattern.findall(restore(" ".join(strip(w) for w in gold)).lower())
        if len(guess) != len(gold):
            guess = (guess + [""] * len(gold))[:len(gold)]
        words += len(gold)
        right += sum(a == b for a, b in zip(gold, guess))
        sentences += 1
        whole += gold == guess
    return right / words, whole / sentences


def restoration_pairs(pairs: list[tuple[str, str]], restore) -> tuple[float, float]:
    """Word and sentence accuracy of restore(typed) against the accented question."""
    words = right = whole = 0
    for typed, gold_text in pairs:
        gold = [w.lower() for w in word_pattern.findall(gold_text)]
        guess = [w.lower() for w in word_pattern.findall(restore(typed))]
        aligned = (guess + [""] * len(gold))[:len(gold)]
        words += len(gold)
        right += sum(a == b for a, b in zip(gold, aligned))
        whole += guess == gold
    return right / words, whole / len(pairs)


# ---------------------------------------------------------------- commands
def train(epochs: int) -> None:
    documents = corpus.load(include_drafts=True)
    rows = load_jsonl(train_path)
    normalizer = build(documents, [r["q"] for r in rows])
    phrases = [normalizer(r["q"]).phrase for r in rows]
    started = time.perf_counter()
    model = SoftmaxModel.train(phrases, [r["intent"] for r in rows], epochs=epochs)
    model.save(model_path, {"trained_on": len(rows), "epochs": epochs, "classes": len(model.classes),
                            "features": len(model.weights), "seconds": round(time.perf_counter() - started, 1)})
    print(f"trained on {len(rows)} questions, {len(model.weights)} features, "
          f"{time.perf_counter() - started:.1f}s -> {model_path.relative_to(root)}")


async def llm_intents(questions: list[str]) -> list[str | None]:
    import httpx

    from . import llm
    from .contracts import Question
    from .ikiot import Actor
    from .tools import Context, Planner

    key, model = os.getenv("OPENAI_API_KEY", "").strip(), (os.getenv("OPENAI_PLANNER_MODEL") or os.getenv(
        "OPENAI_RESPONSE_MODEL") or "").strip()
    if not key or not model:
        raise SystemExit("--llm needs OPENAI_API_KEY and OPENAI_PLANNER_MODEL")
    everything = frozenset({"dashboard.branch-performance", "reports.profit", "data.profit.read", "orders.read",
                            "inventory.read", "users.read", "warehouses.read", "branches.read", "deliveries.read",
                            "deliveries.assign", "reports.customers", "reports.employees", "reports.products",
                            "reports.inventory", "reports.purchases", "reports.sales", "reports.branches",
                            "customers.read", "suppliers.read", "products.read", "purchases.read", "returns.read",
                            "invoices.read", "payments.read", "cashbook.read", "promotions.read", "roles.read",
                            "stock-transfers.read", "stock-adjustments.read", "combos.read", "categories.read",
                            "brands.read", "cash-settlements.read"})
    out = []
    async with httpx.AsyncClient(base_url="https://api.openai.com/v1/", timeout=30,
                                 headers={"Authorization": f"Bearer {key}"}) as client:
        planner = Planner(client, model, llm.RateLimiter(0))
        for question in questions:
            ctx = Context(api=None, actor=Actor("eval", "eval", everything), request=Question(question=question),
                          search_guides=None, legacy=lambda *a: None, reassign=lambda *a: None)
            try:
                planned = await planner.plan(ctx, "eval")
            except Exception:  # noqa: BLE001 - one failed call must not stop the evaluation
                planned = None
            name = planned[0] if planned else None
            if name == "clarify":
                missing = (planned[1] or {}).get("missing")
                name = "out_of_scope" if missing == "out_of_scope" else "clarify"
            out.append({"management_analytics": None}.get(name, name))
    return out


def evaluate(use_llm: bool) -> tuple[str, dict[str, float]]:
    documents = corpus.load(include_drafts=True)
    train_rows = load_jsonl(train_path)
    rows = test_rows()
    normalizer = build(documents, [r["q"] for r in train_rows])
    model = SoftmaxModel.load()
    train_phrases_plain = [normalize(r["q"]) for r in train_rows]
    labels = [r["intent"] for r in train_rows]
    bayes = NaiveBayes().fit([normalizer(r["q"]).phrase for r in train_rows], labels)
    bayes_plain = NaiveBayes().fit(train_phrases_plain, labels)
    model_plain = SoftmaxModel.train(train_phrases_plain, labels, epochs=model.meta.get("epochs", 30))
    sets = variants(rows)
    lines = ["# Đánh giá tầng NLP của trợ lý", "",
             f"Tập kiểm thử giữ riêng: {len(rows)} câu ({sum(1 for r in rows if r.get('source') != 'guides')} câu "
             f"viết tay có nhãn thực thể, {sum(1 for r in rows if r.get('source') == 'guides')} câu hướng dẫn và "
             f"ngoài phạm vi lấy từ guides.jsonl). Tập huấn luyện: {len(train_rows)} câu sinh từ mẫu. "
             f"Mỗi câu được chấm ở ba dạng: như đã viết, gõ kiểu chat (bỏ dấu, viết tắt) và có lỗi gõ.", ""]

    # 1. intent classification
    lines += ["## 1. Nhận diện ý định", "",
              "| Phương pháp | Như đã viết (acc / macro-F1) | Kiểu chat | Lỗi gõ |", "|---|---|---|---|"]
    systems = {
        "Quy tắc từ khóa hiện có": lambda q: keyword_intent(q),
        "Quy tắc từ khóa + chuẩn hóa": lambda q: keyword_intent(normalizer(q).text),
        "Naive Bayes, không chuẩn hóa": lambda q: bayes_plain.classes[max(range(len(bayes_plain.classes)),
                                                                          key=lambda i: bayes_plain.proba(normalize(q))[i])],
        "Hồi quy logistic, không chuẩn hóa": lambda q: model_plain.classes[max(
            range(len(model_plain.classes)), key=lambda i: model_plain.proba(normalize(q))[i])],
        "Naive Bayes + chuẩn hóa": lambda q: bayes.classes[max(range(len(bayes.classes)),
                                                               key=lambda i: bayes.proba(normalizer(q).phrase)[i])],
        "Hồi quy logistic + chuẩn hóa (dùng trong hệ thống)": lambda q: model.classes[max(
            range(len(model.classes)), key=lambda i: model.proba(normalizer(q).phrase)[i])],
    }
    results = {}
    for name, system in systems.items():
        cells = []
        for variant, items in sets.items():
            gold = [r["intent"] for _q, r in items]
            pred = [system(q) for q, _r in items]
            score = prf(gold, pred)
            results[(name, variant)] = (score, pred)
            cells.append(f"{score['accuracy']:.1%} / {score['macro_f1']:.3f}")
        lines.append(f"| {name} | " + " | ".join(cells) + " |")
    if use_llm:
        cells = []
        for variant, items in sets.items():
            gold = [r["intent"] for _q, r in items]
            pred = asyncio.run(llm_intents([q for q, _r in items]))
            score = prf(gold, pred)
            cells.append(f"{score['accuracy']:.1%} / {score['macro_f1']:.3f}")
        lines.append("| LLM planner (gọi API) | " + " | ".join(cells) + " |")
    keyword_cover = sum(keyword_intent(q) is not None for q, _r in sets["as_written"]) / len(rows)
    lines += ["", f"Quy tắc từ khóa chỉ nhận diện được {keyword_cover:.0%} số câu; câu còn lại phải chuyển cho LLM "
              "(trong bảng tính là sai).", ""]

    best = "Hồi quy logistic + chuẩn hóa (dùng trong hệ thống)"
    score, pred = results[(best, "as_written")]
    metrics = {"intent.accuracy": score["accuracy"], "intent.macro_f1": score["macro_f1"],
               "intent.chat_macro_f1": results[(best, "chat_style")][0]["macro_f1"]}
    lines += ["### Theo từng ý định (hồi quy logistic + chuẩn hóa, câu như đã viết)", "",
              "| Ý định | Precision | Recall | F1 | Số câu |", "|---|---|---|---|---|"]
    for label, v in sorted(score["per_class"].items()):
        lines.append(f"| {label} | {v['precision']:.2f} | {v['recall']:.2f} | {v['f1']:.2f} | {v['support']} |")
    confusions = Counter((r["intent"], p) for (_q, r), p in zip(sets["as_written"], pred) if r["intent"] != p)
    if confusions:
        lines += ["", "Nhầm lẫn thường gặp: " + "; ".join(f"{g} → {p} ({n})" for (g, p), n in confusions.most_common(6))]

    # 2. router: coverage and precision of the calls made without the LLM
    from .intent import Router

    lines += ["", "## 2. Bộ định tuyến không cần LLM", "",
              "Câu được chạy thẳng khi xác suất ≥ ngưỡng và cách biệt với ý định thứ hai ≥ 0,3, đồng thời đủ tham số "
              "cho công cụ. Còn lại chuyển cho LLM planner.", "",
              "| Ngưỡng | Dạng câu | Tự xử lý | Đúng công cụ trong số tự xử lý |", "|---|---|---|---|"]
    for threshold in (0.6, 0.7, 0.8, 0.9):
        router = Router(normalizer, model, threshold=threshold)
        for variant, items in sets.items():
            handled = right = clarify = 0
            for q, r in items:
                analysis = router.analyze(q, eval_places, eval_today)
                planned = router.plan(analysis)
                if planned is None:
                    continue
                handled += 1
                if planned[0] == "clarify" and planned[1].get("missing") == "period":
                    clarify += 1
                    right += analysis.intent == r["intent"]
                else:
                    right += planned[0] == r["intent"] or (planned[0] == "clarify" and r["intent"] == "out_of_scope")
            lines.append(f"| {threshold:.1f} | {variant} | {handled / len(items):.1%} | "
                         f"{(right / handled if handled else 0):.1%} |")
            if threshold == 0.8 and variant == "as_written":
                metrics["router.coverage"] = handled / len(items)
                metrics["router.precision"] = right / handled if handled else 0.0

    # 3. entities
    lines += ["", "## 3. Trích thực thể (câu viết tay có nhãn)", "",
              "| Thực thể | Như đã viết P / R / F1 | Kiểu chat P / R / F1 | Số câu |", "|---|---|---|---|"]
    labelled = [r for r in rows if r.get("source") != "guides" and r["entities"]]
    from .textnorm import Normalized, plain_money, read_amounts

    def bare(text: str) -> Normalized:
        return Normalized(original=text, text=text, phrase=normalize(text), tokens=text.split(),
                          amounts=read_amounts(plain_money(text)))

    per_variant = {}
    for variant, make, prepare in (("as_written", lambda q, rng: q, normalizer),
                                   ("chat_bare", lambda q, rng: chat_style(q, rng), bare),
                                   ("chat_style", lambda q, rng: chat_style(q, rng), normalizer)):
        rng = random.Random(7)
        pairs = []
        for r in labelled:
            norm = prepare(make(r["q"], rng))
            got = predicted_entities(extract(norm, eval_places, eval_today), r["intent"])
            pairs.append((r["intent"], r["entities"], got))
        per_variant[variant] = entity_scores(pairs)
    lines[-2] = ("| Thực thể | Như đã viết P / R / F1 | Kiểu chat, không chuẩn hóa | Kiểu chat, có chuẩn hóa | Số câu |")
    lines[-1] = "|---|---|---|---|---|"
    fmt = lambda v: f"{v['precision']:.2f} / {v['recall']:.2f} / {v['f1']:.2f}"
    empty = {"precision": 0, "recall": 0, "f1": 0}
    metrics["entities.period_f1"] = per_variant["chat_style"]["period"]["f1"]
    for key, v in per_variant["as_written"].items():
        lines.append(f"| {key} | {fmt(v)} | {fmt(per_variant['chat_bare'].get(key, empty))} | "
                     f"{fmt(per_variant['chat_style'].get(key, empty))} | {v['support']} |")

    # 4. diacritics
    accented = [r["q"] for r in rows if has_diacritics(r["q"])]
    old = Restorer.from_documents(documents)
    word_old, sent_old = restoration_accuracy(accented, old.restore)
    word_new, sent_new = restoration_accuracy(accented, lambda text: normalizer(text).text)
    from .knowledge import expand

    rng = random.Random(11)
    chats = [(chat_style(q, rng), q) for q in accented]
    chat_old = restoration_pairs(chats, lambda text: old.restore(expand(normalize(text))))
    chat_new = restoration_pairs(chats, lambda text: normalizer(text).text)
    lines += ["", "## 4. Chuẩn hóa và khôi phục dấu", "",
              f"{len(accented)} câu kiểm thử có dấu. Dòng đầu: bỏ hết dấu rồi khôi phục. Dòng sau: chuyển sang kiểu chat "
              "(bỏ dấu và viết tắt như dt, cn, bn, sp, ncc) rồi đưa về câu chuẩn.", "",
              "| Đầu vào | Cách cũ: mở rộng viết tắt + bigram từ bài hướng dẫn | Chuẩn hóa mới |", "|---|---|---|",
              f"| Bỏ dấu (đúng theo từ / đúng cả câu) | {word_old:.1%} / {sent_old:.1%} | {word_new:.1%} / {sent_new:.1%} |",
              f"| Kiểu chat (đúng theo từ / đúng cả câu) | {chat_old[0]:.1%} / {chat_old[1]:.1%} | "
              f"{chat_new[0]:.1%} / {chat_new[1]:.1%} |"]
    metrics["chat.word_accuracy"] = chat_new[0]

    # 5. speed
    router = Router(normalizer, model)
    started = time.perf_counter()
    for q, _r in sets["chat_style"]:
        router.plan(router.analyze(q, eval_places, eval_today))
    per_question = (time.perf_counter() - started) * 1000 / len(rows)
    lines += ["", "## 5. Tốc độ", "",
              f"Chuẩn hóa, phân loại, trích thực thể và lập lời gọi công cụ: trung bình {per_question:.2f} ms một câu "
              f"trên CPU, không gọi mạng. Mô hình: {len(model.weights)} đặc trưng, {len(model.classes)} ý định.", ""]
    return "\n".join(lines), metrics


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("command", choices=["train", "eval", "all"])
    parser.add_argument("--epochs", type=int, default=30)
    parser.add_argument("--llm", action="store_true")
    parser.add_argument("--out", type=Path, default=report_path)
    parser.add_argument("--require", action="append", default=[], metavar="METRIC=MIN",
                        help="fail (exit 1) when a metric falls below MIN, e.g. intent.macro_f1=0.78")
    args = parser.parse_args()
    if args.command in {"train", "all"}:
        train(args.epochs)
    if args.command in {"eval", "all"}:
        report, metrics = evaluate(args.llm)
        args.out.parent.mkdir(parents=True, exist_ok=True)
        args.out.write_text(report, encoding="utf-8")
        print(report)
        failed = []
        for rule in args.require:
            name, _, minimum = rule.partition("=")
            if name not in metrics:
                raise SystemExit(f"unknown metric {name}; known: {', '.join(sorted(metrics))}")
            if metrics[name] < float(minimum):
                failed.append(f"{name} = {metrics[name]:.3f} < {minimum}")
        if failed:
            raise SystemExit("NLP regression: " + "; ".join(failed))
