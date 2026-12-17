"""Pydantic models mirroring web/src/lib/api/types.ts. JSON is camelCase."""
from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field
from pydantic.alias_generators import to_camel


class Camel(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)


class TopicProgress(Camel):
    level: int
    streak_correct: int
    streak_wrong: int
    unresolved_misconception: bool
    answered: int
    complete: bool


class FileProgress(Camel):
    done: int
    total: int


class SubjectFile(Camel):
    id: str
    subject_id: str
    name: str
    size_bytes: int
    role: Literal["material", "past_paper", "syllabus"]
    kind: Literal["pdf", "pptx", "docx", "txt", "image"]
    pages: int
    stage: Literal["queued", "extracting", "ocr", "diagrams", "done", "failed"]
    progress: FileProgress | None
    detail: str
    error: str | None
    created_at: str


class SubjectCounts(Camel):
    strong: int
    weak: int
    in_progress: int
    not_tested: int
    topics: int


class SubjectFiles(Camel):
    total: int
    processing: int
    failed: int
    pages: int


class Subject(Camel):
    id: str
    name: str
    exam_date: str | None
    exam_type: str | None
    created_at: str
    counts: SubjectCounts
    files: SubjectFiles
    next_action: str | None


class SubjectCreate(Camel):
    name: str | None = None
    exam_date: str | None = None
    exam_type: str | None = None


class UploadRejection(Camel):
    name: str
    reason: str


class UploadResponse(Camel):
    accepted: list[SubjectFile]
    rejected: list[UploadRejection]


class TopicSummary(Camel):
    id: str
    subject_id: str
    title: str
    priority: Literal["high", "medium", "low"]
    unit_id: str | None
    file_count: int
    past_paper_count: int
    progress: TopicProgress
    status: Literal["not_tested", "weak", "in_progress", "strong"]


class Unit(Camel):
    id: str
    name: str
    order: int


class MissingSyllabusTopic(Camel):
    unit_id: str
    title: str


class TopicsResponse(Camel):
    topics: list[TopicSummary]
    units: list[Unit]
    missing_syllabus_topics: list[MissingSyllabusTopic]
    ranking_version: int


class SourceRef(Camel):
    source_id: str
    label: str


class NotePoint(Camel):
    html: str
    source: SourceRef | None


class Definition(Camel):
    term: str
    text: str
    source: SourceRef | None


class PastPaperQuestion(Camel):
    paper: str
    year: str | None
    text: str
    marks: int | None


class TopicDetail(TopicSummary):
    notes: list[NotePoint]
    definitions: list[Definition]
    how_its_asked: str | None
    past_paper_questions: list[PastPaperQuestion]
    sources: list[SourceRef]


class Source(Camel):
    id: str
    file_name: str
    locator: str
    image_url: str
    caption: str | None


class QuizQuestion(Camel):
    id: str
    level: int
    text: str
    options: list[str] = Field(min_length=4, max_length=4)


class AnswerRecord(Camel):
    question_id: str
    option_index: int
    confidence: int
    correct: bool
    misconception: bool


class QuizSummary(Camel):
    start_level: int
    end_level: int
    misconceptions: int
    written_available: bool


class QuizSession(Camel):
    id: str
    topic_id: str
    mode: Literal["quiz", "placement"]
    total: int
    index: int
    current: QuizQuestion | None
    answers: list[AnswerRecord]
    progress: TopicProgress
    finished: bool
    summary: QuizSummary | None


class AnswerResult(Camel):
    record: AnswerRecord
    correct_index: int
    explanation: str
    source: SourceRef | None
    progress: TopicProgress
    level_changed: Literal["up", "down"] | None
    session: QuizSession


class WrittenResult(Camel):
    score: float
    passed: bool
    feedback: str
    progress: TopicProgress


class WrittenQuestion(Camel):
    id: str
    topic_id: str
    level: Literal[5, 6]
    prompt: str
    hint: str
    result: WrittenResult | None = None


class RemediationStep(Camel):
    id: str
    title: str
    description: str


class Remediation(Camel):
    topic_id: str
    severity: Literal["critical", "weak", "moderate"]
    explanation: str
    misconception: str | None
    steps: list[RemediationStep]
    requiz_level: int


class PlanStep(Camel):
    id: str
    topic_id: str
    title: str
    minutes: int
    label: str
    done: bool


class Plan(Camel):
    id: str
    subject_id: str
    minutes: int
    created_at: str
    steps: list[PlanStep]


class Limits(Camel):
    subjects: int
    files_per_subject: int
    pages_per_subject: int
    file_size_bytes: int
    ask_per_day: int


class Usage(Camel):
    subjects: int
    ask_today: int
    limits: Limits
