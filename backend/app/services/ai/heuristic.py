"""Offline provider: extractive notes, cloze MCQs, template written prompts, keyword marking."""
from __future__ import annotations

import hashlib
import html as _html
import random
import re
from typing import Iterator

from ..learning.rules import PASS_MARK
from ..text import STOP, Terms, content_tokens, split_sentences, stem, tokens
from .base import DefinitionDraft, McqItem, NoteDraft, NotesResult, WrittenItem

_DEF_RE = re.compile(
    r"^(?:(?:A|An|The)\s+)?(?P<term>[A-Za-z][\w\-/ ]{1,48}?)\s+(?:is|are|means|refers to|is defined as|are defined as)\s+(?P<text>.{15,})$"
)
SHORT_ANSWER = "Write a few more lines. Aim for 4\u20136 in exam style."
_FILLERS = ["the scheduler", "the kernel", "a buffer", "a cache", "the compiler", "a queue", "the network", "a register"]


def _rng(*parts: str) -> random.Random:
    return random.Random(int(hashlib.md5("|".join(parts).encode()).hexdigest()[:8], 16))


def _good_sentences(text: str) -> list[str]:
    return [s for s in split_sentences(text) if 6 <= len(s.split()) <= 45]


def _bold(sentence: str, terms: list[str]) -> str:
    out = _html.escape(sentence, quote=False)
    done = 0
    for t in terms:
        if done == 2:
            break
        new, n = re.subn(rf"(?i)\b({re.escape(t)})\b", r"<b>\1</b>", out, count=1)
        if n:
            out, done = new, done + 1
    return out


def _find_form(sentence: str, term: str) -> str | None:
    m = re.search(rf"(?i)\b{re.escape(term)}\b", sentence)
    return m.group(0) if m else None


def _blank(sentence: str, term: str) -> str:
    return re.sub(rf"(?i)\b{re.escape(term)}\b", "______", sentence, count=1)


def _swap(sentence: str, term: str, other: str) -> str:
    return re.sub(rf"(?i)\b{re.escape(term)}\b", other, sentence, count=1)


def _swap_pool(terms: Terms, term: str, sentence: str) -> list[str]:
    ok = lambda t: t != term and stem(t) != stem(term) and not _find_form(sentence, t)  # noqa: E731
    first = [t for t in terms.ranked if ok(t)]
    return first + [t for t in terms.counts if t not in first and ok(t)]


class HeuristicProvider:
    name = "heuristic"

    # ---- notes ------------------------------------------------------------------------------
    def generate_notes(self, topic_text: str, title: str = "") -> NotesResult:
        sentences = _good_sentences(topic_text)
        terms = Terms(topic_text)
        ranked = sorted(range(len(sentences)), key=lambda i: -terms.score_sentence(sentences[i]))[:6]
        notes = []
        for i in sorted(ranked):
            s = sentences[i]
            in_s = [t for t in terms.ranked if _find_form(s, t)][:2]
            notes.append(NoteDraft(_bold(s, in_s), s))
        defs: list[DefinitionDraft] = []
        seen: set[str] = set()
        for s in split_sentences(topic_text):
            m = _DEF_RE.match(s.rstrip("."))
            if not m:
                continue
            term = m.group("term").strip()
            tw = term.lower().split()
            if len(tw) > 4 or term.lower() in STOP or term.lower() in seen or any(w in STOP and w != "of" for w in tw[1:]):
                continue
            seen.add(term.lower())
            defs.append(DefinitionDraft(term[0].upper() + term[1:], s, s))
            if len(defs) == 6:
                break
        asked = None
        if len(terms.ranked) >= 2:
            a, b = terms.display(terms.ranked[0]), terms.display(terms.ranked[1])
            asked = f"Exam questions on this topic usually ask you to define {a}, or to explain how {a} relates to {b}."
        return NotesResult(notes, defs, asked)

    # ---- MCQs -------------------------------------------------------------------------------
    def _pairs(self, sentences: list[str], terms: Terms) -> list[tuple[str, str]]:
        pairs: list[tuple[str, str]] = []
        order = sorted(sentences, key=lambda s: -terms.score_sentence(s))
        for rank in range(3):  # up to three different blanks per sentence, best first
            for s in order:
                cands = [t for t in terms.ranked if _find_form(s, t)]
                if len(cands) > rank:
                    pairs.append((s, cands[rank]))
        return pairs

    def _distractors(self, term: str, sentence: str, terms: Terms, rng: random.Random, k: int = 3) -> list[str]:
        pool = [t for t in terms.ranked if t != term and not _find_form(sentence, t) and stem(t) != stem(term)]
        if len(pool) < k:
            pool += [t for t in terms.counts if t not in pool and t != term and not _find_form(sentence, t) and stem(t) != stem(term)]
        rng.shuffle(pool)
        out = pool[:k]
        for f in _FILLERS:
            if len(out) >= k:
                break
            out.append(f)
        return out[:k]

    def generate_mcqs(self, topic_text: str, level: int, n: int, title: str = "") -> list[McqItem]:
        sentences = _good_sentences(topic_text)
        terms = Terms(topic_text)
        if not sentences or not terms.ranked:
            return []
        pairs = self._pairs(sentences, terms)
        offset = ((level - 1) * 2) % max(len(pairs), 1)
        pairs = pairs[offset:] + pairs[:offset]
        out: list[McqItem] = []
        seen: set[str] = set()
        label = title or "this topic"
        for s, term in pairs:
            if len(out) >= n:
                break
            rng = _rng(topic_text[:80], str(level), s, term)
            disp = terms.display(term)
            q: McqItem | None = None
            if level == 1:
                d = [terms.display(x) if x in terms.counts else x for x in self._distractors(term, s, terms, rng)]
                opts = [disp] + d
                q = self._mk(f"Complete the statement from your material: {_blank(s, term)}", opts, s,
                             f"The material says: \u201c{s}\u201d")
            elif level == 2:
                others = _swap_pool(terms, term, s)
                rng.shuffle(others)
                if len(others) < 3:
                    continue
                opts = [s] + [_swap(s, term, terms.display(o)) for o in others[:3]]
                q = self._mk(f"Which statement about {label} matches your material?", opts, s,
                             f"The correct statement uses \u201c{disp}\u201d as the material does: \u201c{s}\u201d")
            elif level == 3:
                ctx = next((x for x in sentences if x != s), None)
                d = [terms.display(x) if x in terms.counts else x for x in self._distractors(term, s, terms, rng)]
                prefix = f"{ctx} " if ctx else ""
                q = self._mk(f"Read this passage on {label}: \u201c{prefix}{_blank(s, term)}\u201d Which term fills the blank?",
                             [disp] + d, s, f"The material says: \u201c{s}\u201d")
            else:
                true_s = [x for x in sentences if x != s]
                rng.shuffle(true_s)
                true_s = true_s[:3]
                for pad in terms.ranked:
                    if len(true_s) >= 3:
                        break
                    true_s.append(f"The material discusses {terms.display(pad)}.")
                others = _swap_pool(terms, term, s)
                if not others:
                    continue
                bad = _swap(s, term, terms.display(others[rng.randrange(len(others))]))
                q = self._mk(f"Which of these statements about {label} is NOT supported by your material?",
                             [bad] + true_s[:3], s, f"The material actually says: \u201c{s}\u201d")
            key = (q.text + q.options[q.correct_index]) if q else ""
            if q and key not in seen and len(set(q.options)) == 4:
                seen.add(key)
                out.append(q)
        return out

    @staticmethod
    def _mk(text: str, opts: list[str], evidence: str, explanation: str) -> McqItem | None:
        if len(opts) != 4:
            return None
        rng = _rng(text)
        idx = list(range(4))
        rng.shuffle(idx)
        shuffled = [opts[i] for i in idx]
        return McqItem(text, shuffled, idx.index(0), explanation, evidence)

    # ---- written ----------------------------------------------------------------------------
    def generate_written(self, topic_text: str, level: int, title: str = "") -> WrittenItem:
        terms = Terms(topic_text)
        disp = [terms.display(t) for t in terms.ranked[:6]] or [title or "the topic"]
        a = disp[0]
        b = disp[1] if len(disp) > 1 else a
        label = title or a
        sentences = sorted(_good_sentences(topic_text), key=lambda s: -terms.score_sentence(s))[:3]
        reference = " ".join(sentences) or label
        if level == 5:
            prompt = f"Evaluate how important {a} is for understanding {label}. Compare it with {b} and justify your view."
            hint = "Give one strength, one limitation, then a verdict."
        else:
            prompt = f"Design a short worked example or scenario on {label} that uses {a} and {b}. Explain each step and why it works."
            hint = "Name each idea you use and say what it does."
        return WrittenItem(prompt, hint, reference, disp)

    def mark_written(self, prompt: str, text: str, reference: str, keywords: list[str] | None = None) -> tuple[float, str]:
        """With `keywords` this matches the frontend mock exactly: hits / total, +0.1 at 60 words, capped at 1."""
        words = text.split()
        if len(words) < 15:
            return 0.0, SHORT_ANSWER
        if keywords:
            lower = text.lower()
            missed = [k for k in keywords if k.lower() not in lower]
            score = (len(keywords) - len(missed)) / len(keywords)
            if len(words) >= 60:
                score += 0.1
            score = round(min(1.0, score), 2)
            fb = "Strong answer. You covered every key point." if not missed else f"You missed: {', '.join(missed)}. Work them into your answer."
            return score, fb
        kws = Terms(reference + " " + prompt).ranked[:8]
        ans = {stem(t) for t in content_tokens(text)}
        hit = [k for k in kws if stem(k) in ans]
        cov = len(hit) / len(kws) if kws else 0.5
        score = round(min(1.0, cov + (0.1 if len(words) >= 60 else 0.0)), 2)
        missing = [k for k in kws if k not in hit][:3]
        fb = "Good answer: you covered the key ideas." if score >= PASS_MARK else "You are on the right track."
        if missing:
            fb += f" Try to include: {', '.join(missing)}."
        return score, fb

    # ---- ask --------------------------------------------------------------------------------
    @staticmethod
    def retrieve(question: str, context: str, k: int = 2) -> list[str]:
        q = {stem(t) for t in content_tokens(question)}
        scored = []
        for i, s in enumerate(split_sentences(context)):
            o = len(q & {stem(t) for t in content_tokens(s)})
            if o:
                scored.append((-o, i, s))
        return [s for _, _, s in sorted(scored)[:k]]

    def answer(self, question: str, context: str, strict: bool) -> Iterator[str]:
        best = self.retrieve(question, context)
        if best:
            body = "From your notes: " + " ".join(best)
        elif strict:
            body = "I couldn't find that in your material for this topic. Try rephrasing, or turn off strict mode."
        else:
            body = ("This goes beyond your documents, so I can only give a short pointer: check your textbook or lecture "
                    "notes for this question.")
        words = re.findall(r"\S+\s*", body)
        step = max(1, len(words) // 8)
        for i in range(0, len(words), step):
            yield "".join(words[i:i + step])

    def describe_image(self, data: bytes) -> str | None:
        return None
