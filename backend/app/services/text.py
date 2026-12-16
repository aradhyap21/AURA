"""Small, dependency-free text helpers shared by processing and the heuristic AI provider."""
from __future__ import annotations

import html
import math
import re
from collections import Counter

STOP = set("""
a about above after again against all also am an and any are as at be because been before being below between both but by can
could did do does doing down during each few for from further had has have having he her here hers him his how i if in into is it
its just me more most my no nor not now of off on once only or other our out over own same she should so some such than that the
their them then there these they this those through to too under until up very was we were what when where which while who whom why
will with would you your yours may might must shall one two three first second third also use used using example figure table
slide page chapter lecture however therefore thus etc eg ie via per upon within without among across often usually generally
""".split())

_SENT_SPLIT = re.compile(r"(?<=[.!?])\s+(?=[A-Z0-9\"'(\[])")
_WORD = re.compile(r"[A-Za-z][A-Za-z0-9'\-]*")


def split_sentences(text: str) -> list[str]:
    out: list[str] = []
    for para in re.split(r"\n+", text):
        para = re.sub(r"\s+", " ", para).strip()
        if not para:
            continue
        for s in _SENT_SPLIT.split(para):
            s = s.strip()
            if len(s.split()) >= 4:
                out.append(s)
    return out


def tokens(text: str) -> list[str]:
    return [w.lower() for w in _WORD.findall(text)]


def content_tokens(text: str) -> list[str]:
    return [w for w in tokens(text) if len(w) >= 3 and w not in STOP]


def stem(w: str) -> str:
    return w[:5]


def norm_title(title: str) -> str:
    return " ".join(re.sub(r"[^a-z0-9 ]+", " ", title.lower()).split())


def title_similarity(a: str, b: str) -> float:
    from difflib import SequenceMatcher

    a, b = norm_title(a), norm_title(b)
    if not a or not b:
        return 0.0
    if a in b or b in a:
        return 1.0
    return SequenceMatcher(None, a, b).ratio()


def overlap(a_tokens: set[str], b_tokens: set[str]) -> int:
    return len({stem(t) for t in a_tokens} & {stem(t) for t in b_tokens})


def strip_tags(s: str) -> str:
    return html.unescape(re.sub(r"<[^>]+>", "", s))


class Terms:
    """Key terms of a text with display forms."""

    def __init__(self, text: str, top: int = 30):
        counts: Counter[str] = Counter()
        forms: dict[str, Counter[str]] = {}
        for w in _WORD.findall(text):
            lw = w.lower()
            if len(lw) < 4 or lw in STOP:
                continue
            counts[lw] += 1
            forms.setdefault(lw, Counter())[w] += 1
        self.counts = counts
        ranked = sorted(counts, key=lambda t: (-counts[t], -len(t), t))
        self.ranked = ranked[:top]
        self._forms = forms

    def display(self, term: str) -> str:
        f = self._forms.get(term)
        if not f:
            return term
        best = f.most_common(1)[0][0]
        return best if best.isupper() and len(best) > 1 else term

    def score_sentence(self, sentence: str) -> float:
        toks = [t for t in tokens(sentence) if t in self.counts]
        if not toks:
            return 0.0
        return sum(self.counts[t] for t in toks) / math.sqrt(len(tokens(sentence)) + 1)
