from .conftest import hdr


def test_no_token_is_401(client):
    r = client.get("/api/subjects")
    assert r.status_code == 401
    assert r.json()["code"] == "unauthorized"
    assert client.get("/api/subjects", headers={"Authorization": "Bearer nonsense"}).status_code == 401


def test_health_needs_no_auth(client):
    assert client.get("/api/health").json() == {"status": "ok"}


def test_seed_lists_one_subject_with_weak_topics(client):
    subs = client.get("/api/subjects", headers=hdr()).json()
    assert len(subs) == 1
    assert subs[0]["name"] == "Operating Systems"
    assert subs[0]["counts"]["weak"] >= 2
    assert subs[0]["counts"]["weak"] == 2  # R2
    assert subs[0]["nextAction"] == "2 weak topics"
    assert subs[0]["files"]["pages"] <= 250  # R7


def test_create_validates_and_limits(client):
    h = hdr()
    assert client.post("/api/subjects", json={"name": "  "}, headers=h).status_code == 400
    r = client.post("/api/subjects", json={"name": "Maths", "examDate": None, "examType": None}, headers=h)
    assert r.status_code == 201 and r.json()["counts"]["topics"] == 0
    for i in range(8):  # seed + Maths + 8 = 10
        assert client.post("/api/subjects", json={"name": f"S{i}"}, headers=h).status_code == 201
    r = client.post("/api/subjects", json={"name": "11th"}, headers=h)
    assert r.status_code == 429
    assert r.json()["code"] == "limit_reached" and r.json()["detail"] == "too_many_subjects"
    assert client.get("/api/me/usage", headers=h).json()["subjects"] == 10


def test_patch_and_sort(client):
    h = hdr()
    sid = client.post("/api/subjects", json={"name": "A", "examDate": "2030-01-01T00:00:00.000Z"}, headers=h).json()["id"]
    r = client.patch(f"/api/subjects/{sid}", json={"name": "Renamed", "examType": "Mid"}, headers=h)
    assert r.json()["name"] == "Renamed" and r.json()["examType"] == "Mid"
    assert client.patch(f"/api/subjects/{sid}", json={"name": ""}, headers=h).status_code == 400
    names = [s["name"] for s in client.get("/api/subjects", headers=h).json()]
    assert names == ["Operating Systems", "Renamed"]  # seed exam is in two days, so it sorts first


def test_delete_cascades(client):
    h = hdr()
    sub = client.get("/api/subjects", headers=h).json()[0]
    topics = client.get(f"/api/subjects/{sub['id']}/topics", headers=h).json()["topics"]
    assert topics
    assert client.delete(f"/api/subjects/{sub['id']}", headers=h).status_code == 204
    assert client.get(f"/api/subjects/{sub['id']}", headers=h).status_code == 404
    assert client.get(f"/api/topics/{topics[0]['id']}", headers=h).status_code == 404
    assert client.get(f"/api/subjects/{sub['id']}/files", headers=h).status_code == 404
    from sqlalchemy import func, select

    from backend.app import models as m

    with client.app.state.sessions() as db:
        for model in (m.Topic, m.SubjectFile, m.Source, m.QuestionBank, m.NotePoint, m.TopicProgressRow, m.Unit):
            assert db.scalar(select(func.count()).select_from(model)) == 0, model
