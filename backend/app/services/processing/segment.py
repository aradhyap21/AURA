"""Turn extracted chunks into topic drafts, plus past-paper and syllabus parsing (pure functions)."""
from __future__ import annotations

import hashlib
import re
from dataclasses import dataclass, field

from ..text import Terms, content_tokens, norm_title, split_sentences, stem


@dataclass
class Ev:
    sentence: str
    file_id: str
    chunk: dict  # {"locator","short","page"}


@dataclass
class Draft:
    title: str
    evs: list[Ev] = field(default_factory=list)
    keywords: list[str] = field(default_factory=list)

    @property
    def text(self) -> str:
        return " ".join(e.sentence for e in self.evs)

    @property
    def words(self) -> int:
        return sum(len(e.sentence.split()) for e in self.evs)

    def hash(self) -> str:
        return hashlib.sha1("\n".join(sorted(e.sentence for e in self.evs)).encode()).hexdigest()


MAX_TOPICS = 25
MIN_SECTION_WORDS = 15


def clean_title(t: str) -> str:
    t = re.sub(r"^\s*(?:unit|module|chapter|section)?\s*\d+(?:\.\d+)*[.):\-]?\s+", "", t.strip(), flags=re.IGNORECASE)
    t = t.strip(" :-\u2013\u2014")
    if t.isupper() and len(t) > 3:
        t = t.title()
    return (t[:90] or "Untitled topic")


def _title_from_terms(text: str) -> str:
    terms = Terms(text)
    picks = [terms.display(t) for t in terms.ranked[:2]]
    return " & ".join(p[0].upper() + p[1:] if not p.isupper() else p for p in picks) or "General ideas"


def segment(files: list[tuple[str, list[dict]]]) -> list[Draft]:
    """files: [(file_id, chunks)] in upload order."""
    sections: dict[str, Draft] = {}
    order: list[str] = []
    n_untitled = 0

    def add(key: str, title: str, ev: Ev):
        if key not in sections:
            sections[key] = Draft(title)
            order.append(key)
        sections[key].evs.append(ev)

    for file_id, chunks in files:
        has_headings = any(ln.startswith("# ") for c in chunks for ln in c["text"].split("\n"))
        cur_key: str | None = None
        win_key: str | None = None
        win_words = 0
        for c in chunks:
            for ln in c["text"].split("\n"):
                if not ln.strip():
                    continue
                if ln.startswith("# "):
                    title = clean_title(ln[2:])
                    cur_key = norm_title(title) or None
                    if cur_key and cur_key not in sections:
                        sections[cur_key] = Draft(title)
                        order.append(cur_key)
                    continue
                for s in split_sentences(ln):
                    ev = Ev(s, file_id, c)
                    if has_headings and cur_key:
                        add(cur_key, "", ev)
                    else:  # flat text: windows of about 150 words, titled later from their own key terms
                        if win_key is None or win_words >= 150:
                            n_untitled += 1
                            win_key, win_words = f"__win{n_untitled}", 0
                        add(win_key, "", ev)
                        win_words += len(s.split())
    drafts = [sections[k] for k in order if sections[k].evs]
    for d in drafts:
        if not d.title:
            d.title = _title_from_terms(d.text)
    return _merge_small(drafts)


def _merge_small(drafts: list[Draft]) -> list[Draft]:
    out: list[Draft] = []
    carry: list[Ev] = []
    for d in drafts:
        if carry:
            d.evs = carry + d.evs
            carry = []
        if d.words < MIN_SECTION_WORDS:
            if out:
                out[-1].evs.extend(d.evs)
            else:
                carry = d.evs
            continue
        out.append(d)
    if carry and not out:
        out.append(Draft(_title_from_terms(" ".join(e.sentence for e in carry)), carry))
    while len(out) > MAX_TOPICS:
        i = min(range(len(out)), key=lambda j: out[j].words)
        tgt = i - 1 if i > 0 else 1
        out[tgt].evs.extend(out[i].evs)
        del out[i]
    for d in out:
        d.keywords = Terms(d.text).ranked[:10]
    return out


def semantic_topics(files: list[tuple[str, list[dict]]]) -> list[Draft] | None:
    """Optional: aura_core's embedding/clustering pipeline. Returns None when it is unavailable or fails."""
    try:
        from aura_core.topics import parse_topics

        evs = [Ev(s, fid, c) for fid, chunks in files for c in chunks for ln in c["text"].split("\n")
               if not ln.startswith("# ") for s in split_sentences(ln)]
        if len(evs) < 40:
            return None
        topics = parse_topics("\n".join(e.sentence for e in evs))
        if len(topics) < 2:
            return None
        drafts = [Draft(clean_title(t.title), [], list(t.keywords)) for t in topics]
        keysets = [{stem(w) for w in content_tokens(d.title + " " + " ".join(d.keywords))} for d in drafts]
        for e in evs:
            toks = {stem(w) for w in content_tokens(e.sentence)}
            best = max(range(len(drafts)), key=lambda i: len(toks & keysets[i]))
            if toks & keysets[best]:
                drafts[best].evs.append(e)
        return [d for d in drafts if d.words >= MIN_SECTION_WORDS] or None
    except Exception:  # noqa: BLE001  (missing NLTK data, no sklearn, ...)
        return None


# ---- past papers ----------------------------------------------------------------------------

_Q_START = re.compile(r"^\s*(?:Q\.?\s*)?(\d{1,2})[.)]\s+(.*)$", re.IGNORECASE)
_MARKS = re.compile(r"[\[(]\s*(\d{1,2})\s*marks?\s*[\])]", re.IGNORECASE)


def split_questions(text: str) -> list[tuple[str, int | None]]:
    qs: list[list[str]] = []
    for ln in text.split("\n"):
        ln = ln[2:] if ln.startswith("# ") else ln
        m = _Q_START.match(ln)
        if m:
            qs.append([m.group(2).strip()])
        elif qs and ln.strip():
            qs[-1].append(ln.strip())
    out = []
    for parts in qs:
        t = " ".join(parts).strip()
        mk = _MARKS.search(t)
        marks = int(mk.group(1)) if mk else None
        t = _MARKS.sub("", t).strip()
        if len(t.split()) >= 3:
            out.append((t, marks))
    return out


def match_topic(text: str, topics: list[tuple[str, set[str]]], min_overlap: int = 2, min_ratio: float = 0.0) -> int | None:
    """topics: [(id-less title, keyword stems)] -> index of best topic by keyword overlap."""
    toks = {stem(w) for w in content_tokens(text)}
    best, best_n = None, 0
    for i, (_, kw) in enumerate(topics):
        n = len(toks & kw)
        if n > best_n:
            best, best_n = i, n
    return best if best is not None and best_n >= min_overlap and best_n / max(len(toks), 1) >= min_ratio else None


# ---- syllabus -------------------------------------------------------------------------------

_UNIT = re.compile(r"^\s*(?:unit|module)\s+(\d+|[ivx]+)\s*[:.\-\u2013\u2014]?\s*(.*)$", re.IGNORECASE)


def parse_syllabus(text: str) -> list[tuple[str, list[str]]]:
    """-> [(unit name, [syllabus topic lines])]"""
    units: list[tuple[str, list[str]]] = []
    pending_title = False
    for raw in text.split("\n"):
        ln = (raw[2:] if raw.startswith("# ") else raw).strip()
        if not ln:
            continue
        m = _UNIT.match(ln)
        if m:
            title = m.group(2).strip()
            units.append((title or f"Unit {m.group(1)}", []))
            pending_title = not title
            continue
        if not units:
            continue
        if pending_title:
            units[-1] = (ln, units[-1][1])
            pending_title = False
            continue
        for item in re.split(r"[;\u2022]|\s{2,}", re.sub(r"^[\-*\u2022\d.)\s]+", "", ln)):
            item = item.strip(" ,.")
            if len(item) >= 3:
                units[-1][1].append(item)
    return units
