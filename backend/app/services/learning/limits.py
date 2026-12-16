"""Port of web/src/lib/learning/limits.ts."""
from __future__ import annotations

import os

LIMITS = {
    "subjects": 10,
    "filesPerSubject": 30,
    "pagesPerSubject": 300,
    "fileSizeBytes": 50 * 1024 * 1024,
    "askPerDay": 50,
}

ACCEPTED_EXTENSIONS = (".pdf", ".ppt", ".pptx", ".doc", ".docx", ".txt", ".jpg", ".jpeg", ".png")

MESSAGES = {
    "unsupported_type": "AURA can't read this file type yet. Use PDF, PowerPoint, Word, text or JPG/PNG.",
    "too_large": "This file is over 50 MB. Try splitting it or exporting a smaller PDF.",
    "too_many_files": "A subject can hold up to 30 files.",
    "too_many_pages": "This subject has reached 300 pages/slides.",
    "too_many_subjects": "You can have up to 10 subjects. Delete one to add another.",
    "ask_limit": "You've used today's 50 questions. Ask AURA resets at midnight.",
}


def check_file(name: str, size_bytes: int, existing_file_count: int) -> str | None:
    ext = os.path.splitext(name)[1].lower() if "." in name else ""
    if ext not in ACCEPTED_EXTENSIONS:
        return "unsupported_type"
    if size_bytes > LIMITS["fileSizeBytes"]:
        return "too_large"
    if existing_file_count >= LIMITS["filesPerSubject"]:
        return "too_many_files"
    return None


def rejection_message(r: str) -> str:
    return MESSAGES[r]
