from .conftest import hdr, upload

MB = 1024 * 1024


def seed_sid(client, user="alice"):
    return client.get("/api/subjects", headers=hdr(user)).json()[0]["id"]


def new_subject(client, user="alice"):
    return client.post("/api/subjects", json={"name": "Fresh"}, headers=hdr(user)).json()["id"]


def test_partial_upload_is_207_with_exact_messages(client):
    sid = new_subject(client)
    ok = b"Paging divides memory into pages. " * 20
    r = upload(client, sid, [("ok.txt", ok, "material"), ("bad.exe", b"MZ", "material"),
                             ("big.pdf", b"0" * (50 * MB + 1), "material")])
    assert r.status_code == 207
    body = r.json()
    assert [f["name"] for f in body["accepted"]] == ["ok.txt"]
    assert body["accepted"][0]["stage"] == "queued" and body["accepted"][0]["role"] == "material"
    assert body["rejected"] == [
        {"name": "bad.exe", "reason": "AURA can't read this file type yet. Use PDF, PowerPoint, Word, text or JPG/PNG."},
        {"name": "big.pdf", "reason": "This file is over 50 MB. Try splitting it or exporting a smaller PDF."},
    ]


def test_all_ok_is_201_and_roles_follow_order(client):
    sid = new_subject(client)
    t = b"Semaphores control access to shared resources. " * 10
    r = upload(client, sid, [("a.txt", t, "past_paper"), ("b.txt", t, "syllabus")])
    assert r.status_code == 201
    assert [f["role"] for f in r.json()["accepted"]] == ["past_paper", "syllabus"]


def test_no_file_is_400(client):
    sid = new_subject(client)
    r = client.post(f"/api/subjects/{sid}/files", data={"role": "material"}, headers=hdr())
    assert r.status_code == 400 and r.json()["code"] == "invalid"


def test_thirty_file_limit_and_page_cap(client):
    sid = new_subject(client)
    t = b"Deadlock needs four conditions to hold at once. " * 5
    r = upload(client, sid, [(f"f{i}.txt", t, "material") for i in range(30)])
    assert r.status_code == 201 and len(r.json()["accepted"]) == 30
    r = upload(client, sid, [("one-more.txt", t, "material")])
    assert r.status_code == 207 and r.json()["accepted"] == []
    assert r.json()["rejected"][0]["reason"] == "A subject can hold up to 30 files."
    sid2 = new_subject(client)
    # (not real PDFs, so the size estimate applies) 15 MB of pdf is estimated at 154 pages; two of them exceed 300
    r = upload(client, sid2, [("a.pdf", b"x" * (15 * MB), "material"), ("b.pdf", b"x" * (15 * MB), "material")])
    assert r.status_code == 207 and len(r.json()["accepted"]) == 1
    assert r.json()["rejected"][0]["reason"] == "This file has 154 pages/slides, but this subject only has room for 146 more (limit 300)."


def test_failed_file_does_not_count_toward_pages_and_retry(client):
    sid = new_subject(client)
    r = upload(client, sid, [("broken.pdf", b"not a pdf at all" * 100, "material")])
    fid = r.json()["accepted"][0]["id"]
    files = client.get(f"/api/subjects/{sid}/files", headers=hdr()).json()
    assert files[0]["stage"] == "failed"
    assert files[0]["error"] == "We couldn't open this file. It may be damaged or password-protected."
    sub = client.get(f"/api/subjects/{sid}", headers=hdr()).json()
    assert sub["files"]["failed"] == 1 and sub["files"]["pages"] == 0
    r = client.post(f"/api/files/{fid}/retry", headers=hdr())
    assert r.status_code == 200
    assert client.get(f"/api/subjects/{sid}/files", headers=hdr()).json()[0]["stage"] == "failed"  # still broken, ran again


def test_delete_file_removes_it_from_disk(client, tmp_path):
    sid = new_subject(client)
    t = b"Threads share the address space of their process. " * 10
    fid = upload(client, sid, [("t.txt", t, "material")]).json()["accepted"][0]["id"]
    stored = list((tmp_path / "storage").rglob("*t.txt"))
    assert len(stored) == 1
    assert client.delete(f"/api/files/{fid}", headers=hdr()).status_code == 204
    assert not list((tmp_path / "storage").rglob("*t.txt"))
    assert client.get(f"/api/subjects/{sid}/files", headers=hdr()).json() == []
    assert client.delete(f"/api/files/{fid}", headers=hdr()).status_code == 404


def test_seed_subject_can_still_accept_files(client):
    sid = seed_sid(client)
    r = upload(client, sid, [("more.txt", b"Extra revision notes about paging. " * 10, "material")])
    assert r.status_code == 201
