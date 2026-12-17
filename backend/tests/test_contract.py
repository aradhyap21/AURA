"""Hard-coded key sets copied from web/src/lib/api/types.ts. A mismatch means the frontend contract broke."""
from .conftest import hdr

TOPICS_RESPONSE = {"topics", "units", "missingSyllabusTopics", "rankingVersion"}
TOPIC_SUMMARY = {"id", "subjectId", "title", "priority", "unitId", "fileCount", "pastPaperCount", "progress", "status"}
TOPIC_PROGRESS = {"level", "streakCorrect", "streakWrong", "unresolvedMisconception", "answered", "complete"}
UNIT = {"id", "name", "order"}
TOPIC_DETAIL = TOPIC_SUMMARY | {"notes", "definitions", "howItsAsked", "pastPaperQuestions", "sources"}
SUBJECT = {"id", "name", "examDate", "examType", "createdAt", "counts", "files", "nextAction"}
SUBJECT_COUNTS = {"strong", "weak", "inProgress", "notTested", "topics"}
SUBJECT_FILES = {"total", "processing", "failed", "pages"}
SUBJECT_FILE = {"id", "subjectId", "name", "sizeBytes", "role", "kind", "pages", "stage", "progress", "detail", "error", "createdAt"}
SOURCE = {"id", "fileName", "locator", "imageUrl", "caption"}
USAGE = {"subjects", "askToday", "limits"}
LIMITS = {"subjects", "filesPerSubject", "pagesPerSubject", "fileSizeBytes", "askPerDay"}


def test_topics_response_keys(client):
    h = hdr()
    sid = client.get("/api/subjects", headers=h).json()[0]["id"]
    body = client.get(f"/api/subjects/{sid}/topics", headers=h).json()
    assert set(body) == TOPICS_RESPONSE
    for t in body["topics"]:
        assert set(t) == TOPIC_SUMMARY
        assert set(t["progress"]) == TOPIC_PROGRESS
    assert all(set(u) == UNIT for u in body["units"])
    assert all(set(x) == {"unitId", "title"} for x in body["missingSyllabusTopics"])
    assert [t["priority"] for t in body["topics"]] == sorted((t["priority"] for t in body["topics"]), key={"high": 0, "medium": 1, "low": 2}.get)
    assert len(body["topics"]) == 18 and body["rankingVersion"] == 1


def test_other_shapes(client):
    h = hdr()
    sub = client.get("/api/subjects", headers=h).json()[0]
    assert set(sub) == SUBJECT and set(sub["counts"]) == SUBJECT_COUNTS and set(sub["files"]) == SUBJECT_FILES
    files = client.get(f"/api/subjects/{sub['id']}/files", headers=h).json()
    assert all(set(f) == SUBJECT_FILE for f in files)
    tid = client.get(f"/api/subjects/{sub['id']}/topics", headers=h).json()["topics"][0]["id"]
    d = client.get(f"/api/topics/{tid}", headers=h).json()
    assert set(d) == TOPIC_DETAIL
    assert set(d["notes"][0]) == {"html", "source"} and set(d["notes"][0]["source"]) == {"sourceId", "label"}
    assert set(d["definitions"][0]) == {"term", "text", "source"}
    assert set(client.get(f"/api/sources/{d['sources'][0]['sourceId']}", headers=h).json()) == SOURCE
    u = client.get("/api/me/usage", headers=h).json()
    assert set(u) == USAGE and set(u["limits"]) == LIMITS
    assert u["limits"]["fileSizeBytes"] == 50 * 1024 * 1024


def test_error_body_shape(client):
    r = client.get("/api/subjects/nope", headers=hdr())
    assert r.status_code == 404 and set(r.json()) == {"code", "message"}
    r = client.get("/api/nope", headers=hdr())
    assert r.status_code == 404 and r.json()["code"] == "not_found"
