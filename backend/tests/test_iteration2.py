"""
StudyFlow AI iteration-2 backend tests.
Covers: /api/settings (GET/PUT/test/providers), /sources/upload (PDF+txt+md),
chat sessions CRUD, chat with session_id + BM25 citations, /analytics/overview.
"""
import os
import io
import pytest
import requests
from pathlib import Path
from dotenv import load_dotenv

load_dotenv(Path(__file__).resolve().parents[1] / ".env")

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL")
if not BASE_URL:
    fe_env = Path(__file__).resolve().parents[2] / "frontend" / ".env"
    for line in fe_env.read_text().splitlines():
        if line.startswith("REACT_APP_BACKEND_URL="):
            BASE_URL = line.split("=", 1)[1].strip()
            break
BASE_URL = BASE_URL.rstrip("/")
API = f"{BASE_URL}/api"


@pytest.fixture(scope="session")
def session():
    s = requests.Session()
    s.headers.update({"Content-Type": "application/json"})
    return s


@pytest.fixture()
def notebook(session):
    r = session.post(f"{API}/notebooks", json={"title": "TEST_IT2_NB", "emoji": "🧪"})
    assert r.status_code == 200
    nb = r.json()
    yield nb
    session.delete(f"{API}/notebooks/{nb['id']}")


# ============ Settings ============
class TestSettings:
    def test_get_settings_default_no_key_echo(self, session):
        r = session.get(f"{API}/settings")
        assert r.status_code == 200
        d = r.json()
        assert "provider" in d
        assert d.get("api_key", "") == ""
        assert "api_key_set" in d
        assert "api_key_preview" in d

    def test_put_settings_partial_preserves_others(self, session):
        # Set provider + key
        r = session.put(f"{API}/settings", json={
            "provider": "openrouter",
            "api_key": "sk-test-1234567890ABCDEF",
            "theme": "solar-lime",
        })
        assert r.status_code == 200
        d = r.json()
        assert d["provider"] == "openrouter"
        assert d["api_key_set"] is True
        assert d["api_key"] == ""  # never echoed
        assert "1234" in d["api_key_preview"] or "…" in d["api_key_preview"]

        # Now update only theme — provider + key should persist
        r2 = session.put(f"{API}/settings", json={"theme": "aurora-cyan"})
        assert r2.status_code == 200
        d2 = r2.json()
        assert d2["provider"] == "openrouter"
        assert d2["theme"] == "aurora-cyan"
        assert d2["api_key_set"] is True

        # GET reflects same
        r3 = session.get(f"{API}/settings").json()
        assert r3["provider"] == "openrouter"
        assert r3["api_key_set"] is True
        assert r3["api_key"] == ""

        # Reset back to mock so other tests stay clean
        session.put(f"{API}/settings", json={"provider": "mock", "api_key": ""})

    def test_providers_list(self, session):
        r = session.get(f"{API}/settings/providers")
        assert r.status_code == 200
        provs = r.json()["providers"]
        ids = [p["id"] for p in provs]
        for need in ("openai", "openrouter", "gemini", "anthropic", "ollama"):
            assert need in ids
        for p in provs:
            assert "label" in p and "default_model" in p and "models" in p
            assert "needs_api_key" in p
            assert isinstance(p["models"], list) and len(p["models"]) >= 1

    def test_test_connection_mock_ok(self, session):
        r = session.post(f"{API}/settings/test", json={"provider": "mock"})
        assert r.status_code == 200
        d = r.json()
        assert d["ok"] is True

    def test_test_connection_bad_key_does_not_500(self, session):
        r = session.post(f"{API}/settings/test", json={
            "provider": "openrouter",
            "api_key": "sk-or-invalid-key-xyz",
            "model": "openai/gpt-4o-mini",
        })
        # Must NOT 500 — endpoint should catch and return ok=false
        assert r.status_code == 200, r.text
        d = r.json()
        assert d["ok"] is False
        assert "message" in d


# ============ Upload + chunking ============
def _make_tiny_pdf_bytes() -> bytes:
    """Build a minimal valid 1-page PDF via PyMuPDF (server already has it)."""
    import fitz
    doc = fitz.open()
    page = doc.new_page()
    page.insert_text(
        (72, 72),
        "Hello StudyFlow. Retrieval augmented generation is the focus. "
        "BM25 ranking surfaces grounded passages for citation."
    )
    page.insert_text(
        (72, 120),
        "Spaced repetition with active recall yields strong retention. "
        "This document is used to test PDF parsing pipelines."
    )
    data = doc.tobytes()
    doc.close()
    return data


class TestUpload:
    def test_upload_pdf_parses_and_chunks(self, session, notebook):
        nb_id = notebook["id"]
        pdf_bytes = _make_tiny_pdf_bytes()
        files = {"file": ("sample.pdf", pdf_bytes, "application/pdf")}
        r = requests.post(f"{API}/notebooks/{nb_id}/sources/upload", files=files)
        assert r.status_code == 200, r.text
        s = r.json()
        assert s["type"] == "pdf"
        assert s["chunk_count"] >= 1
        assert "Retrieval" in s["content"] or "BM25" in s["content"]
        # notebook count incremented
        nb_after = session.get(f"{API}/notebooks/{nb_id}").json()
        assert nb_after["sources_count"] >= 1
        # delete -> chunks gone (verify via chat returning empty cites for that src)
        rd = session.delete(f"{API}/notebooks/{nb_id}/sources/{s['id']}")
        assert rd.status_code == 200

    def test_upload_text_file(self, session, notebook):
        nb_id = notebook["id"]
        body = (
            "BM25 is a bag-of-words retrieval function. "
            "Grounded chat uses retrieved passages for citations. "
        ) * 30
        files = {"file": ("notes.txt", body.encode("utf-8"), "text/plain")}
        r = requests.post(f"{API}/notebooks/{nb_id}/sources/upload", files=files)
        assert r.status_code == 200, r.text
        s = r.json()
        assert s["type"] == "text"
        assert s["chunk_count"] >= 1

    def test_add_source_with_content_indexes_chunks(self, session, notebook):
        nb_id = notebook["id"]
        body = "Citation discipline matters. " * 200
        r = session.post(f"{API}/notebooks/{nb_id}/sources", json={
            "name": "TEST_chunked", "type": "text", "content": body,
        })
        assert r.status_code == 200
        s = r.json()
        assert s["chunk_count"] >= 1


# ============ Sessions ============
class TestSessions:
    def test_default_session_auto_created(self, session, notebook):
        r = session.get(f"{API}/notebooks/{notebook['id']}/sessions")
        assert r.status_code == 200
        items = r.json()
        assert len(items) >= 1
        assert all("notebook_id" in s and "id" in s for s in items)

    def test_create_rename_delete_session(self, session, notebook):
        nb_id = notebook["id"]
        r = session.post(f"{API}/notebooks/{nb_id}/sessions", json={"title": "TEST_S1"})
        assert r.status_code == 200
        sid = r.json()["id"]
        assert r.json()["title"] == "TEST_S1"

        r2 = session.patch(f"{API}/notebooks/{nb_id}/sessions/{sid}", json={"title": "TEST_RENAMED"})
        assert r2.status_code == 200
        assert r2.json()["title"] == "TEST_RENAMED"

        r3 = session.delete(f"{API}/notebooks/{nb_id}/sessions/{sid}")
        assert r3.status_code == 200

    def test_chat_routes_to_session_and_persists(self, session, notebook):
        nb_id = notebook["id"]
        s1 = session.post(f"{API}/notebooks/{nb_id}/sessions", json={"title": "S1"}).json()
        s2 = session.post(f"{API}/notebooks/{nb_id}/sessions", json={"title": "S2"}).json()
        # send to s1
        r = session.post(f"{API}/notebooks/{nb_id}/chat?session_id={s1['id']}", json={"content": "hello s1"})
        assert r.status_code == 200
        msgs = r.json()
        assert len(msgs) == 2
        assert all(m["session_id"] == s1["id"] for m in msgs)

        # list scoped to s1 only
        h1 = session.get(f"{API}/notebooks/{nb_id}/chat?session_id={s1['id']}").json()
        assert len(h1) >= 2
        h2 = session.get(f"{API}/notebooks/{nb_id}/chat?session_id={s2['id']}").json()
        assert all(m["session_id"] == s2["id"] for m in h2) if h2 else True

        # session message_count incremented + auto-title from snippet
        sess = session.get(f"{API}/notebooks/{nb_id}/sessions").json()
        s1u = next(s for s in sess if s["id"] == s1["id"])
        assert s1u["message_count"] >= 2
        # title should now be the user-message snippet
        assert "hello" in s1u["title"].lower()


# ============ Mock chat with BM25 citations ============
class TestMockChatWithRetrieval:
    def test_mock_chat_returns_citations_from_selected_sources(self, session, notebook):
        nb_id = notebook["id"]
        # ensure mock provider
        session.put(f"{API}/settings", json={"provider": "mock"})
        # add a source with content
        src = session.post(f"{API}/notebooks/{nb_id}/sources", json={
            "name": "TEST_grounded.txt", "type": "text",
            "content": ("retrieval augmented generation grounds answers in source passages. " * 50)
        }).json()
        r = session.post(f"{API}/notebooks/{nb_id}/chat", json={"content": "explain retrieval augmented generation"})
        assert r.status_code == 200
        msgs = r.json()
        assert len(msgs) == 2
        cites = msgs[1]["citations"]
        assert len(cites) >= 1
        # citation source_id must point to a real source we created
        all_src_ids = {s["id"] for s in session.get(f"{API}/notebooks/{nb_id}/sources").json()}
        assert any(c["source_id"] in all_src_ids for c in cites)
        assert any(c["source_id"] == src["id"] for c in cites)


# ============ Analytics ============
class TestAnalytics:
    def test_analytics_overview_shape(self, session):
        r = session.get(f"{API}/analytics/overview")
        assert r.status_code == 200
        d = r.json()
        for k in ("totals", "activity_30d", "top_notebooks", "source_types", "artifact_types"):
            assert k in d, f"missing {k}"
        t = d["totals"]
        for k in ("notebooks", "sources", "messages", "notes", "artifacts", "sessions"):
            assert k in t and isinstance(t[k], int)
        assert isinstance(d["activity_30d"], list) and len(d["activity_30d"]) == 30
        # date keys + count ints
        for row in d["activity_30d"]:
            assert "date" in row and "count" in row
            assert isinstance(row["count"], int)
        assert isinstance(d["top_notebooks"], list) and len(d["top_notebooks"]) <= 5
        # no mongo _id leak anywhere
        import json as _json
        assert "_id" not in _json.dumps(d)
