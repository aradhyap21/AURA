import pytest

from .conftest import hdr, upload


def test_other_users_ids_are_404(client):
    a, b = hdr("alice"), hdr("bob")
    sub = client.get("/api/subjects", headers=a).json()[0]
    sid = sub["id"]
    topics = client.get(f"/api/subjects/{sid}/topics", headers=a).json()["topics"]
    detail = client.get(f"/api/topics/{topics[0]['id']}", headers=a).json()
    src_id = detail["sources"][0]["sourceId"]
    fid = client.get(f"/api/subjects/{sid}/files", headers=a).json()[0]["id"]

    assert client.get("/api/subjects", headers=b).json()[0]["id"] != sid  # bob has his own seed
    for method, url in [
        ("get", f"/api/subjects/{sid}"), ("patch", f"/api/subjects/{sid}"), ("delete", f"/api/subjects/{sid}"),
        ("get", f"/api/subjects/{sid}/files"), ("get", f"/api/subjects/{sid}/topics"),
        ("get", f"/api/topics/{topics[0]['id']}"), ("get", f"/api/sources/{src_id}"), ("get", f"/api/sources/{src_id}/image"),
        ("post", f"/api/files/{fid}/retry"), ("delete", f"/api/files/{fid}"),
    ]:
        r = getattr(client, method)(url, headers=b)
        assert r.status_code == 404, (method, url, r.status_code)
        assert r.json()["code"] == "not_found"
    r = upload(client, sid, [("x.txt", b"hello world this is text", "material")], user="bob")
    assert r.status_code == 404
    # alice's data is untouched
    assert client.get(f"/api/subjects/{sid}", headers=a).status_code == 200
    assert client.get(f"/api/sources/{src_id}", headers=a).status_code == 200


def test_signed_image_token(client):
    a = hdr("alice")
    sid = client.get("/api/subjects", headers=a).json()[0]["id"]
    tid = client.get(f"/api/subjects/{sid}/topics", headers=a).json()["topics"][0]["id"]
    src_id = client.get(f"/api/topics/{tid}", headers=a).json()["sources"][0]["sourceId"]
    src = client.get(f"/api/sources/{src_id}", headers=a).json()
    assert src["imageUrl"].startswith(f"/api/sources/{src_id}/image?t=")
    r = client.get(src["imageUrl"])  # no bearer, token only
    assert r.status_code == 200 and r.headers["content-type"].startswith("image/svg")
    assert client.get(f"/api/sources/{src_id}/image").status_code == 401
    assert client.get(f"/api/sources/{src_id}/image?t=1.bad").status_code == 401
    assert client.get(f"/api/sources/{src_id}/image", headers=a).status_code == 200


@pytest.mark.parametrize("token", ["demo.bad id", "demo.", "Bearer"])
def test_bad_demo_tokens(client, token):
    assert client.get("/api/subjects", headers={"Authorization": f"Bearer {token}"}).status_code == 401


def test_demo_auth_can_be_disabled(tmp_path):
    from fastapi.testclient import TestClient

    from backend.app.main import create_app

    from .conftest import make_settings

    with TestClient(create_app(make_settings(tmp_path, ALLOW_DEMO_AUTH=False))) as c:
        assert c.get("/api/subjects", headers=hdr()).status_code == 401


def test_supabase_jwt(tmp_path):
    import time

    import jwt
    from fastapi.testclient import TestClient

    from backend.app.main import create_app

    from .conftest import make_settings

    with TestClient(create_app(make_settings(tmp_path, SEED_DEMO_SUBJECT=False))) as c:
        def tok(**over):
            claims = {"sub": "user-1", "aud": "authenticated", "exp": int(time.time()) + 600, "email": "a@b.co", **over}
            return {"Authorization": "Bearer " + jwt.encode(claims, "jwt-test-secret", algorithm="HS256")}

        assert c.get("/api/subjects", headers=tok()).json() == []  # no seed when disabled
        assert c.get("/api/subjects", headers=tok(exp=int(time.time()) - 5)).status_code == 401
        assert c.get("/api/subjects", headers=tok(aud="other")).status_code == 401
        bad = {"Authorization": "Bearer " + jwt.encode({"sub": "x", "aud": "authenticated", "exp": int(time.time()) + 60}, "wrong", algorithm="HS256")}
        assert c.get("/api/subjects", headers=bad).status_code == 401
