"""Restore Vietnamese diacritics on questions typed without them.

Embedding models handle "lam sao chuyen kho" far worse than "làm sao chuyển kho": in the
evaluation, vector search found the right guide for 11% of no-diacritic questions versus 91% of
normal ones. Keyword search does not care (it compares accent-free text), so only the vector query
needs the restored form.

The model is a bigram language model counted from the knowledge base itself plus a short list of
everyday question words, decoded with Viterbi. Each accent-free token can only become an accented
form seen in that text, so the restorer never invents vocabulary; an unknown token stays as typed.
"""

import math
import re
import unicodedata
from collections import Counter, defaultdict

# Everyday words that questions use but help articles rarely contain.
seed_text = """
làm sao. làm thế nào. như thế nào. thế nào. ở đâu. chỗ nào. bao nhiêu. mấy. bao giờ. khi nào.
tại sao. vì sao. có không. có được không. được không. được không ạ. cho tôi hỏi. cho mình hỏi.
tôi muốn. mình muốn. muốn biết. cần làm gì. phải làm gì. làm gì. xem ở đâu. xem như thế nào.
hôm nay. hôm qua. ngày mai. tuần này. tuần trước. tháng này. tháng trước. năm nay. quý này.
của tôi. của mình. cửa hàng. chi nhánh. nhân viên. khách hàng. sản phẩm. đơn hàng. hàng hóa.
bị lỗi. không được. không thấy. chưa thấy. không hiện. bị sai. bị trừ. đã có. rồi mà. mà vẫn.
hướng dẫn. cách. cách nào. thì sao. còn thì sao. giúp tôi. giúp mình. nhé. với. và. hoặc.
rồi thì sao. thì làm gì. thì làm sao. thì làm thế nào. thì xử lý sao. thì sửa sao. thì ghi ở đâu.
thì báo ở đâu. thì nhập vào đâu. thì có được không. thì phải làm gì. sao tôi không. tại sao tôi.
những gì. có những. kiểu gì. ra sao. phần mềm. cài đặt. gọi điện. không thấy. chưa thấy đâu.
"""

word_pattern = re.compile(r"[^\W\d_]+|\d+", re.UNICODE)
sentence_break = re.compile(r"[.!?;:\n→()\[\]|*#>\"“”]+")


def strip(word: str) -> str:
    decomposed = unicodedata.normalize("NFD", word.lower().replace("đ", "d"))
    return "".join(ch for ch in decomposed if unicodedata.category(ch) != "Mn")


def has_diacritics(text: str) -> bool:
    lowered = text.lower()
    return "đ" in lowered or any(unicodedata.category(ch) == "Mn" for ch in unicodedata.normalize("NFD", lowered))


class Restorer:
    def __init__(self, texts: list[str], interpolation: float = 0.7):
        self.unigrams: Counter[str] = Counter()
        self.bigrams: Counter[tuple[str, str]] = Counter()
        self.forms: dict[str, Counter[str]] = defaultdict(Counter)
        for text in [*texts, seed_text]:
            for sentence in sentence_break.split(unicodedata.normalize("NFC", text.lower())):
                words = word_pattern.findall(sentence)
                for word in words:
                    self.unigrams[word] += 1
                    self.forms[strip(word)][word] += 1
                for left, right in zip(words, words[1:]):
                    self.bigrams[(left, right)] += 1
        self.total = sum(self.unigrams.values()) or 1
        self.interpolation = interpolation

    @classmethod
    def from_documents(cls, documents) -> "Restorer":
        texts = []
        for doc in documents:
            texts += [doc.title, *doc.aliases, doc.body]
        return cls(texts)

    def candidates(self, token: str) -> list[str]:
        forms = self.forms.get(token)
        return [form for form, _ in forms.most_common(6)] if forms else [token]

    def score(self, previous: str | None, word: str) -> float:
        unigram = (self.unigrams[word] + 0.1) / self.total
        if previous is None or not self.unigrams[previous]:
            return math.log(unigram)
        bigram = self.bigrams[(previous, word)] / self.unigrams[previous]
        return math.log(self.interpolation * bigram + (1 - self.interpolation) * unigram)

    def restore_tokens(self, tokens: list[str]) -> list[str]:
        if not tokens:
            return []
        # Viterbi over the accented forms of each token.
        lattice = [{form: (self.score(None, form), [form]) for form in self.candidates(tokens[0])}]
        for token in tokens[1:]:
            column = {}
            for form in self.candidates(token):
                column[form] = max(
                    ((value + self.score(prev, form), path + [form]) for prev, (value, path) in lattice[-1].items()),
                    key=lambda item: item[0],
                )
            lattice.append(column)
        return max(lattice[-1].values(), key=lambda item: item[0])[1]

    def restore(self, text: str) -> str:
        """Accented version of an accent-free question; text that already has diacritics is returned as is."""
        if has_diacritics(text):
            return text
        tokens = [strip(word) for word in word_pattern.findall(text)]
        return " ".join(self.restore_tokens(tokens))
