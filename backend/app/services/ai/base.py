"""AI provider interface (docs/architecture/backend-design.md section 7)."""
from __future__ import annotations

from dataclasses import dataclass, field
from typing import Iterator, Protocol


@dataclass
class NoteDraft:
    html: str  # only <b> and <i>
    evidence: str | None = None  # plain sentence from the material this note came from


@dataclass
class DefinitionDraft:
    term: str
    text: str
    evidence: str | None = None


@dataclass
class NotesResult:
    notes: list[NoteDraft] = field(default_factory=list)
    definitions: list[DefinitionDraft] = field(default_factory=list)
    how_its_asked: str | None = None


@dataclass
class McqItem:
    text: str
    options: list[str]  # exactly 4
    correct_index: int
    explanation: str
    evidence: str | None = None  # sentence used to pick the source


@dataclass
class WrittenItem:
    prompt: str
    hint: str
    reference: str
    keywords: list[str]


class AIProvider(Protocol):
    name: str

    def generate_notes(self, topic_text: str, title: str = "") -> NotesResult: ...
    def generate_mcqs(self, topic_text: str, level: int, n: int, title: str = "") -> list[McqItem]: ...
    def generate_written(self, topic_text: str, level: int, title: str = "") -> WrittenItem: ...
    def mark_written(self, prompt: str, text: str, reference: str, keywords: list[str] | None = None) -> tuple[float, str]: ...
    def answer(self, question: str, context: str, strict: bool) -> Iterator[str]: ...
    def describe_image(self, data: bytes) -> str | None: ...
