"""SQLAlchemy models. See docs/architecture/data-model.md.

Extra columns beyond the data model (see backend/README.md): files.chunks_json, topics.origin,
topics.content_hash, topics.how_its_asked, topics.source_text, topics.remediation_json, definitions.order.
"""
from __future__ import annotations

from datetime import date, datetime, timezone
from uuid import uuid4

from sqlalchemy import JSON, Boolean, Date, DateTime, Float, ForeignKey, Index, Integer, String, Text, UniqueConstraint, text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .db import Base


def new_id() -> str:
    return uuid4().hex


def utcnow() -> datetime:
    return datetime.now(timezone.utc).replace(tzinfo=None)


def CASC(target, **kw):  # relationship that deletes children with the parent
    return relationship(target, cascade="all, delete-orphan", passive_deletes=True, **kw)


def fk(table: str, nullable: bool = False, ondelete: str = "CASCADE"):
    return mapped_column(String(40), ForeignKey(f"{table}.id", ondelete=ondelete), nullable=nullable, index=True)


class User(Base):
    __tablename__ = "users"
    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    email: Mapped[str | None] = mapped_column(String(255), nullable=True)
    name: Mapped[str | None] = mapped_column(String(255), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)
    subjects = CASC("Subject", back_populates="user")
    ask_usage = CASC("AskUsage")


class Subject(Base):
    __tablename__ = "subjects"
    id: Mapped[str] = mapped_column(String(40), primary_key=True, default=new_id)
    user_id: Mapped[str] = mapped_column(String(64), ForeignKey("users.id", ondelete="CASCADE"), index=True)
    name: Mapped[str] = mapped_column(String(200))
    exam_date: Mapped[str | None] = mapped_column(String(40), nullable=True)
    exam_type: Mapped[str | None] = mapped_column(String(100), nullable=True)
    ranking_version: Mapped[int] = mapped_column(Integer, default=0)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)
    user = relationship(User, back_populates="subjects")
    files = CASC("SubjectFile", order_by="SubjectFile.created_at")
    units = CASC("Unit", order_by="Unit.order")
    topics = CASC("Topic", order_by="Topic.created_at")
    missing = CASC("MissingSyllabusTopic")
    plans = CASC("Plan")


class SubjectFile(Base):
    __tablename__ = "files"
    id: Mapped[str] = mapped_column(String(40), primary_key=True, default=new_id)
    subject_id: Mapped[str] = fk("subjects")
    name: Mapped[str] = mapped_column(String(300))
    size_bytes: Mapped[int] = mapped_column(Integer, default=0)
    role: Mapped[str] = mapped_column(String(20), default="material")  # material | past_paper | syllabus
    kind: Mapped[str] = mapped_column(String(10))  # pdf | pptx | docx | txt | image
    pages: Mapped[int] = mapped_column(Integer, default=1)
    stage: Mapped[str] = mapped_column(String(12), default="queued")
    progress_done: Mapped[int | None] = mapped_column(Integer, nullable=True)
    progress_total: Mapped[int | None] = mapped_column(Integer, nullable=True)
    detail: Mapped[str] = mapped_column(String(300), default="Waiting in line")
    error: Mapped[str | None] = mapped_column(String(500), nullable=True)
    storage_path: Mapped[str] = mapped_column(String(600), default="")
    chunks_json: Mapped[list | None] = mapped_column(JSON, nullable=True)  # extracted text pieces, set when done
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)
    sources = CASC("Source", back_populates="file")


class Unit(Base):
    __tablename__ = "units"
    id: Mapped[str] = mapped_column(String(40), primary_key=True, default=new_id)
    subject_id: Mapped[str] = fk("subjects")
    name: Mapped[str] = mapped_column(String(300))
    order: Mapped[int] = mapped_column(Integer, default=1)


class Topic(Base):
    __tablename__ = "topics"
    id: Mapped[str] = mapped_column(String(40), primary_key=True, default=new_id)
    subject_id: Mapped[str] = fk("subjects")
    unit_id: Mapped[str | None] = fk("units", nullable=True, ondelete="SET NULL")
    title: Mapped[str] = mapped_column(String(300))
    norm_title: Mapped[str] = mapped_column(String(300), index=True)
    priority: Mapped[str] = mapped_column(String(8), default="medium")
    file_count: Mapped[int] = mapped_column(Integer, default=1)
    past_paper_count: Mapped[int] = mapped_column(Integer, default=0)
    base_score: Mapped[float] = mapped_column(Float, default=0.0)
    archived: Mapped[bool] = mapped_column(Boolean, default=False)
    origin: Mapped[str] = mapped_column(String(10), default="processed")  # processed | seed
    content_hash: Mapped[str | None] = mapped_column(String(64), nullable=True)
    how_its_asked: Mapped[str | None] = mapped_column(Text, nullable=True)
    source_text: Mapped[str] = mapped_column(Text, default="")  # topic material used for AI generation and Ask
    remediation_json: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)
    notes = CASC("NotePoint", order_by="NotePoint.order")
    definitions = CASC("Definition", order_by="Definition.order")
    past_questions = CASC("PastPaperQuestion")
    questions = CASC("QuestionBank")
    written = CASC("WrittenBank")
    progress = CASC("TopicProgressRow", uselist=False)
    quiz_sessions = CASC("QuizSession")
    written_sessions = CASC("WrittenSession")
    sources = relationship("Source", back_populates="topic", passive_deletes=True)


class MissingSyllabusTopic(Base):
    __tablename__ = "missing_syllabus_topics"
    id: Mapped[str] = mapped_column(String(40), primary_key=True, default=new_id)
    subject_id: Mapped[str] = fk("subjects")
    unit_id: Mapped[str | None] = fk("units", nullable=True, ondelete="SET NULL")
    title: Mapped[str] = mapped_column(String(300))


class Source(Base):
    __tablename__ = "sources"
    id: Mapped[str] = mapped_column(String(40), primary_key=True, default=new_id)
    file_id: Mapped[str] = fk("files")
    topic_id: Mapped[str | None] = fk("topics", nullable=True, ondelete="SET NULL")
    locator: Mapped[str] = mapped_column(String(60))  # "slide 14", "page 3"
    label: Mapped[str] = mapped_column(String(100))  # "L3 · s14"
    image_path: Mapped[str | None] = mapped_column(String(600), nullable=True)  # "static:slides/x.svg" or storage-relative
    caption: Mapped[str | None] = mapped_column(Text, nullable=True)
    file = relationship(SubjectFile, back_populates="sources")
    topic = relationship(Topic, back_populates="sources")


def _src():
    return mapped_column(String(40), ForeignKey("sources.id", ondelete="SET NULL"), nullable=True)


class NotePoint(Base):
    __tablename__ = "note_points"
    id: Mapped[str] = mapped_column(String(40), primary_key=True, default=new_id)
    topic_id: Mapped[str] = fk("topics")
    order: Mapped[int] = mapped_column(Integer, default=0)
    html: Mapped[str] = mapped_column(Text)
    source_id: Mapped[str | None] = _src()
    source = relationship(Source)


class Definition(Base):
    __tablename__ = "definitions"
    id: Mapped[str] = mapped_column(String(40), primary_key=True, default=new_id)
    topic_id: Mapped[str] = fk("topics")
    order: Mapped[int] = mapped_column(Integer, default=0)
    term: Mapped[str] = mapped_column(String(300))
    text: Mapped[str] = mapped_column(Text)
    source_id: Mapped[str | None] = _src()
    source = relationship(Source)


class PastPaperQuestion(Base):
    __tablename__ = "past_paper_questions"
    id: Mapped[str] = mapped_column(String(40), primary_key=True, default=new_id)
    topic_id: Mapped[str] = fk("topics")
    paper: Mapped[str] = mapped_column(String(300))
    year: Mapped[str | None] = mapped_column(String(10), nullable=True)
    text: Mapped[str] = mapped_column(Text)
    marks: Mapped[int | None] = mapped_column(Integer, nullable=True)


class QuestionBank(Base):
    __tablename__ = "question_bank"
    id: Mapped[str] = mapped_column(String(40), primary_key=True, default=new_id)
    topic_id: Mapped[str] = fk("topics")
    level: Mapped[int] = mapped_column(Integer)  # 1..4
    text: Mapped[str] = mapped_column(Text)
    options: Mapped[list] = mapped_column(JSON)
    correct_index: Mapped[int] = mapped_column(Integer)
    explanation: Mapped[str] = mapped_column(Text, default="")
    source_id: Mapped[str | None] = _src()
    used_count: Mapped[int] = mapped_column(Integer, default=0)
    source = relationship(Source)


class WrittenBank(Base):
    __tablename__ = "written_bank"
    id: Mapped[str] = mapped_column(String(40), primary_key=True, default=new_id)
    topic_id: Mapped[str] = fk("topics")
    level: Mapped[int] = mapped_column(Integer)  # 5 | 6
    prompt: Mapped[str] = mapped_column(Text)
    hint: Mapped[str] = mapped_column(Text, default="")
    reference: Mapped[str] = mapped_column(Text, default="")
    keywords: Mapped[list] = mapped_column(JSON, default=list)


class TopicProgressRow(Base):
    __tablename__ = "topic_progress"
    topic_id: Mapped[str] = mapped_column(String(40), ForeignKey("topics.id", ondelete="CASCADE"), primary_key=True)
    user_id: Mapped[str] = mapped_column(String(64), ForeignKey("users.id", ondelete="CASCADE"), index=True)
    level: Mapped[int] = mapped_column(Integer, default=1)
    streak_correct: Mapped[int] = mapped_column(Integer, default=0)
    streak_wrong: Mapped[int] = mapped_column(Integer, default=0)
    unresolved_misconception: Mapped[bool] = mapped_column(Boolean, default=False)
    answered: Mapped[int] = mapped_column(Integer, default=0)
    complete: Mapped[bool] = mapped_column(Boolean, default=False)


class QuizSession(Base):
    __tablename__ = "quiz_sessions"
    __table_args__ = (
        # at most one active session per (user, topic): a concurrent second start hits this and resumes the first
        Index("uq_quiz_active", "user_id", "topic_id", unique=True,
              sqlite_where=text("finished = 0"), postgresql_where=text("finished = false")),
    )
    id: Mapped[str] = mapped_column(String(40), primary_key=True, default=new_id)
    topic_id: Mapped[str] = fk("topics")
    user_id: Mapped[str] = mapped_column(String(64), ForeignKey("users.id", ondelete="CASCADE"), index=True)
    mode: Mapped[str] = mapped_column(String(12))
    total: Mapped[int] = mapped_column(Integer)
    idx: Mapped[int] = mapped_column(Integer, default=0)
    current_question_id: Mapped[str | None] = mapped_column(String(40), nullable=True)
    finished: Mapped[bool] = mapped_column(Boolean, default=False)
    start_level: Mapped[int] = mapped_column(Integer, default=1)
    end_level: Mapped[int | None] = mapped_column(Integer, nullable=True)
    misconceptions: Mapped[int] = mapped_column(Integer, default=0)
    written_available: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)
    answers = CASC("QuizAnswer", order_by="QuizAnswer.position")


class QuizAnswer(Base):
    """One row per answer. A question may repeat inside a session once the pool cycles (R6), so (session, position) is the key."""
    __tablename__ = "quiz_answers"
    __table_args__ = (UniqueConstraint("session_id", "position", name="uq_answer_position"),)
    id: Mapped[str] = mapped_column(String(40), primary_key=True, default=new_id)
    session_id: Mapped[str] = fk("quiz_sessions")
    question_id: Mapped[str] = mapped_column(String(40))
    position: Mapped[int] = mapped_column(Integer, default=0)  # answer index inside the session
    option_index: Mapped[int] = mapped_column(Integer)
    confidence: Mapped[int] = mapped_column(Integer)
    correct: Mapped[bool] = mapped_column(Boolean)
    misconception: Mapped[bool] = mapped_column(Boolean, default=False)
    result_json: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)


class WrittenSession(Base):
    __tablename__ = "written_sessions"
    id: Mapped[str] = mapped_column(String(40), primary_key=True, default=new_id)
    topic_id: Mapped[str] = fk("topics")
    user_id: Mapped[str] = mapped_column(String(64), ForeignKey("users.id", ondelete="CASCADE"), index=True)
    bank_id: Mapped[str] = mapped_column(String(40))
    level: Mapped[int] = mapped_column(Integer)
    text: Mapped[str | None] = mapped_column(Text, nullable=True)
    score: Mapped[float | None] = mapped_column(Float, nullable=True)
    passed: Mapped[bool | None] = mapped_column(Boolean, nullable=True)
    feedback: Mapped[str | None] = mapped_column(Text, nullable=True)
    progress_json: Mapped[dict | None] = mapped_column(JSON, nullable=True)  # progress after marking, for idempotent replays
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)


class Plan(Base):
    __tablename__ = "plans"
    id: Mapped[str] = mapped_column(String(40), primary_key=True, default=new_id)
    subject_id: Mapped[str] = fk("subjects")
    minutes: Mapped[int] = mapped_column(Integer)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)
    steps = CASC("PlanStep", order_by="PlanStep.order")


class PlanStep(Base):
    __tablename__ = "plan_steps"
    id: Mapped[str] = mapped_column(String(40), primary_key=True, default=new_id)
    plan_id: Mapped[str] = fk("plans")
    topic_id: Mapped[str] = fk("topics")
    title: Mapped[str] = mapped_column(String(300))
    minutes: Mapped[int] = mapped_column(Integer)
    label: Mapped[str] = mapped_column(String(100))
    done: Mapped[bool] = mapped_column(Boolean, default=False)
    order: Mapped[int] = mapped_column(Integer, default=0)


class AskUsage(Base):
    __tablename__ = "ask_usage"
    user_id: Mapped[str] = mapped_column(String(64), ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    day: Mapped[date] = mapped_column(Date, primary_key=True)
    count: Mapped[int] = mapped_column(Integer, default=0)
