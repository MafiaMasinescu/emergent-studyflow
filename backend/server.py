from fastapi import FastAPI, APIRouter, HTTPException, UploadFile, File, Form
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
import random
from pathlib import Path
from pydantic import BaseModel, Field, ConfigDict
from typing import List, Optional, Literal
import uuid
from datetime import datetime, timezone

import httpx

from llm_client import (
    llm_chat,
    DEFAULT_MODELS,
    PROVIDER_LABELS,
    PROVIDER_MODELS,
)
from retrieval import (
    chunk_text,
    extract_pdf_text,
    bm25_top_k,
    build_grounded_messages,
)


ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

app = FastAPI(title="StudyFlow AI API")
api_router = APIRouter(prefix="/api")

logger = logging.getLogger(__name__)


# ============ Helpers ============

def utcnow_iso():
    return datetime.now(timezone.utc).isoformat()


def mongo_doc(model: BaseModel) -> dict:
    return model.model_dump().copy()


# ============ Models ============

class Notebook(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    title: str
    emoji: str = "📓"
    color: str = "#B4FF00"
    description: str = ""
    sources_count: int = 0
    created_at: str = Field(default_factory=utcnow_iso)
    updated_at: str = Field(default_factory=utcnow_iso)


class NotebookCreate(BaseModel):
    title: str
    emoji: Optional[str] = "📓"
    color: Optional[str] = "#B4FF00"
    description: Optional[str] = ""


class NotebookUpdate(BaseModel):
    title: Optional[str] = None
    emoji: Optional[str] = None
    color: Optional[str] = None
    description: Optional[str] = None


class Source(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    notebook_id: str
    name: str
    type: Literal["pdf", "text", "url", "website", "youtube", "markdown"] = "text"
    content: str = ""
    url: Optional[str] = None
    size_kb: int = 0
    selected: bool = True
    chunk_count: int = 0
    created_at: str = Field(default_factory=utcnow_iso)


class SourceCreate(BaseModel):
    name: str
    type: Literal["pdf", "text", "url", "website", "youtube", "markdown"] = "text"
    content: Optional[str] = ""
    url: Optional[str] = None


class SourceSelectionUpdate(BaseModel):
    selected: bool


class Citation(BaseModel):
    source_id: str
    source_name: str
    snippet: str


class ChatMessage(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    notebook_id: str
    session_id: str
    role: Literal["user", "assistant"]
    content: str
    citations: List[Citation] = []
    created_at: str = Field(default_factory=utcnow_iso)


class ChatSend(BaseModel):
    content: str


class ChatSession(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    notebook_id: str
    title: str = "New chat"
    message_count: int = 0
    created_at: str = Field(default_factory=utcnow_iso)
    updated_at: str = Field(default_factory=utcnow_iso)


class SessionCreate(BaseModel):
    title: Optional[str] = "New chat"


class Note(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    notebook_id: str
    title: str
    content: str
    pinned: bool = False
    created_at: str = Field(default_factory=utcnow_iso)


class NoteCreate(BaseModel):
    title: str
    content: str
    pinned: Optional[bool] = False


class StudioArtifact(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    notebook_id: str
    type: Literal["audio_overview", "mind_map", "quiz", "briefing_doc", "faq", "timeline", "study_guide"]
    title: str
    status: Literal["empty", "generating", "ready"] = "empty"
    data: dict = {}
    created_at: str = Field(default_factory=utcnow_iso)


class Settings(BaseModel):
    model_config = ConfigDict(extra="ignore")
    provider: str = "mock"
    model: str = ""
    api_key: str = ""
    base_url: str = ""
    streaming: bool = True
    auto_cite: bool = True
    reduce_motion: bool = False
    theme: str = "studyflow-dark"


class SettingsUpdate(BaseModel):
    provider: Optional[str] = None
    model: Optional[str] = None
    api_key: Optional[str] = None
    base_url: Optional[str] = None
    streaming: Optional[bool] = None
    auto_cite: Optional[bool] = None
    reduce_motion: Optional[bool] = None
    theme: Optional[str] = None


# ============ Mock AI fallback ============

MOCK_AI_INTROS = [
    "Based on the selected sources, here's what I found:",
    "Looking at your uploaded materials, the key insight is:",
    "From the documents you've added, I can summarize:",
    "Across your sources, the main points are:",
]

MOCK_AI_BODIES = [
    "The central concept revolves around structured knowledge retrieval — your sources emphasize building a personal memory layer that connects ideas across documents.",
    "Three recurring themes appear: (1) document grounding, (2) citation-first responses, and (3) progressive disclosure through layered summaries.",
    "Your sources consistently argue that effective study workflows require a tight feedback loop between reading, summarizing, and recall.",
    "The materials suggest that AI workspaces are most useful when remaining *grounded* — every answer traceable back to a specific passage.",
]


def build_mock_response(user_msg: str, top_chunks: list, sources_meta: list) -> dict:
    intro = random.choice(MOCK_AI_INTROS)
    body = random.choice(MOCK_AI_BODIES)
    if top_chunks:
        body += " " + " ".join(
            [f"[{i+1}]" for i in range(min(3, len(top_chunks)))]
        )
    extra = f"\n\nYour question — *\"{user_msg.strip()[:140]}\"* — relates to {len(top_chunks)} retrieved passage(s) across {len(sources_meta)} source(s)."
    content = f"{intro}\n\n{body}{extra}"
    citations = []
    for c in top_chunks[:5]:
        citations.append({
            "source_id": c["source_id"],
            "source_name": c["source_name"],
            "snippet": (c.get("text") or "")[:200],
        })
    return {"content": content, "citations": citations}


# ============ Settings ============

SETTINGS_KEY = "workspace"  # single-user MVP


async def get_settings_doc() -> Settings:
    doc = await db.settings.find_one({"key": SETTINGS_KEY}, {"_id": 0, "key": 0})
    if not doc:
        return Settings()
    return Settings(**doc)


@api_router.get("/")
async def root():
    return {"message": "StudyFlow AI API", "version": "2.0.0"}


@api_router.get("/settings")
async def get_settings():
    s = await get_settings_doc()
    out = s.model_dump()
    # Mask api_key in responses
    if out.get("api_key"):
        key = out["api_key"]
        out["api_key_set"] = True
        out["api_key_preview"] = (key[:4] + "…" + key[-4:]) if len(key) >= 10 else "set"
        out["api_key"] = ""
    else:
        out["api_key_set"] = False
        out["api_key_preview"] = ""
    return out


@api_router.put("/settings")
async def update_settings(payload: SettingsUpdate):
    current = await get_settings_doc()
    update = current.model_dump()
    for k, v in payload.model_dump().items():
        if v is not None:
            update[k] = v
    update["key"] = SETTINGS_KEY
    await db.settings.update_one({"key": SETTINGS_KEY}, {"$set": update}, upsert=True)
    out = {k: v for k, v in update.items() if k != "key"}
    if out.get("api_key"):
        key = out["api_key"]
        out["api_key_set"] = True
        out["api_key_preview"] = (key[:4] + "…" + key[-4:]) if len(key) >= 10 else "set"
        out["api_key"] = ""
    else:
        out["api_key_set"] = False
        out["api_key_preview"] = ""
    return out


@api_router.get("/settings/providers")
async def list_providers():
    return {
        "providers": [
            {
                "id": pid,
                "label": PROVIDER_LABELS[pid],
                "default_model": DEFAULT_MODELS[pid],
                "models": PROVIDER_MODELS[pid],
                "needs_api_key": pid != "ollama",
            }
            for pid in PROVIDER_LABELS.keys()
        ]
    }


class TestConnectionRequest(BaseModel):
    provider: str
    model: Optional[str] = None
    api_key: Optional[str] = None
    base_url: Optional[str] = None


@api_router.post("/settings/test")
async def test_connection(payload: TestConnectionRequest):
    if payload.provider == "mock":
        return {"ok": True, "message": "Mock provider — no external call needed.", "reply": "pong"}
    try:
        messages = [
            {"role": "system", "content": "Respond with the single word: pong"},
            {"role": "user", "content": "ping"},
        ]
        reply = await llm_chat(
            payload.provider,
            payload.model or DEFAULT_MODELS.get(payload.provider),
            payload.api_key,
            messages,
            base_url=(payload.base_url or None),
        )
        return {"ok": True, "message": "Connection successful", "reply": reply[:200]}
    except httpx.HTTPStatusError as e:
        return {
            "ok": False,
            "message": f"HTTP {e.response.status_code}",
            "detail": (e.response.text or "")[:400],
        }
    except Exception as e:
        return {"ok": False, "message": str(e)[:200]}


# ============ Notebooks ============

@api_router.get("/notebooks", response_model=List[Notebook])
async def list_notebooks():
    return await db.notebooks.find({}, {"_id": 0}).sort("updated_at", -1).to_list(500)


@api_router.post("/notebooks", response_model=Notebook)
async def create_notebook(payload: NotebookCreate):
    nb = Notebook(**payload.model_dump())
    await db.notebooks.insert_one(mongo_doc(nb))
    # auto-create a default chat session
    default = ChatSession(notebook_id=nb.id, title="Main chat")
    await db.chat_sessions.insert_one(mongo_doc(default))
    return nb


@api_router.get("/notebooks/{notebook_id}", response_model=Notebook)
async def get_notebook(notebook_id: str):
    nb = await db.notebooks.find_one({"id": notebook_id}, {"_id": 0})
    if not nb:
        raise HTTPException(status_code=404, detail="Notebook not found")
    return nb


@api_router.patch("/notebooks/{notebook_id}", response_model=Notebook)
async def update_notebook(notebook_id: str, payload: NotebookUpdate):
    update = {k: v for k, v in payload.model_dump().items() if v is not None}
    update["updated_at"] = utcnow_iso()
    result = await db.notebooks.find_one_and_update(
        {"id": notebook_id}, {"$set": update}, return_document=True, projection={"_id": 0}
    )
    if not result:
        raise HTTPException(status_code=404, detail="Notebook not found")
    return result


@api_router.delete("/notebooks/{notebook_id}")
async def delete_notebook(notebook_id: str):
    res = await db.notebooks.delete_one({"id": notebook_id})
    if res.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Notebook not found")
    await db.sources.delete_many({"notebook_id": notebook_id})
    await db.source_chunks.delete_many({"notebook_id": notebook_id})
    await db.chat_messages.delete_many({"notebook_id": notebook_id})
    await db.chat_sessions.delete_many({"notebook_id": notebook_id})
    await db.notes.delete_many({"notebook_id": notebook_id})
    await db.studio_artifacts.delete_many({"notebook_id": notebook_id})
    return {"ok": True}


# ============ Sources ============

async def index_source_chunks(notebook_id: str, source_id: str, source_name: str, text: str) -> int:
    """Chunk and index source text in source_chunks collection."""
    await db.source_chunks.delete_many({"source_id": source_id})
    chunks = chunk_text(text)
    if not chunks:
        return 0
    docs = [
        {
            "id": str(uuid.uuid4()),
            "notebook_id": notebook_id,
            "source_id": source_id,
            "source_name": source_name,
            "index": i,
            "text": c,
            "created_at": utcnow_iso(),
        }
        for i, c in enumerate(chunks)
    ]
    if docs:
        await db.source_chunks.insert_many([d.copy() for d in docs])
    return len(chunks)


@api_router.get("/notebooks/{notebook_id}/sources", response_model=List[Source])
async def list_sources(notebook_id: str):
    return await db.sources.find({"notebook_id": notebook_id}, {"_id": 0}).sort("created_at", -1).to_list(500)


@api_router.post("/notebooks/{notebook_id}/sources", response_model=Source)
async def add_source(notebook_id: str, payload: SourceCreate):
    nb = await db.notebooks.find_one({"id": notebook_id})
    if not nb:
        raise HTTPException(status_code=404, detail="Notebook not found")
    content = payload.content or ""
    size_kb = max(1, len(content.encode("utf-8")) // 1024) if content else random.randint(20, 350)
    src = Source(
        notebook_id=notebook_id,
        name=payload.name,
        type=payload.type,
        content=content,
        url=payload.url,
        size_kb=size_kb,
    )
    # Index chunks (only if content present)
    if content:
        src.chunk_count = await index_source_chunks(notebook_id, src.id, src.name, content)
    await db.sources.insert_one(mongo_doc(src))
    await db.notebooks.update_one(
        {"id": notebook_id},
        {"$inc": {"sources_count": 1}, "$set": {"updated_at": utcnow_iso()}},
    )
    return src


@api_router.post("/notebooks/{notebook_id}/sources/upload", response_model=Source)
async def upload_source(notebook_id: str, file: UploadFile = File(...), name: Optional[str] = Form(None)):
    nb = await db.notebooks.find_one({"id": notebook_id})
    if not nb:
        raise HTTPException(status_code=404, detail="Notebook not found")
    data = await file.read()
    if len(data) > 25 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="File too large (max 25MB)")

    filename = name or file.filename or "upload"
    lower = (file.filename or "").lower()
    if lower.endswith(".pdf") or (file.content_type and "pdf" in file.content_type):
        try:
            content = extract_pdf_text(data)
        except Exception as e:
            raise HTTPException(status_code=400, detail=f"PDF parse failed: {e}")
        stype = "pdf"
    elif lower.endswith(".md") or lower.endswith(".markdown"):
        content = data.decode("utf-8", errors="ignore")
        stype = "markdown"
    else:
        content = data.decode("utf-8", errors="ignore")
        stype = "text"

    src = Source(
        notebook_id=notebook_id,
        name=filename,
        type=stype,
        content=content,
        size_kb=max(1, len(data) // 1024),
    )
    src.chunk_count = await index_source_chunks(notebook_id, src.id, src.name, content)
    await db.sources.insert_one(mongo_doc(src))
    await db.notebooks.update_one(
        {"id": notebook_id},
        {"$inc": {"sources_count": 1}, "$set": {"updated_at": utcnow_iso()}},
    )
    return src


@api_router.patch("/notebooks/{notebook_id}/sources/{source_id}", response_model=Source)
async def update_source_selection(notebook_id: str, source_id: str, payload: SourceSelectionUpdate):
    result = await db.sources.find_one_and_update(
        {"id": source_id, "notebook_id": notebook_id},
        {"$set": {"selected": payload.selected}},
        return_document=True,
        projection={"_id": 0},
    )
    if not result:
        raise HTTPException(status_code=404, detail="Source not found")
    return result


@api_router.delete("/notebooks/{notebook_id}/sources/{source_id}")
async def delete_source(notebook_id: str, source_id: str):
    res = await db.sources.delete_one({"id": source_id, "notebook_id": notebook_id})
    if res.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Source not found")
    await db.source_chunks.delete_many({"source_id": source_id})
    await db.notebooks.update_one(
        {"id": notebook_id},
        {"$inc": {"sources_count": -1}, "$set": {"updated_at": utcnow_iso()}},
    )
    return {"ok": True}


# ============ Chat Sessions ============

async def ensure_default_session(notebook_id: str) -> ChatSession:
    existing = await db.chat_sessions.find_one(
        {"notebook_id": notebook_id}, {"_id": 0}, sort=[("created_at", 1)]
    )
    if existing:
        return ChatSession(**existing)
    s = ChatSession(notebook_id=notebook_id, title="Main chat")
    await db.chat_sessions.insert_one(mongo_doc(s))
    return s


@api_router.get("/notebooks/{notebook_id}/sessions", response_model=List[ChatSession])
async def list_sessions(notebook_id: str):
    items = await db.chat_sessions.find({"notebook_id": notebook_id}, {"_id": 0}).sort("created_at", 1).to_list(500)
    if not items:
        default = await ensure_default_session(notebook_id)
        return [default]
    return items


@api_router.post("/notebooks/{notebook_id}/sessions", response_model=ChatSession)
async def create_session(notebook_id: str, payload: SessionCreate):
    nb = await db.notebooks.find_one({"id": notebook_id})
    if not nb:
        raise HTTPException(status_code=404, detail="Notebook not found")
    s = ChatSession(notebook_id=notebook_id, title=payload.title or "New chat")
    await db.chat_sessions.insert_one(mongo_doc(s))
    return s


@api_router.patch("/notebooks/{notebook_id}/sessions/{session_id}", response_model=ChatSession)
async def rename_session(notebook_id: str, session_id: str, payload: SessionCreate):
    result = await db.chat_sessions.find_one_and_update(
        {"id": session_id, "notebook_id": notebook_id},
        {"$set": {"title": payload.title or "Untitled", "updated_at": utcnow_iso()}},
        return_document=True,
        projection={"_id": 0},
    )
    if not result:
        raise HTTPException(status_code=404, detail="Session not found")
    return result


@api_router.delete("/notebooks/{notebook_id}/sessions/{session_id}")
async def delete_session(notebook_id: str, session_id: str):
    res = await db.chat_sessions.delete_one({"id": session_id, "notebook_id": notebook_id})
    if res.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Session not found")
    await db.chat_messages.delete_many({"notebook_id": notebook_id, "session_id": session_id})
    return {"ok": True}


# ============ Chat ============

@api_router.get("/notebooks/{notebook_id}/chat", response_model=List[ChatMessage])
async def list_chat(notebook_id: str, session_id: Optional[str] = None):
    query = {"notebook_id": notebook_id}
    if session_id:
        query["session_id"] = session_id
    items = await db.chat_messages.find(query, {"_id": 0}).sort("created_at", 1).to_list(2000)
    # backfill session_id if missing on older rows
    for it in items:
        it.setdefault("session_id", session_id or "")
    return items


@api_router.post("/notebooks/{notebook_id}/chat", response_model=List[ChatMessage])
async def send_chat(notebook_id: str, payload: ChatSend, session_id: Optional[str] = None):
    nb = await db.notebooks.find_one({"id": notebook_id})
    if not nb:
        raise HTTPException(status_code=404, detail="Notebook not found")

    # Pick session
    session: Optional[dict] = None
    if session_id:
        session = await db.chat_sessions.find_one(
            {"id": session_id, "notebook_id": notebook_id}, {"_id": 0}
        )
    if not session:
        session_obj = await ensure_default_session(notebook_id)
        session = session_obj.model_dump()
    sid = session["id"]

    # Retrieval over selected sources
    selected_sources = await db.sources.find(
        {"notebook_id": notebook_id, "selected": True}, {"_id": 0}
    ).to_list(500)
    selected_ids = {s["id"] for s in selected_sources}
    all_chunks = await db.source_chunks.find(
        {"notebook_id": notebook_id, "source_id": {"$in": list(selected_ids)}}, {"_id": 0}
    ).to_list(5000) if selected_ids else []

    top = bm25_top_k(payload.content, all_chunks, k=5) if all_chunks else []
    top_chunks = [c for c, _ in top]

    # History
    history = await db.chat_messages.find(
        {"notebook_id": notebook_id, "session_id": sid}, {"_id": 0}
    ).sort("created_at", 1).to_list(200)

    # Persist user msg
    user_msg = ChatMessage(notebook_id=notebook_id, session_id=sid, role="user", content=payload.content)
    await db.chat_messages.insert_one(mongo_doc(user_msg))

    # Call LLM (or fall back to mock)
    settings = await get_settings_doc()
    citations_payload = []
    used_mock = False
    if settings.provider and settings.provider != "mock" and (settings.api_key or settings.provider == "ollama"):
        messages = build_grounded_messages(payload.content, top_chunks, history)
        try:
            reply_text = await llm_chat(
                settings.provider,
                settings.model or DEFAULT_MODELS.get(settings.provider, ""),
                settings.api_key or None,
                messages,
                base_url=(settings.base_url or None),
            )
        except httpx.HTTPStatusError as e:
            logger.warning(f"LLM HTTP {e.response.status_code}: {e.response.text[:200]}")
            reply_text = (
                f"⚠️ LLM provider returned HTTP {e.response.status_code}. "
                f"Falling back to a grounded mock summary so the chat keeps moving.\n\n"
                + build_mock_response(payload.content, top_chunks, selected_sources)["content"]
            )
            used_mock = True
        except Exception as e:
            logger.exception("LLM call failed")
            reply_text = (
                f"⚠️ Could not reach the LLM ({type(e).__name__}). Using mock fallback.\n\n"
                + build_mock_response(payload.content, top_chunks, selected_sources)["content"]
            )
            used_mock = True
        # Build citations from retrieved chunks (real ones, not from LLM output parsing)
        for c in top_chunks[:5]:
            citations_payload.append({
                "source_id": c["source_id"],
                "source_name": c["source_name"],
                "snippet": (c.get("text") or "")[:240],
            })
    else:
        mock = build_mock_response(payload.content, top_chunks, selected_sources)
        reply_text = mock["content"]
        citations_payload = mock["citations"]
        used_mock = True

    citations = [Citation(**c) for c in citations_payload]
    ai_msg = ChatMessage(
        notebook_id=notebook_id,
        session_id=sid,
        role="assistant",
        content=reply_text,
        citations=citations,
    )
    await db.chat_messages.insert_one(mongo_doc(ai_msg))

    # Update session metadata + auto-title from first user message
    new_title = session.get("title", "")
    if session.get("message_count", 0) == 0 and not new_title.strip().lower().startswith("main"):
        pass
    if (session.get("message_count", 0) == 0):
        snippet = payload.content.strip()[:60]
        if snippet:
            new_title = snippet
    await db.chat_sessions.update_one(
        {"id": sid},
        {"$inc": {"message_count": 2}, "$set": {"updated_at": utcnow_iso(), "title": new_title or session.get("title", "New chat")}},
    )
    await db.notebooks.update_one({"id": notebook_id}, {"$set": {"updated_at": utcnow_iso()}})
    return [user_msg, ai_msg]


@api_router.delete("/notebooks/{notebook_id}/chat")
async def clear_chat(notebook_id: str, session_id: Optional[str] = None):
    q = {"notebook_id": notebook_id}
    if session_id:
        q["session_id"] = session_id
    await db.chat_messages.delete_many(q)
    if session_id:
        await db.chat_sessions.update_one({"id": session_id}, {"$set": {"message_count": 0}})
    return {"ok": True}


# ============ Notes ============

@api_router.get("/notebooks/{notebook_id}/notes", response_model=List[Note])
async def list_notes(notebook_id: str):
    return await db.notes.find({"notebook_id": notebook_id}, {"_id": 0}).sort("created_at", -1).to_list(500)


@api_router.post("/notebooks/{notebook_id}/notes", response_model=Note)
async def create_note(notebook_id: str, payload: NoteCreate):
    nb = await db.notebooks.find_one({"id": notebook_id})
    if not nb:
        raise HTTPException(status_code=404, detail="Notebook not found")
    note = Note(notebook_id=notebook_id, **payload.model_dump())
    await db.notes.insert_one(mongo_doc(note))
    return note


@api_router.delete("/notebooks/{notebook_id}/notes/{note_id}")
async def delete_note(notebook_id: str, note_id: str):
    res = await db.notes.delete_one({"id": note_id, "notebook_id": notebook_id})
    if res.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Note not found")
    return {"ok": True}


# ============ Studio ============

STUDIO_TYPES = {
    "audio_overview": "Audio Overview",
    "mind_map": "Mind Map",
    "quiz": "Quiz",
    "briefing_doc": "Briefing Doc",
    "faq": "FAQ",
    "timeline": "Timeline",
    "study_guide": "Study Guide",
}


def mock_studio_data(type_: str, sources: list) -> dict:
    src_names = [s["name"] for s in sources][:5] or ["Untitled Source"]
    if type_ == "audio_overview":
        return {
            "duration_seconds": 412,
            "hosts": ["Alex", "Jordan"],
            "summary": f"A 7-minute deep dive synthesizing {len(sources)} source(s) into a conversational podcast.",
            "transcript_preview": "Alex: Welcome back to StudyFlow. Today we're unpacking your notes…\nJordan: Right — the recurring theme here is grounded retrieval…",
        }
    if type_ == "mind_map":
        return {
            "nodes": [
                {"id": "root", "label": "Core Concept"},
                {"id": "n1", "label": "Retrieval"},
                {"id": "n2", "label": "Citations"},
                {"id": "n3", "label": "Spaced Recall"},
                {"id": "n4", "label": "Summarization"},
            ],
            "edges": [["root", "n1"], ["root", "n2"], ["root", "n3"], ["root", "n4"]],
        }
    if type_ == "quiz":
        return {
            "questions": [
                {
                    "q": "What is the main purpose of citation-first AI responses?",
                    "options": ["Speed", "Trust & traceability", "Compression", "Translation"],
                    "answer": 1,
                    "explanation": "Citation-first responses keep every claim traceable back to a source passage.",
                },
                {
                    "q": "Which technique is highlighted as highest-leverage for recall?",
                    "options": ["Skim re-reading", "Spaced repetition", "Highlighting", "Listening once"],
                    "answer": 1,
                    "explanation": "Spaced repetition combined with active recall yields the strongest retention gains.",
                },
                {
                    "q": "RAG stands for…",
                    "options": ["Random Access Gen", "Retrieval-Augmented Generation", "Recurrent AI Graph", "Re-Aligned Grounding"],
                    "answer": 1,
                    "explanation": "RAG = Retrieval-Augmented Generation — the foundation of grounded AI workspaces.",
                },
            ]
        }
    if type_ == "briefing_doc":
        return {
            "title": "Executive Briefing",
            "sections": [
                {"heading": "Overview", "body": f"Synthesis across {len(sources)} sources: {', '.join(src_names)}."},
                {"heading": "Key Findings", "body": "Three recurring themes: grounded retrieval, citation discipline, layered summaries."},
                {"heading": "Action Items", "body": "1) Map sources to concepts. 2) Generate flashcards. 3) Schedule spaced reviews."},
            ],
        }
    if type_ == "faq":
        return {
            "items": [
                {"q": "What's the fastest way to start studying?", "a": "Upload 2–3 sources, then generate a Briefing Doc and a Quiz."},
                {"q": "How are citations chosen?", "a": "Citations are selected from the highest-similarity passages in your selected sources."},
                {"q": "Can I edit AI-generated notes?", "a": "Yes — every artifact is editable and exportable."},
            ]
        }
    if type_ == "timeline":
        return {
            "events": [
                {"date": "Step 1", "title": "Ingestion", "body": "Sources parsed and indexed."},
                {"date": "Step 2", "title": "Embedding", "body": "Semantic vectors generated per chunk."},
                {"date": "Step 3", "title": "Retrieval", "body": "Top-k passages fetched per query."},
                {"date": "Step 4", "title": "Synthesis", "body": "Grounded answer composed with citations."},
            ]
        }
    if type_ == "study_guide":
        return {
            "title": "Study Guide",
            "outline": [
                "1. Foundations of grounded AI",
                "2. Retrieval pipelines",
                "3. Evaluation & trust",
                "4. Active recall strategies",
                "5. Long-term memory systems",
            ],
        }
    return {}


@api_router.get("/notebooks/{notebook_id}/studio", response_model=List[StudioArtifact])
async def list_studio(notebook_id: str):
    return await db.studio_artifacts.find({"notebook_id": notebook_id}, {"_id": 0}).sort("created_at", -1).to_list(200)


@api_router.post("/notebooks/{notebook_id}/studio/{type_}", response_model=StudioArtifact)
async def generate_studio(notebook_id: str, type_: str):
    if type_ not in STUDIO_TYPES:
        raise HTTPException(status_code=400, detail="Unknown studio type")
    nb = await db.notebooks.find_one({"id": notebook_id})
    if not nb:
        raise HTTPException(status_code=404, detail="Notebook not found")
    sources = await db.sources.find(
        {"notebook_id": notebook_id, "selected": True}, {"_id": 0}
    ).to_list(500)
    artifact = StudioArtifact(
        notebook_id=notebook_id,
        type=type_,
        title=STUDIO_TYPES[type_],
        status="ready",
        data=mock_studio_data(type_, sources),
    )
    await db.studio_artifacts.insert_one(mongo_doc(artifact))
    return artifact


@api_router.delete("/notebooks/{notebook_id}/studio/{artifact_id}")
async def delete_studio(notebook_id: str, artifact_id: str):
    res = await db.studio_artifacts.delete_one({"id": artifact_id, "notebook_id": notebook_id})
    if res.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Artifact not found")
    return {"ok": True}


# ============ Analytics ============

@api_router.get("/analytics/overview")
async def analytics_overview():
    nb_count = await db.notebooks.count_documents({})
    src_count = await db.sources.count_documents({})
    msg_count = await db.chat_messages.count_documents({})
    note_count = await db.notes.count_documents({})
    artifact_count = await db.studio_artifacts.count_documents({})
    session_count = await db.chat_sessions.count_documents({})

    # Activity per day (last 30)
    from collections import Counter
    counter = Counter()
    # Pull recent created_at values across notebooks + messages + artifacts
    cursor = db.chat_messages.find({}, {"_id": 0, "created_at": 1}).sort("created_at", -1).limit(2000)
    async for m in cursor:
        d = (m.get("created_at") or "")[:10]
        if d:
            counter[d] += 1

    # Last 30 days as ordered list
    from datetime import timedelta
    today = datetime.now(timezone.utc).date()
    activity = []
    for i in range(29, -1, -1):
        d = (today - timedelta(days=i)).isoformat()
        activity.append({"date": d, "count": counter.get(d, 0)})

    # Top notebooks by activity
    top_nbs_cursor = db.notebooks.find({}, {"_id": 0}).sort("updated_at", -1).limit(5)
    top_nbs = await top_nbs_cursor.to_list(5)

    # Source type breakdown
    source_types = {}
    cursor2 = db.sources.find({}, {"_id": 0, "type": 1})
    async for s in cursor2:
        t = s.get("type") or "text"
        source_types[t] = source_types.get(t, 0) + 1

    # Studio artifact breakdown
    artifact_types = {}
    cursor3 = db.studio_artifacts.find({}, {"_id": 0, "type": 1})
    async for a in cursor3:
        t = a.get("type") or "other"
        artifact_types[t] = artifact_types.get(t, 0) + 1

    return {
        "totals": {
            "notebooks": nb_count,
            "sources": src_count,
            "messages": msg_count,
            "notes": note_count,
            "artifacts": artifact_count,
            "sessions": session_count,
        },
        "activity_30d": activity,
        "top_notebooks": top_nbs,
        "source_types": source_types,
        "artifact_types": artifact_types,
    }


# ============ Boot ============

app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get('CORS_ORIGINS', '*').split(','),
    allow_methods=["*"],
    allow_headers=["*"],
)

logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)


@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()
