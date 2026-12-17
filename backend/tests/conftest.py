import io

import pytest
from fastapi.testclient import TestClient

from backend.app.config import Settings
from backend.app.main import create_app


def make_settings(tmp_path, **kw) -> Settings:
    base = dict(DATABASE_URL=f"sqlite:///{tmp_path / 'test.db'}", STORAGE_DIR=str(tmp_path / "storage"), AI_PROVIDER="heuristic",
                WORKERS=0, SEED_DEMO_SUBJECT=True, ALLOW_DEMO_AUTH=True, ALLOW_DEMO_AUTH_IN_PROD=True, IMAGE_SIGNING_SECRET="test-secret",
                SUPABASE_JWT_SECRET="jwt-test-secret", NVIDIA_API_KEY="")
    base.update(kw)
    return Settings(**base)


@pytest.fixture
def client(tmp_path):
    app = create_app(make_settings(tmp_path))
    with TestClient(app) as c:
        yield c


def hdr(user: str = "alice") -> dict:
    return {"Authorization": f"Bearer demo.{user}"}


def docx_bytes(paragraphs: list[tuple[str, str]]) -> bytes:
    """paragraphs: [('h', 'Heading'), ('p', 'text'), ...]"""
    from docx import Document

    d = Document()
    for kind, text in paragraphs:
        d.add_heading(text, level=1) if kind == "h" else d.add_paragraph(text)
    buf = io.BytesIO()
    d.save(buf)
    return buf.getvalue()


def upload(client, subject_id, files: list[tuple[str, bytes, str]], user="alice"):
    """files: [(name, data, role)]"""
    parts = [("file", (n, io.BytesIO(d), "application/octet-stream")) for n, d, _ in files]
    data = {"role": [r for _, _, r in files]}
    return client.post(f"/api/subjects/{subject_id}/files", files=parts, data=data, headers=hdr(user))
