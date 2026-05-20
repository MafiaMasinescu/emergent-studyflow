"""
StudyFlow AI backend tests (iteration 1).
Tests all /api endpoints: notebooks, sources, chat, notes, studio.
"""
import os
import pytest
import requests
from pathlib import Path
from dotenv import load_dotenv

load_dotenv(Path(__file__).resolve().parents[1] / ".env")

BASE_URL = os.environ["REACT_APP_BACKEND_URL"].rstrip("/") if os.environ.get("REACT_APP_BACKEND_URL") else None
# Fall back to frontend env (where the public URL is configured)
if not BASE_URL:
    fe_env = Path(__file__).resolve().parents[2] / "frontend" / ".env"
    if fe_env.exists():
        for line in fe_env.read_text().splitlines():
            if line.startswith("REACT_APP_BACKEND_URL="):
                BASE_URL = line.split("=", 1)[1].strip().rstrip("/")
                break

assert BASE_URL, "REACT_APP_BACKEND_URL must be set"
API = f"{BASE_URL}/api"

STUDIO_TYPES = [
    "audio_overview", "mind_map", "quiz", "briefing_doc",
    "faq", "timeline", "study_guide",
]


@pytest.fixture(scope="session")
def session():
    s = requests.Session()
    s.headers.update({"Content-Type": "application/json"})
    return s


@pytest.fixture(scope="session")
def notebook(session):
    r = session.post(f"{API}/notebooks", json={
        "title": "TEST_Notebook",
        "emoji": "🧪",
        "color": "#B4FF00",
        "description": "test nb",
    })
    assert r.status_code == 200, r.text
    nb = r.json()
    yield nb
    # cleanup
    session.delete(f"{API}/notebooks/{nb['id']}")


# ---------- health ----------
class TestHealth:
    def test_root(self, session):
        r = session.get(f"{API}/")
        assert r.status_code == 200
        data = r.json()
        assert "version" in data
        assert data.get("message") == "StudyFlow AI API"


# ---------- notebooks ----------
class TestNotebooks:
    def test_create_list_get_patch(self, session):
        r = session.post(f"{API}/notebooks", json={
            "title": "TEST_NB_CRUD", "emoji": "📚", "color": "#FF00AA", "description": "d",
        })
        assert r.status_code == 200
        nb = r.json()
        assert nb["title"] == "TEST_NB_CRUD"
        assert nb["emoji"] == "📚"
        assert "_id" not in nb
        nb_id = nb["id"]

        # list
        r = session.get(f"{API}/notebooks")
        assert r.status_code == 200
        ids = [n["id"] for n in r.json()]
        assert nb_id in ids

        # get
        r = session.get(f"{API}/notebooks/{nb_id}")
        assert r.status_code == 200
        assert r.json()["title"] == "TEST_NB_CRUD"

        # patch
        r = session.patch(f"{API}/notebooks/{nb_id}", json={"title": "TEST_NB_UPDATED"})
        assert r.status_code == 200
        assert r.json()["title"] == "TEST_NB_UPDATED"

        # verify persistence
        r = session.get(f"{API}/notebooks/{nb_id}")
        assert r.json()["title"] == "TEST_NB_UPDATED"

        # delete + cascade verification
        r = session.delete(f"{API}/notebooks/{nb_id}")
        assert r.status_code == 200
        r = session.get(f"{API}/notebooks/{nb_id}")
        assert r.status_code == 404

    def test_get_invalid_notebook_returns_404(self, session):
        r = session.get(f"{API}/notebooks/does-not-exist-xyz")
        assert r.status_code == 404

    def test_patch_invalid_returns_404(self, session):
        r = session.patch(f"{API}/notebooks/missing-id", json={"title": "x"})
        assert r.status_code == 404


# ---------- sources ----------
class TestSources:
    def test_add_list_select_delete_source(self, session, notebook):
        nb_id = notebook["id"]
        before = session.get(f"{API}/notebooks/{nb_id}").json()["sources_count"]

        r = session.post(f"{API}/notebooks/{nb_id}/sources", json={
            "name": "TEST_src.txt", "type": "text", "content": "hello world body",
        })
        assert r.status_code == 200, r.text
        s = r.json()
        assert s["name"] == "TEST_src.txt"
        assert s["selected"] is True
        assert s["notebook_id"] == nb_id
        assert "_id" not in s
        sid = s["id"]

        # sources_count incremented
        after = session.get(f"{API}/notebooks/{nb_id}").json()["sources_count"]
        assert after == before + 1

        # list
        r = session.get(f"{API}/notebooks/{nb_id}/sources")
        assert r.status_code == 200
        assert any(x["id"] == sid for x in r.json())

        # toggle selection
        r = session.patch(f"{API}/notebooks/{nb_id}/sources/{sid}", json={"selected": False})
        assert r.status_code == 200
        assert r.json()["selected"] is False

        # delete
        r = session.delete(f"{API}/notebooks/{nb_id}/sources/{sid}")
        assert r.status_code == 200

        # count decremented
        final = session.get(f"{API}/notebooks/{nb_id}").json()["sources_count"]
        assert final == before

    def test_source_types(self, session, notebook):
        nb_id = notebook["id"]
        for t in ["pdf", "text", "url", "website", "youtube", "markdown"]:
            r = session.post(f"{API}/notebooks/{nb_id}/sources", json={
                "name": f"TEST_{t}", "type": t, "content": f"c-{t}",
            })
            assert r.status_code == 200, f"failed for type {t}: {r.text}"
            assert r.json()["type"] == t

    def test_delete_invalid_source_404(self, session, notebook):
        r = session.delete(f"{API}/notebooks/{notebook['id']}/sources/nonexistent")
        assert r.status_code == 404


# ---------- chat ----------
class TestChat:
    def test_chat_returns_two_messages_with_citations(self, session, notebook):
        nb_id = notebook["id"]
        # Add a selected source
        sr = session.post(f"{API}/notebooks/{nb_id}/sources", json={
            "name": "TEST_chatsrc", "type": "text", "content": "important reference body",
        }).json()

        r = session.post(f"{API}/notebooks/{nb_id}/chat", json={"content": "What is RAG?"})
        assert r.status_code == 200
        msgs = r.json()
        assert isinstance(msgs, list) and len(msgs) == 2
        assert msgs[0]["role"] == "user"
        assert msgs[1]["role"] == "assistant"
        assert msgs[0]["content"] == "What is RAG?"
        assert len(msgs[1]["content"]) > 0
        assert isinstance(msgs[1]["citations"], list)
        # at least one citation since we have a selected source
        assert len(msgs[1]["citations"]) >= 1
        # citations are drawn from selected sources (up to 3) — ensure structure
        for c in msgs[1]["citations"]:
            assert "source_id" in c and "source_name" in c and "snippet" in c
        assert "_id" not in msgs[0]
        _ = sr  # source created above is one of the selected sources used for grounding

    def test_chat_history_sorted_ascending(self, session, notebook):
        nb_id = notebook["id"]
        session.delete(f"{API}/notebooks/{nb_id}/chat")
        session.post(f"{API}/notebooks/{nb_id}/chat", json={"content": "first"})
        session.post(f"{API}/notebooks/{nb_id}/chat", json={"content": "second"})
        r = session.get(f"{API}/notebooks/{nb_id}/chat")
        assert r.status_code == 200
        hist = r.json()
        assert len(hist) >= 4
        timestamps = [m["created_at"] for m in hist]
        assert timestamps == sorted(timestamps)

    def test_clear_chat(self, session, notebook):
        nb_id = notebook["id"]
        session.post(f"{API}/notebooks/{nb_id}/chat", json={"content": "x"})
        r = session.delete(f"{API}/notebooks/{nb_id}/chat")
        assert r.status_code == 200
        r = session.get(f"{API}/notebooks/{nb_id}/chat")
        assert r.json() == []

    def test_chat_on_missing_notebook_404(self, session):
        r = session.post(f"{API}/notebooks/missing/chat", json={"content": "x"})
        assert r.status_code == 404


# ---------- notes ----------
class TestNotes:
    def test_create_list_delete_note(self, session, notebook):
        nb_id = notebook["id"]
        r = session.post(f"{API}/notebooks/{nb_id}/notes", json={
            "title": "TEST_Note", "content": "body", "pinned": False,
        })
        assert r.status_code == 200
        note = r.json()
        assert note["title"] == "TEST_Note"
        nid = note["id"]

        r = session.get(f"{API}/notebooks/{nb_id}/notes")
        assert any(n["id"] == nid for n in r.json())

        r = session.delete(f"{API}/notebooks/{nb_id}/notes/{nid}")
        assert r.status_code == 200

        r = session.delete(f"{API}/notebooks/{nb_id}/notes/{nid}")
        assert r.status_code == 404


# ---------- studio ----------
class TestStudio:
    @pytest.mark.parametrize("stype", STUDIO_TYPES)
    def test_generate_studio_type(self, session, notebook, stype):
        nb_id = notebook["id"]
        r = session.post(f"{API}/notebooks/{nb_id}/studio/{stype}")
        assert r.status_code == 200, r.text
        art = r.json()
        assert art["type"] == stype
        assert art["status"] == "ready"
        assert isinstance(art["data"], dict) and len(art["data"]) > 0
        assert "_id" not in art

    def test_invalid_studio_type_returns_400(self, session, notebook):
        r = session.post(f"{API}/notebooks/{notebook['id']}/studio/not_a_type")
        assert r.status_code == 400

    def test_list_and_delete_studio(self, session, notebook):
        nb_id = notebook["id"]
        a = session.post(f"{API}/notebooks/{nb_id}/studio/faq").json()
        r = session.get(f"{API}/notebooks/{nb_id}/studio")
        assert r.status_code == 200
        assert any(x["id"] == a["id"] for x in r.json())
        r = session.delete(f"{API}/notebooks/{nb_id}/studio/{a['id']}")
        assert r.status_code == 200


# ---------- cascade delete ----------
class TestCascadeDelete:
    def test_delete_notebook_cascades(self, session):
        nb = session.post(f"{API}/notebooks", json={"title": "TEST_CASCADE"}).json()
        nb_id = nb["id"]
        session.post(f"{API}/notebooks/{nb_id}/sources", json={"name": "s", "type": "text", "content": "c"})
        session.post(f"{API}/notebooks/{nb_id}/chat", json={"content": "hi"})
        session.post(f"{API}/notebooks/{nb_id}/notes", json={"title": "n", "content": "c"})
        session.post(f"{API}/notebooks/{nb_id}/studio/quiz")

        session.delete(f"{API}/notebooks/{nb_id}")

        # all related lists should be empty (endpoint should still respond, but with empty list since notebook is gone)
        assert session.get(f"{API}/notebooks/{nb_id}/sources").json() == []
        assert session.get(f"{API}/notebooks/{nb_id}/chat").json() == []
        assert session.get(f"{API}/notebooks/{nb_id}/notes").json() == []
        assert session.get(f"{API}/notebooks/{nb_id}/studio").json() == []
