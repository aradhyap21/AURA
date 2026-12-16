from __future__ import annotations

from fastapi import APIRouter, Depends, Request, Response
from fastapi.responses import JSONResponse
from sqlalchemy import select
from sqlalchemy.orm import Session

from .. import models as m
from .. import schemas as s
from ..deps import current_user, get_db, json_body, owned_plan, owned_subject
from ..errors import invalid
from ..services.learning.plan import PlanInputTopic, build_plan
from ..services.learning.rules import topic_status
from ..views import plan_view, progress_of

router = APIRouter()
STALE = "The plan changed. Reload and try again."


def _latest(db: Session, subject_id: str) -> m.Plan | None:
    return db.scalar(select(m.Plan).where(m.Plan.subject_id == subject_id).order_by(m.Plan.created_at.desc()))


@router.get("/subjects/{subject_id}/plan")
def get_plan(subject_id: str, user: m.User = Depends(current_user), db: Session = Depends(get_db)):
    owned_subject(db, user, subject_id)
    plan = _latest(db, subject_id)
    if plan is None:
        return Response(status_code=204)
    return JSONResponse(plan_view(plan).model_dump(by_alias=True, mode="json"))


@router.post("/subjects/{subject_id}/plan", response_model=s.Plan, status_code=201)
async def create_plan(subject_id: str, request: Request, user: m.User = Depends(current_user), db: Session = Depends(get_db)):
    sub = owned_subject(db, user, subject_id)
    body = await json_body(request) or {}
    minutes = body.get("minutes")
    if isinstance(minutes, bool) or not isinstance(minutes, (int, float)) or minutes != minutes or abs(minutes) == float("inf"):
        raise invalid("Tell us how many minutes you have.")
    topics = [t for t in sub.topics if not t.archived]
    inputs = []
    for t in topics:
        p = progress_of(t)
        inputs.append(PlanInputTopic(t.id, t.title, t.priority, topic_status(p), p.unresolved_misconception))
    drafts = build_plan(inputs, minutes)
    titles = {t.id: t.title for t in topics}
    for old in list(sub.plans):
        db.delete(old)
    db.flush()
    plan = m.Plan(subject_id=sub.id, minutes=int(round(min(480, max(15, minutes)))))
    db.add(plan)
    for i, d in enumerate(drafts):
        plan.steps.append(m.PlanStep(topic_id=d.topic_id, title=titles[d.topic_id], minutes=d.minutes, label=d.label, order=i))
    db.commit()
    db.refresh(plan)
    return plan_view(plan)


@router.patch("/plans/{plan_id}", response_model=s.Plan)
async def update_plan(plan_id: str, request: Request, user: m.User = Depends(current_user), db: Session = Depends(get_db)):
    plan = owned_plan(db, user, plan_id)
    body = await json_body(request) or {}
    ids = [x.id for x in plan.steps]
    order, steps = body.get("order"), body.get("steps", [])
    if (not isinstance(order, list) or len(order) != len(ids) or len(set(map(str, order))) != len(ids)
            or not all(isinstance(x, str) and x in ids for x in order)):
        raise invalid(STALE)
    if not isinstance(steps, list) or not all(
            isinstance(x, dict) and x.get("id") in ids and isinstance(x.get("done"), bool) for x in steps):
        raise invalid(STALE)
    if len({x["id"] for x in steps}) != len(steps):
        raise invalid(STALE)
    by_id = {x.id: x for x in plan.steps}
    for x in steps:
        by_id[x["id"]].done = x["done"]
    for i, sid in enumerate(order):
        by_id[sid].order = i
    db.commit()
    db.refresh(plan)
    db.expire(plan, ["steps"])
    return plan_view(plan)
