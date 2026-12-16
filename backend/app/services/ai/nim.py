"""NVIDIA NIM provider via the OpenAI SDK. Any failure falls back to the heuristic result for that call."""
from __future__ import annotations

import json
import logging
import re
from typing import Any, Callable, Iterator

from ..text import strip_tags
from .base import DefinitionDraft, McqItem, NoteDraft, NotesResult, WrittenItem
from .heuristic import HeuristicProvider

log = logging.getLogger("aura.ai")
_TAGS = re.compile(r"</?(?!b>|i>)[^>]*>")


def parse_json_object(raw: str) -> Any:
    """Strip code fences, take the first {...} or [...] block, parse it. Raises ValueError."""
    s = re.sub(r"^```(?:json)?\s*|\s*```$", "", raw.strip(), flags=re.IGNORECASE)
    for opener, closer in (("{", "}"), ("[", "]")):
        a, b = s.find(opener), s.rfind(closer)
        if a != -1 and b > a:
            try:
                return json.loads(s[a:b + 1])
            except json.JSONDecodeError:
                continue
    raise ValueError("no JSON found")


def _clean_html(h: str) -> str:
    return _TAGS.sub("", str(h))


class NimProvider:
    name = "nim"

    def __init__(self, api_key: str, model: str, base_url: str, client: Any | None = None):
        self.model = model
        self._fallback = HeuristicProvider()
        if client is None:
            from openai import OpenAI

            client = OpenAI(base_url=base_url, api_key=api_key, timeout=40, max_retries=1)
        self.client = client

    # -- plumbing ----------------------------------------------------------------------------
    def _chat(self, system: str, user: str) -> str:
        r = self.client.chat.completions.create(
            model=self.model, temperature=0.3, max_tokens=1800,
            messages=[{"role": "system", "content": system}, {"role": "user", "content": user}],
        )
        return r.choices[0].message.content or ""

    def _json(self, system: str, user: str, validate: Callable[[Any], Any]) -> Any:
        last: Exception | None = None
        for _ in range(2):  # retry once
            try:
                return validate(parse_json_object(self._chat(system, user + "\nReply with JSON only.")))
            except Exception as e:  # noqa: BLE001
                last = e
        raise ValueError(f"NIM output unusable: {last}")

    # -- interface ---------------------------------------------------------------------------
    def generate_notes(self, topic_text: str, title: str = "") -> NotesResult:
        def validate(d: dict) -> NotesResult:
            notes = [NoteDraft(_clean_html(n["html"]), n.get("evidence")) for n in d["notes"] if n.get("html")]
            defs = [DefinitionDraft(str(x["term"]), str(x["text"]), x.get("evidence")) for x in d.get("definitions", [])
                    if x.get("term") and x.get("text")]
            if not notes:
                raise ValueError("no notes")
            return NotesResult(notes[:8], defs[:8], d.get("how_its_asked") or None)

        try:
            return self._json(
                "You write concise exam-revision notes from the student's own material only.",
                f"Topic: {title}\nMaterial:\n{topic_text[:6000]}\n\nReturn {{\"notes\":[{{\"html\":\"one fact, only <b> and <i> tags\","
                "\"evidence\":\"verbatim sentence from the material\"}}],\"definitions\":[{\"term\":\"\",\"text\":\"\",\"evidence\":\"\"}],"
                "\"how_its_asked\":\"one sentence on how exams ask about this\"}. 4 to 6 notes, up to 5 definitions.",
                validate,
            )
        except Exception as e:  # noqa: BLE001
            log.warning("NIM notes failed, using heuristic: %s", e)
            return self._fallback.generate_notes(topic_text, title)

    def generate_mcqs(self, topic_text: str, level: int, n: int, title: str = "") -> list[McqItem]:
        names = {1: "Remember (recall a fact)", 2: "Understand (explain)", 3: "Apply (use in a new case)", 4: "Analyze (compare, find the flaw)"}

        def validate(d: Any) -> list[McqItem]:
            items = d["questions"] if isinstance(d, dict) else d
            out = []
            for q in items:
                opts = [str(o) for o in q["options"]]
                ci = int(q["correct_index"])
                if len(opts) != 4 or len(set(opts)) != 4 or not 0 <= ci < 4 or not q.get("text"):
                    continue
                out.append(McqItem(str(q["text"]), opts, ci, str(q.get("explanation", "")), q.get("evidence")))
            if not out:
                raise ValueError("no valid questions")
            return out[:n]

        try:
            return self._json(
                "You write multiple-choice questions for students, using only the supplied material.",
                f"Topic: {title}\nBloom level {level}: {names.get(level, '')}\nMaterial:\n{topic_text[:6000]}\n\n"
                f"Write {n} questions with 4 plausible options each. Return {{\"questions\":[{{\"text\":\"\",\"options\":[\"\",\"\",\"\",\"\"],"
                "\"correct_index\":0,\"explanation\":\"\",\"evidence\":\"verbatim sentence from the material\"}]}.",
                validate,
            )
        except Exception as e:  # noqa: BLE001
            log.warning("NIM mcqs failed, using heuristic: %s", e)
            return self._fallback.generate_mcqs(topic_text, level, n, title)

    def generate_written(self, topic_text: str, level: int, title: str = "") -> WrittenItem:
        kind = "Evaluate (judge and justify)" if level == 5 else "Create (design something new)"

        def validate(d: dict) -> WrittenItem:
            if not d.get("prompt"):
                raise ValueError("no prompt")
            return WrittenItem(str(d["prompt"]), str(d.get("hint", "")), str(d.get("reference", "")),
                               [str(k) for k in d.get("keywords", [])][:8])

        try:
            return self._json(
                "You write written-answer exam prompts from the student's material.",
                f"Topic: {title}\nLevel: {kind}\nMaterial:\n{topic_text[:6000]}\n\nReturn {{\"prompt\":\"\",\"hint\":\"\","
                "\"reference\":\"a model answer of 3 to 5 sentences\",\"keywords\":[\"key terms a good answer uses\"]}.",
                validate,
            )
        except Exception as e:  # noqa: BLE001
            log.warning("NIM written failed, using heuristic: %s", e)
            return self._fallback.generate_written(topic_text, level, title)

    def mark_written(self, prompt: str, text: str, reference: str, keywords: list[str] | None = None) -> tuple[float, str]:
        base_score, base_fb = self._fallback.mark_written(prompt, text, reference, keywords)
        if len(text.split()) < 15:
            return base_score, base_fb
        try:
            def validate(d: dict) -> tuple[float, str]:
                s = float(d["score"])
                if not 0 <= s <= 1:
                    raise ValueError("score range")
                return round(s, 2), str(d.get("feedback", ""))[:600]

            return self._json(
                "You mark a student's written answer fairly and kindly.",
                f"Question: {prompt}\nModel answer: {reference}\nStudent answer: {text[:4000]}\n\n"
                "Return {\"score\": number from 0 to 1, \"feedback\": \"two sentences, say what to add\"}.",
                validate,
            )
        except Exception as e:  # noqa: BLE001
            log.warning("NIM marking failed, using heuristic: %s", e)
            return base_score, base_fb

    def answer(self, question: str, context: str, strict: bool) -> Iterator[str]:
        rule = ("Answer ONLY from the material. If it is not there, say you could not find it."
                if strict else "Prefer the material; if it does not cover the question, answer briefly from general knowledge and say so.")
        got = False
        try:
            stream = self.client.chat.completions.create(
                model=self.model, temperature=0.2, max_tokens=700, stream=True,
                messages=[{"role": "system", "content": f"You are AURA, a study assistant. {rule}"},
                          {"role": "user", "content": f"Material:\n{context[:6000]}\n\nQuestion: {question}"}],
            )
            for ev in stream:
                piece = ev.choices[0].delta.content if ev.choices else None
                if piece:
                    got = True
                    yield piece
            if got:
                return
        except Exception as e:  # noqa: BLE001
            if got:  # the reader already has partial text: never splice a different answer onto it
                log.warning("NIM stream broke after partial output: %s", e)
                yield "\n\n(Answer interrupted. Try again.)"
                return
            log.warning("NIM answer failed, using heuristic: %s", e)
        yield from self._fallback.answer(question, context, strict)

    def describe_image(self, data: bytes) -> str | None:
        return None  # no vision model configured
