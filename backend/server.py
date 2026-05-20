from fastapi import FastAPI, APIRouter, HTTPException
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


ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

app = FastAPI(title="StudyFlow AI API")
api_router = APIRouter(prefix="/api")


# ============ Models ============

def utcnow_iso():
    return datetime.now(timezone.utc).isoformat()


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
    role: Literal["user", "assistant"]
    content: str
    citations: List[Citation] = []
    created_at: str = Field(default_factory=utcnow_iso)


class ChatSend(BaseModel):
    content: str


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


# ============ Mock AI helpers ============

MOCK_AI_INTROS = [
    "Based on the selected sources, here's what I found:",
    "Looking at your uploaded materials, the key insight is:",
    "From the documents you've added, I can summarize:",
    "Across your sources, the main points are:",
]

MOCK_AI_BODIES = [
    "The central concept revolves around structured knowledge retrieval — your sources emphasize building a personal memory layer that connects ideas across documents. This is achieved through embedding-based semantic indexing and contextual retrieval.",
    "Three recurring themes appear across your materials: (1) document grounding to reduce hallucinations, (2) citation-first responses to preserve trust, and (3) progressive disclosure of complex ideas through layered summaries.",
    "Your sources consistently argue that effective study workflows require a tight feedback loop between reading, summarizing, and recall. Spaced repetition and active recall are highlighted as the highest-leverage techniques.",
    "The materials suggest that AI workspaces are most useful when they remain *grounded* — that is, every answer is traceable back to a specific passage. This is the principle behind retrieval-augmented generation (RAG).",
]


def build_mock_response(user_msg: str, sources: list) -> dict:
    intro = random.choice(MOCK_AI_INTROS)
    body = random.choice(MOCK_AI_BODIES)
    extra = f"\n\nYour question — *\"{user_msg.strip()[:140]}\"* — relates directly to the patterns observed in {len(sources)} source(s)."
    content = f"{intro}\n\n{body}{extra}"
    citations = []
    for s in sources[:3]:
        citations.append({
            "source_id": s["id"],
            "source_name": s["name"],
            "snippet": (s.get("content") or "")[:160] or f"Reference passage from {s['name']}.",
        })
    return {"content": content, "citations": citations}


# ============ Routes: Notebooks ============

@api_router.get("/")
async def root():
    return {"message": "StudyFlow AI API", "version": "1.0.0"}


@api_router.get("/notebooks", response_model=List[Notebook])
async def list_notebooks():
    items = await db.notebooks.find({}, {"_id": 0}).sort("updated_at", -1).to_list(500)
    return items


@api_router.post("/notebooks", response_model=Notebook)
async def create_notebook(payload: NotebookCreate):
    nb = Notebook(**payload.model_dump())
    doc = nb.model_dump()
    await db.notebooks.insert_one(doc.copy())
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
    await db.chat_messages.delete_many({"notebook_id": notebook_id})
    await db.notes.delete_many({"notebook_id": notebook_id})
    await db.studio_artifacts.delete_many({"notebook_id": notebook_id})
    return {"ok": True}


# ============ Routes: Sources ============

@api_router.get("/notebooks/{notebook_id}/sources", response_model=List[Source])
async def list_sources(notebook_id: str):
    items = await db.sources.find({"notebook_id": notebook_id}, {"_id": 0}).sort("created_at", -1).to_list(500)
    return items


@api_router.post("/notebooks/{notebook_id}/sources", response_model=Source)
async def add_source(notebook_id: str, payload: SourceCreate):
    nb = await db.notebooks.find_one({"id": notebook_id})
    if not nb:
        raise HTTPException(status_code=404, detail="Notebook not found")
    size_kb = max(1, len((payload.content or "")) // 1024) if payload.content else random.randint(20, 350)
    src = Source(
        notebook_id=notebook_id,
        name=payload.name,
        type=payload.type,
        content=payload.content or "",
        url=payload.url,
        size_kb=size_kb,
    )
    await db.sources.insert_one(src.model_dump().copy())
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
    await db.notebooks.update_one(
        {"id": notebook_id},
        {"$inc": {"sources_count": -1}, "$set": {"updated_at": utcnow_iso()}},
    )
    return {"ok": True}


# ============ Routes: Chat ============

@api_router.get("/notebooks/{notebook_id}/chat", response_model=List[ChatMessage])
async def list_chat(notebook_id: str):
    items = await db.chat_messages.find({"notebook_id": notebook_id}, {"_id": 0}).sort("created_at", 1).to_list(1000)
    return items


@api_router.post("/notebooks/{notebook_id}/chat", response_model=List[ChatMessage])
async def send_chat(notebook_id: str, payload: ChatSend):
    nb = await db.notebooks.find_one({"id": notebook_id})
    if not nb:
        raise HTTPException(status_code=404, detail="Notebook not found")

    selected_sources = await db.sources.find(
        {"notebook_id": notebook_id, "selected": True}, {"_id": 0}
    ).to_list(500)

    user_msg = ChatMessage(notebook_id=notebook_id, role="user", content=payload.content)
    await db.chat_messages.insert_one(user_msg.model_dump().copy())

    ai = build_mock_response(payload.content, selected_sources)
    citations = [Citation(**c) for c in ai["citations"]]
    ai_msg = ChatMessage(
        notebook_id=notebook_id,
        role="assistant",
        content=ai["content"],
        citations=citations,
    )
    await db.chat_messages.insert_one(ai_msg.model_dump().copy())
    await db.notebooks.update_one({"id": notebook_id}, {"$set": {"updated_at": utcnow_iso()}})
    return [user_msg, ai_msg]


@api_router.delete("/notebooks/{notebook_id}/chat")
async def clear_chat(notebook_id: str):
    await db.chat_messages.delete_many({"notebook_id": notebook_id})
    return {"ok": True}


# ============ Routes: Notes ============

@api_router.get("/notebooks/{notebook_id}/notes", response_model=List[Note])
async def list_notes(notebook_id: str):
    items = await db.notes.find({"notebook_id": notebook_id}, {"_id": 0}).sort("created_at", -1).to_list(500)
    return items


@api_router.post("/notebooks/{notebook_id}/notes", response_model=Note)
async def create_note(notebook_id: str, payload: NoteCreate):
    nb = await db.notebooks.find_one({"id": notebook_id})
    if not nb:
        raise HTTPException(status_code=404, detail="Notebook not found")
    note = Note(notebook_id=notebook_id, **payload.model_dump())
    await db.notes.insert_one(note.model_dump().copy())
    return note


@api_router.delete("/notebooks/{notebook_id}/notes/{note_id}")
async def delete_note(notebook_id: str, note_id: str):
    res = await db.notes.delete_one({"id": note_id, "notebook_id": notebook_id})
    if res.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Note not found")
    return {"ok": True}


# ============ Routes: Studio ============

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
            "summary": f"A {7}-minute deep dive synthesizing {len(sources)} source(s) into a conversational podcast.",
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
    items = await db.studio_artifacts.find({"notebook_id": notebook_id}, {"_id": 0}).sort("created_at", -1).to_list(200)
    return items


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
    await db.studio_artifacts.insert_one(artifact.model_dump().copy())
    return artifact


@api_router.delete("/notebooks/{notebook_id}/studio/{artifact_id}")
async def delete_studio(notebook_id: str, artifact_id: str):
    res = await db.studio_artifacts.delete_one({"id": artifact_id, "notebook_id": notebook_id})
    if res.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Artifact not found")
    return {"ok": True}


# Include the router in the main app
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
logger = logging.getLogger(__name__)


@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()
