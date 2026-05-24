"""
StudyFlow AI iteration-3 final stabilization tests.
Covers:
- POST /api/notebooks/{id}/chat/stream (SSE streaming chat)
- GET /api/notebooks/{id}/studio/{aid}/export.pdf (PDF export)
- TTS length cap (4000 chars → 413)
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


@pytest.fixture(scope="module")
def session():
    s = requests.Session()
    s.headers.update({"Content-Type": "application/json"})
    return s


@pytest.fixture(scope="module")
def notebook(session):
    r = session.post(f"{API}/notebooks", json={"title": "TEST_IT3_FINAL", "emoji": "🚀"})
    assert r.status_code == 200
    nb = r.json()
    # ensure provider=mock for predictable tests
    session.put(f"{API}/settings", json={"provider": "mock", "api_key": ""})
    yield nb
    session.delete(f"{API}/notebooks/{nb['id']}")


# ============ SSE Streaming Chat ============
class TestStreamingChat:
    def test_stream_basic_flow(self, session, notebook):
        """Test SSE streaming endpoint returns proper event sequence."""
        nb_id = notebook["id"]
        url = f"{API}/notebooks/{nb_id}/chat/stream"
        
        # Use requests with stream=True to read SSE events
        with session.post(
            url,
            json={"content": "hello there", "attachments": []},
            stream=True,
            timeout=60
        ) as r:
            assert r.status_code == 200, r.text
            assert "text/event-stream" in r.headers.get("content-type", "")
            
            events = []
            lines = []
            for line in r.iter_lines(decode_unicode=True):
                if line.startswith("data: "):
                    import json
                    data = json.loads(line[6:])  # strip "data: " prefix
                    events.append(data)
                    lines.append(line)
            
            # Verify event sequence
            assert len(events) > 0, "No events received"
            
            # First event should be meta
            meta = events[0]
            assert meta["type"] == "meta", f"First event should be meta, got {meta['type']}"
            assert "user_message" in meta
            assert "session_id" in meta
            assert "provider" in meta
            assert meta["provider"] == "mock"
            assert "model" in meta
            assert "demo" in meta
            assert meta["demo"] is True
            assert "streaming" in meta
            assert meta["streaming"] is True
            assert "supports_streaming" in meta
            
            # Count token events
            token_events = [e for e in events if e.get("type") == "token"]
            assert len(token_events) >= 3, f"Expected at least 3 token events, got {len(token_events)}"
            
            # Find citations event
            citations_events = [e for e in events if e.get("type") == "citations"]
            assert len(citations_events) == 1, f"Expected 1 citations event, got {len(citations_events)}"
            
            # Last event should be done
            done_event = events[-1]
            assert done_event["type"] == "done", f"Last event should be done, got {done_event['type']}"
            assert "assistant_message" in done_event
            
            ai_msg = done_event["assistant_message"]
            assert ai_msg["role"] == "assistant"
            assert ai_msg["content"]
            assert "meta" in ai_msg
            assert ai_msg["meta"]["demo"] is True
            assert ai_msg["meta"]["streamed"] is True
            
            # Verify concatenated tokens equal assistant_message.content
            concatenated = "".join([e["text"] for e in token_events])
            assert concatenated == ai_msg["content"], "Concatenated tokens don't match final content"
    
    def test_stream_persists_messages(self, session, notebook):
        """Verify user and assistant messages are persisted after streaming."""
        nb_id = notebook["id"]
        
        # Get current message count
        before = session.get(f"{API}/notebooks/{nb_id}/chat").json()
        before_count = len(before)
        
        # Stream a message
        url = f"{API}/notebooks/{nb_id}/chat/stream"
        with session.post(
            url,
            json={"content": "test persistence", "attachments": []},
            stream=True,
            timeout=60
        ) as r:
            assert r.status_code == 200
            # Consume the stream
            for _ in r.iter_lines():
                pass
        
        # Verify messages were persisted
        after = session.get(f"{API}/notebooks/{nb_id}/chat").json()
        assert len(after) == before_count + 2, "Expected 2 new messages (user + assistant)"
        
        # Verify the last two messages
        user_msg = after[-2]
        ai_msg = after[-1]
        assert user_msg["role"] == "user"
        assert user_msg["content"] == "test persistence"
        assert ai_msg["role"] == "assistant"
        assert ai_msg["meta"]["demo"] is True
        assert ai_msg["meta"]["streamed"] is True
    
    def test_stream_with_session_id(self, session, notebook):
        """Test streaming with explicit session_id parameter."""
        nb_id = notebook["id"]
        
        # Create a new session
        sess_r = session.post(f"{API}/notebooks/{nb_id}/sessions", json={"title": "Stream Test Session"})
        assert sess_r.status_code == 200
        sess_id = sess_r.json()["id"]
        
        # Stream with session_id
        url = f"{API}/notebooks/{nb_id}/chat/stream?session_id={sess_id}"
        with session.post(
            url,
            json={"content": "session test", "attachments": []},
            stream=True,
            timeout=60
        ) as r:
            assert r.status_code == 200
            events = []
            for line in r.iter_lines(decode_unicode=True):
                if line.startswith("data: "):
                    import json
                    events.append(json.loads(line[6:]))
            
            # Verify session_id in meta
            meta = events[0]
            assert meta["session_id"] == sess_id
        
        # Verify messages are in the correct session
        msgs = session.get(f"{API}/notebooks/{nb_id}/chat?session_id={sess_id}").json()
        assert len(msgs) >= 2
        assert msgs[-2]["content"] == "session test"
    
    def test_stream_invalid_notebook_404(self, session):
        """Test streaming with invalid notebook id returns 404."""
        url = f"{API}/notebooks/invalid-notebook-id-xyz/chat/stream"
        with session.post(
            url,
            json={"content": "test", "attachments": []},
            stream=True,
            timeout=10
        ) as r:
            assert r.status_code == 404


# ============ PDF Export ============
class TestPDFExport:
    def test_export_pdf_briefing_doc(self, session, notebook):
        """Test PDF export for briefing_doc artifact."""
        nb_id = notebook["id"]
        
        # Create a briefing_doc artifact
        art_r = session.post(f"{API}/notebooks/{nb_id}/studio/briefing_doc")
        assert art_r.status_code == 200
        art = art_r.json()
        art_id = art["id"]
        
        # Export to PDF
        pdf_url = f"{API}/notebooks/{nb_id}/studio/{art_id}/export.pdf"
        r = session.get(pdf_url, timeout=30)
        assert r.status_code == 200, r.text
        
        # Verify Content-Type
        ct = r.headers.get("content-type", "")
        assert ct.startswith("application/pdf"), f"Expected application/pdf, got {ct}"
        
        # Verify Content-Disposition
        cd = r.headers.get("content-disposition", "")
        assert "attachment" in cd.lower()
        assert "filename=" in cd.lower()
        assert ".pdf" in cd.lower()
        
        # Verify PDF magic bytes
        assert r.content.startswith(b"%PDF-"), "Response doesn't start with PDF magic bytes"
        
        # Verify size (should be > 500 bytes for a real PDF)
        assert len(r.content) > 500, f"PDF too small: {len(r.content)} bytes"
    
    def test_export_pdf_faq(self, session, notebook):
        """Test PDF export for FAQ artifact."""
        nb_id = notebook["id"]
        
        art_r = session.post(f"{API}/notebooks/{nb_id}/studio/faq")
        assert art_r.status_code == 200
        art_id = art_r.json()["id"]
        
        pdf_url = f"{API}/notebooks/{nb_id}/studio/{art_id}/export.pdf"
        r = session.get(pdf_url, timeout=30)
        assert r.status_code == 200
        assert r.headers.get("content-type", "").startswith("application/pdf")
        assert r.content.startswith(b"%PDF-")
        assert len(r.content) > 500
    
    def test_export_pdf_study_guide(self, session, notebook):
        """Test PDF export for study_guide artifact."""
        nb_id = notebook["id"]
        
        art_r = session.post(f"{API}/notebooks/{nb_id}/studio/study_guide")
        assert art_r.status_code == 200
        art_id = art_r.json()["id"]
        
        pdf_url = f"{API}/notebooks/{nb_id}/studio/{art_id}/export.pdf"
        r = session.get(pdf_url, timeout=30)
        assert r.status_code == 200
        assert r.headers.get("content-type", "").startswith("application/pdf")
        assert r.content.startswith(b"%PDF-")
        assert len(r.content) > 500
    
    def test_export_pdf_invalid_artifact_404(self, session, notebook):
        """Test PDF export with invalid artifact id returns 404."""
        nb_id = notebook["id"]
        pdf_url = f"{API}/notebooks/{nb_id}/studio/invalid-artifact-xyz/export.pdf"
        r = session.get(pdf_url)
        assert r.status_code == 404
    
    def test_export_md_still_works(self, session, notebook):
        """Verify existing .md export still works alongside .pdf."""
        nb_id = notebook["id"]
        
        # Create an artifact
        art_r = session.post(f"{API}/notebooks/{nb_id}/studio/quiz")
        assert art_r.status_code == 200
        art_id = art_r.json()["id"]
        
        # Export to markdown
        md_url = f"{API}/notebooks/{nb_id}/studio/{art_id}/export.md"
        r = session.get(md_url)
        assert r.status_code == 200
        assert "text/markdown" in r.headers.get("content-type", "")
        assert "attachment" in r.headers.get("content-disposition", "").lower()


# ============ TTS Length Cap ============
class TestTTSLengthCap:
    def test_tts_length_cap_413(self, session):
        """Test TTS returns 413 when text exceeds 4000 chars."""
        long_text = "a" * 4500
        r = session.post(
            f"{API}/tts/synthesize",
            json={"text": long_text, "language": "en"},
            timeout=10
        )
        assert r.status_code == 413, f"Expected 413, got {r.status_code}"
        
        # Verify error detail mentions limit and char count
        detail = r.json().get("detail", "")
        assert "limit" in detail.lower() or "4000" in detail
        assert "4500" in detail or str(len(long_text)) in detail
    
    def test_tts_empty_text_still_400(self, session):
        """Verify empty text still returns 400."""
        r = session.post(
            f"{API}/tts/synthesize",
            json={"text": "", "language": "en"}
        )
        assert r.status_code == 400
    
    def test_tts_unsupported_language_still_fails(self, session):
        """Verify unsupported language still returns 422/503."""
        r = session.post(
            f"{API}/tts/synthesize",
            json={"text": "Hello world", "language": "de"}
        )
        # Pydantic validation (422) or service error (503)
        assert r.status_code in (422, 503)
        assert r.status_code != 500
    
    def test_tts_valid_short_text_works(self, session):
        """Verify valid short text still works."""
        r = session.post(
            f"{API}/tts/synthesize",
            json={"text": "Hello world, this is a test.", "language": "en"},
            timeout=60
        )
        assert r.status_code == 200, r.text
        data = r.json()
        assert data["language"] == "en"
        assert data["audio_url"].startswith("/api/audio/")
        assert data["audio_url"].endswith(".wav")
        
        # Verify the audio file is reachable
        full_url = f"{BASE_URL}{data['audio_url']}"
        audio_r = requests.get(full_url, timeout=20)
        assert audio_r.status_code == 200
        assert len(audio_r.content) > 1000  # WAV file should be substantial
        # Verify WAV magic bytes
        assert audio_r.content.startswith(b"RIFF") or audio_r.content.startswith(b"audio/wav")
