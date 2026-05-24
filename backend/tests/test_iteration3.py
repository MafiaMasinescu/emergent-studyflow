"""
StudyFlow AI iteration-3 backend tests.
Covers:
- /api/capabilities + /api/capabilities/{model}
- /api/notebooks/{id}/sources/url (trafilatura fetch)
- /api/tts/status + /api/tts/synthesize  (Piper local)
- /api/notebooks/{id}/chat with attachments + meta
- /api/notebooks/{id}/studio/{type} demo _meta tag for all 7 types
- /api/notebooks/{id}/studio/{aid}/export.md
"""
import os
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

STUDIO_TYPES = [
    "audio_overview", "mind_map", "quiz", "briefing_doc",
    "faq", "timeline", "study_guide",
]


@pytest.fixture(scope="module")
def session():
    s = requests.Session()
    s.headers.update({"Content-Type": "application/json"})
    return s


@pytest.fixture(scope="module")
def notebook(session):
    r = session.post(f"{API}/notebooks", json={"title": "TEST_IT3_NB", "emoji": "🧪"})
    assert r.status_code == 200
    nb = r.json()
    # ensure provider=mock for predictable tests
    session.put(f"{API}/settings", json={"provider": "mock", "api_key": ""})
    yield nb
    session.delete(f"{API}/notebooks/{nb['id']}")


# ============ Capabilities ============
class TestCapabilities:
    def test_list_capabilities(self, session):
        r = session.get(f"{API}/capabilities")
        assert r.status_code == 200, r.text
        data = r.json()
        assert "models" in data
        models = data["models"]
        for m in ("mock", "gpt-4o-mini", "gemini-2.5-flash", "claude-sonnet-4-5", "llama3.2"):
            assert m in models, f"missing model {m}"
            for k in ("text", "images", "streaming", "tools"):
                assert k in models[m], f"missing cap {k} on {m}"
                assert isinstance(models[m][k], bool)

    def test_known_vision_model_images_true(self, session):
        for m in ("gpt-4o-mini", "gemini-2.5-flash", "claude-sonnet-4-5"):
            r = session.get(f"{API}/capabilities/{m}")
            assert r.status_code == 200
            d = r.json()
            assert d["model"] == m
            assert d["capabilities"]["images"] is True
            assert d["capabilities"]["text"] is True

    def test_unknown_model_safe_defaults(self, session):
        r = session.get(f"{API}/capabilities/totally-unknown-model-xyz")
        assert r.status_code == 200
        caps = r.json()["capabilities"]
        assert caps["text"] is True
        assert caps["images"] is False

    def test_text_only_model_images_false(self, session):
        r = session.get(f"{API}/capabilities/llama3.2")
        assert r.status_code == 200
        assert r.json()["capabilities"]["images"] is False


# ============ URL source ingestion ============
class TestUrlSource:
    URL_OK = "https://en.wikipedia.org/wiki/Retrieval-augmented_generation"

    def test_add_url_source_indexes(self, session, notebook):
        nb_id = notebook["id"]
        before = session.get(f"{API}/notebooks/{nb_id}").json()["sources_count"]
        r = session.post(f"{API}/notebooks/{nb_id}/sources/url",
                         json={"url": self.URL_OK}, timeout=45)
        assert r.status_code == 200, r.text
        src = r.json()
        assert src["type"] == "url"
        assert src["url"] and src["url"].startswith("http")
        assert len(src["content"]) >= 80
        assert src["chunk_count"] > 0
        assert src["name"] and len(src["name"]) > 0
        # sources_count incremented
        after = session.get(f"{API}/notebooks/{nb_id}").json()["sources_count"]
        assert after == before + 1

    def test_invalid_url_returns_400(self, session, notebook):
        r = session.post(f"{API}/notebooks/{notebook['id']}/sources/url",
                         json={"url": "not_a_url"})
        # normalize_url adds https:// — so a bare token "not_a_url" becomes
        # https://not_a_url which IS technically url-shaped. We expect either 400
        # (validation) or 502 (unreachable). Accept either; never 500.
        assert r.status_code in (400, 502), r.text

    def test_unreachable_url_returns_502(self, session, notebook):
        r = session.post(
            f"{API}/notebooks/{notebook['id']}/sources/url",
            json={"url": "https://nonexistent-domain-xyz-9999-abcdef.invalid/"},
            timeout=30,
        )
        assert r.status_code in (502, 400), r.text


# ============ TTS ============
class TestTTS:
    def test_tts_status(self, session):
        r = session.get(f"{API}/tts/status")
        assert r.status_code == 200, r.text
        d = r.json()
        assert "languages" in d and "supported" in d
        assert set(d["supported"]) >= {"en", "ro"}
        for lang in ("en", "ro"):
            assert lang in d["languages"]
            assert d["languages"][lang]["available"] is True

    def test_tts_synthesize_en(self, session):
        r = session.post(
            f"{API}/tts/synthesize",
            json={"text": "Hello, this is a short test of the StudyFlow TTS pipeline.",
                  "language": "en"},
            timeout=60,
        )
        assert r.status_code == 200, r.text
        d = r.json()
        assert d["language"] == "en"
        assert d["sample_rate"] == 22050
        assert d["duration_seconds"] > 0
        assert d["audio_url"].startswith("/api/audio/")
        assert d["audio_url"].endswith(".wav")
        # Confirm the file is reachable
        full = f"{BASE_URL}{d['audio_url']}"
        head = requests.get(full, timeout=20)
        assert head.status_code == 200
        assert len(head.content) > 1000  # not empty

    def test_tts_empty_text_400(self, session):
        r = session.post(f"{API}/tts/synthesize",
                         json={"text": "", "language": "en"})
        assert r.status_code == 400

    def test_tts_unsupported_language(self, session):
        r = session.post(f"{API}/tts/synthesize",
                         json={"text": "hi", "language": "xx"})
        # Pydantic Literal validation will reject -> 422; otherwise service raises 503
        assert r.status_code in (422, 503)
        # but must NOT be 500
        assert r.status_code != 500


# ============ Chat with attachments + meta ============
class TestChatAttachments:
    PNG_DATA_URL = (
        "data:image/png;base64,"
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII="
    )

    def test_chat_returns_user_and_assistant_with_meta(self, session, notebook):
        nb_id = notebook["id"]
        session.put(f"{API}/settings", json={"provider": "mock"})
        r = session.post(
            f"{API}/notebooks/{nb_id}/chat",
            json={
                "content": "What can you see?",
                "attachments": [{
                    "type": "image",
                    "mime_type": "image/png",
                    "data_url": self.PNG_DATA_URL,
                    "file_name": "pixel.png",
                }],
            },
        )
        assert r.status_code == 200, r.text
        msgs = r.json()
        assert isinstance(msgs, list) and len(msgs) == 2
        user, ai = msgs
        assert user["role"] == "user"
        assert ai["role"] == "assistant"
        # User message persists attachments (server-side)
        assert isinstance(user.get("attachments"), list)
        assert len(user["attachments"]) == 1
        assert user["attachments"][0]["type"] == "image"
        # Assistant message has meta with required keys
        meta = ai.get("meta") or {}
        for k in ("used_mock", "provider", "model", "demo"):
            assert k in meta, f"missing meta.{k}"
        assert meta["used_mock"] is True
        assert meta["demo"] is True


# ============ Studio demo + LLM fallback ============
class TestStudioDemo:
    @pytest.mark.parametrize("stype", STUDIO_TYPES)
    def test_artifact_has_demo_meta(self, session, notebook, stype):
        session.put(f"{API}/settings", json={"provider": "mock", "api_key": ""})
        r = session.post(f"{API}/notebooks/{notebook['id']}/studio/{stype}")
        assert r.status_code == 200, r.text
        art = r.json()
        assert art["status"] == "ready"
        assert art["data"].get("_meta", {}).get("demo") is True
        assert art["data"]["_meta"]["provider"] == "mock"

    def test_failed_llm_falls_back_to_mock(self, session, notebook):
        # Configure a non-mock provider with an invalid api_key so the real LLM
        # call will fail → backend must fall back to mock (NOT 500).
        session.put(f"{API}/settings", json={
            "provider": "openrouter",
            "api_key": "sk-or-invalid-broken-key-for-test",
            "model": "openai/gpt-4o-mini",
        })
        # Need at least one source for the LLM path to be attempted
        session.post(f"{API}/notebooks/{notebook['id']}/sources", json={
            "name": "TEST_fallback_src", "type": "text",
            "content": "Retrieval augmented generation grounds answers." * 20,
        })
        try:
            r = session.post(f"{API}/notebooks/{notebook['id']}/studio/quiz", timeout=60)
            assert r.status_code == 200, r.text
            art = r.json()
            assert art["status"] == "ready"
            assert art["data"].get("_meta", {}).get("demo") is True
        finally:
            session.put(f"{API}/settings", json={"provider": "mock", "api_key": ""})


# ============ Markdown export ============
class TestExportMarkdown:
    @pytest.mark.parametrize("stype", ["briefing_doc", "faq", "quiz", "mind_map",
                                       "timeline", "study_guide", "audio_overview"])
    def test_export_md(self, session, notebook, stype):
        a = session.post(f"{API}/notebooks/{notebook['id']}/studio/{stype}").json()
        url = f"{API}/notebooks/{notebook['id']}/studio/{a['id']}/export.md"
        r = session.get(url)
        assert r.status_code == 200, r.text
        ct = r.headers.get("content-type", "")
        assert "text/markdown" in ct, ct
        cd = r.headers.get("content-disposition", "")
        assert "attachment" in cd.lower()
        body = r.text
        assert body.startswith("#")
        assert a["title"] in body

    def test_export_md_404(self, session, notebook):
        r = session.get(f"{API}/notebooks/{notebook['id']}/studio/nope-xyz/export.md")
        assert r.status_code == 404
