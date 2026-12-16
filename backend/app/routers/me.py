from __future__ import annotations

from fastapi import APIRouter, Depends, Response
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from .. import clock
from .. import models as m
from .. import schemas as s
from ..deps import current_user, get_db, get_storage
from ..services.storage import Storage
from ..services.learning.limits import LIMITS

router = APIRouter()


@router.get("/me/usage", response_model=s.Usage)
def usage(user: m.User = Depends(current_user), db: Session = Depends(get_db)):
    today = clock.today()
    n = db.scalar(select(func.count()).select_from(m.Subject).where(m.Subject.user_id == user.id)) or 0
    row = db.get(m.AskUsage, (user.id, today))
    return s.Usage(subjects=n, ask_today=row.count if row else 0, limits=s.Limits(
        subjects=LIMITS["subjects"], files_per_subject=LIMITS["filesPerSubject"], pages_per_subject=LIMITS["pagesPerSubject"],
        file_size_bytes=LIMITS["fileSizeBytes"], ask_per_day=LIMITS["askPerDay"]))


@router.delete("/me", status_code=204)
def delete_account(user: m.User = Depends(current_user), db: Session = Depends(get_db), storage: Storage = Depends(get_storage)):
    """Deletes every row (FK cascades) and every stored file. The same token afterwards gets a fresh, re-seeded user."""
    uid = user.id
    db.delete(user)
    db.commit()
    storage.delete_dir(uid)
    return Response(status_code=204)
