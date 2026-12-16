from sqlalchemy import select

from backend.app import models as m

from .conftest import docx_bytes, hdr, upload

DOC1 = [
    ("h", "Memory Paging"),
    ("p", "Paging is a memory management scheme that divides physical memory into fixed size frames and logical memory into pages."),
    ("p", "The page table maps each page number to a frame number for a process. The offset selects a byte inside the frame."),
    ("p", "Paging avoids external fragmentation because any free frame can hold any page. Internal fragmentation can still occur in the last page."),
    ("p", "A translation lookaside buffer caches recent page table entries to speed up address translation."),
    ("h", "Deadlocks"),
    ("p", "A deadlock is a state in which a set of processes wait forever for resources held by each other."),
    ("p", "Four conditions must hold together for deadlock: mutual exclusion, hold and wait, no preemption and circular wait."),
    ("p", "Breaking any one of the four conditions prevents deadlock. Resource ordering breaks circular wait in practice."),
    ("p", "The banker's algorithm avoids deadlock by granting a request only when the resulting state is safe."),
]
DOC2 = [
    ("h", "Memory Paging"),
    ("p", "Page replacement chooses a victim page when no frame is free. The least recently used policy evicts the page unused for longest."),
    ("p", "A page fault happens when a process touches a page that is not in memory, and the operating system loads it from disk."),
    ("p", "Demand paging loads pages only when they are needed, which saves memory and reduces start-up time for programs."),
    ("h", "Thrashing"),
    ("p", "Thrashing occurs when a process spends more time paging than executing because it lacks enough frames."),
    ("p", "The working set model gives each process the frames for the pages it actively uses, which prevents thrashing."),
    ("p", "Reducing the degree of multiprogramming is the standard remedy when the system starts thrashing."),
]


def topics(client, sid):
    return client.get(f"/api/subjects/{sid}/topics", headers=hdr()).json()


def test_docx_end_to_end(client):
    sid = client.post("/api/subjects", json={"name": "OS"}, headers=hdr()).json()["id"]
    assert topics(client, sid)["topics"] == []
    r = upload(client, sid, [("notes.docx", docx_bytes(DOC1), "material")])
    assert r.status_code == 201
    f = client.get(f"/api/subjects/{sid}/files", headers=hdr()).json()[0]
    assert f["stage"] == "done" and f["error"] is None

    t1 = topics(client, sid)
    assert t1["rankingVersion"] == 1
    titles = {t["title"]: t for t in t1["topics"]}
    assert set(titles) == {"Memory Paging", "Deadlocks"}
    assert all(t["status"] == "not_tested" and t["progress"]["level"] == 1 for t in t1["topics"])

    detail = client.get(f"/api/topics/{titles['Memory Paging']['id']}", headers=hdr()).json()
    assert len(detail["notes"]) >= 3 and all("<b>" in n["html"] or n["html"] for n in detail["notes"])
    assert any(n["source"] for n in detail["notes"])
    assert {d["term"] for d in detail["definitions"]} & {"Paging"}
    assert detail["sources"] and detail["howItsAsked"]
    src = client.get(f"/api/sources/{detail['sources'][0]['sourceId']}", headers=hdr()).json()
    assert src["fileName"] == "notes.docx" and src["locator"].startswith("section")

    with client.app.state.sessions() as db:
        for t in db.scalars(select(m.Topic).where(m.Topic.subject_id == sid)):
            for level in (1, 2, 3, 4):
                qs = [q for q in t.questions if q.level == level]
                assert len(qs) >= 3, (t.title, level)
                for q in qs:
                    assert len(q.options) == 4 and len(set(q.options)) == 4 and 0 <= q.correct_index < 4 and q.explanation
            assert {w.level for w in t.written} == {5, 6}

    # a second file: existing topics keep ids, a new topic appears, ranking version is bumped
    upload(client, sid, [("more.docx", docx_bytes(DOC2), "material")])
    t2 = topics(client, sid)
    by_title = {t["title"]: t for t in t2["topics"]}
    assert by_title["Memory Paging"]["id"] == titles["Memory Paging"]["id"]
    assert by_title["Deadlocks"]["id"] == titles["Deadlocks"]["id"]
    assert "Thrashing" in by_title
    assert t2["rankingVersion"] == 2
    assert by_title["Memory Paging"]["fileCount"] == 2
    notes2 = client.get(f"/api/topics/{by_title['Memory Paging']['id']}", headers=hdr()).json()["notes"]
    assert any("page" in n["html"].lower() for n in notes2)

    # deleting the second file archives its topic and keeps the others
    fid = [f for f in client.get(f"/api/subjects/{sid}/files", headers=hdr()).json() if f["name"] == "more.docx"][0]["id"]
    client.delete(f"/api/files/{fid}", headers=hdr())
    t3 = topics(client, sid)
    assert {t["title"] for t in t3["topics"]} == {"Memory Paging", "Deadlocks"}
    assert {t["id"] for t in t3["topics"]} == {titles["Memory Paging"]["id"], titles["Deadlocks"]["id"]}
    assert t3["rankingVersion"] == 3


def test_past_paper_and_syllabus(client):
    sid = client.post("/api/subjects", json={"name": "OS"}, headers=hdr()).json()["id"]
    paper = ("Question 1 skipped\n1. Explain how paging divides memory into frames and why it avoids external fragmentation. [5 marks]\n"
             "2. State the four conditions for deadlock and explain circular wait.\n3. Describe the banker's algorithm.").encode()
    syllabus = (b"Unit 1: Memory\nPaging and page tables\nVirtual memory\nUnit 2: Deadlocks\nDeadlock conditions\nBanker's algorithm\n"
                b"Disk scheduling algorithms\n")
    upload(client, sid, [("notes.docx", docx_bytes(DOC1), "material"), ("OS paper 2024.txt", paper, "past_paper"),
                         ("syllabus.txt", syllabus, "syllabus")])
    files = {f["name"]: f for f in client.get(f"/api/subjects/{sid}/files", headers=hdr()).json()}
    assert files["OS paper 2024.txt"]["detail"] == "Done \u00b7 3 questions found"
    assert files["syllabus.txt"]["detail"] == "Done \u00b7 2 units found"
    res = topics(client, sid)
    by = {t["title"]: t for t in res["topics"]}
    assert by["Memory Paging"]["pastPaperCount"] >= 1 and by["Deadlocks"]["pastPaperCount"] >= 1
    d = client.get(f"/api/topics/{by['Deadlocks']['id']}", headers=hdr()).json()
    assert d["pastPaperQuestions"][0]["year"] == "2024"
    assert len(res["units"]) == 2 and by["Deadlocks"]["unitId"] is not None
    assert [x["title"] for x in res["missingSyllabusTopics"]] == ["Disk scheduling algorithms"]
