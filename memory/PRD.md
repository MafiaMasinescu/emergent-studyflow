# StudyFlow AI — Product Requirements Document

## Original problem statement
Build a NotebookLM-style AI study workspace ("StudyFlow AI"). Iteration 1 must mirror NotebookLM (Sources | Chat | Studio + Notes). Visual direction: futurist, premium, minimalist, cinematic, AI-native, Apple-level polish. Palette: bg #010203, secondary #15171A, cards #1E2228, accent #B4FF00, text white. Tauri-compatible. Include a secondary Developer Documentation page with interactive file explorer + setup guide.

## User decisions (from ask_human)
- AI integration: **mocked**, user will plug their own API key (Ollama / OpenRouter / Gemini / etc.) later.
- Auth: **none** (skip for MVP).
- Stack: **Emergent** React JS + Tailwind + shadcn/ui + FastAPI + MongoDB.
- Scope iteration 1: **strict NotebookLM parity** (Sources upload, Chat, Notes, Studio).

## User personas
- Self-studying students who collect PDFs/articles and want grounded summaries + quizzes.
- Researchers building a personal knowledge layer.
- Curious learners using NotebookLM-like workflows on desktop.

## Core requirements (static)
- 3-column workspace per notebook.
- Sources panel: upload (mock), select/deselect, delete, search.
- Chat: cited responses, suggested prompts, streaming animation, save as note.
- Studio: 7 generators (Audio Overview, Mind Map, Quiz, Briefing, FAQ, Timeline, Study Guide).
- Notes overlay drawer.
- Notebook dashboard with create/delete + emoji+color customisation.
- Developer Documentation page (file tree + code viewer + setup guide).
- Settings page (provider/key placeholders).
- Onboarding welcome screen.
- Command palette (⌘K) for navigation.
- HashRouter for Tauri compatibility.
- Custom palette via CSS vars; Satoshi + JetBrains Mono fonts.

## Implemented in v1.0 (2026-02)
- Backend FastAPI: notebooks/sources/chat/notes/studio CRUD + mock AI w/ citations.
- React frontend: Dashboard, Notebook (3-col), Settings, Documentation, Onboarding.
- Shared AppShell rail + CommandPalette (⌘K).
- Framer Motion micro-interactions (page transitions, hover lift, typing dots, ambient glows, artifact slide-in).
- Add-source modal with Upload/Link/Paste-text tabs and sample files.
- Studio bento grid with type-specific artifact viewers (interactive quiz, mind-map placement, audio mock, timeline, etc.).
- Notes overlay with create/save/delete.
- All interactive elements expose `data-testid`.
- Tauri-friendly: HashRouter, no window-only APIs.

## Implemented in v2.0 (2026-05)
- **Real multi-provider LLM** integration (OpenAI, OpenRouter, Gemini, Anthropic, Ollama) via `llm_client.py` (httpx, async). Gemini systemInstruction + Anthropic separate `system` field mappings.
- **Settings persistence** in MongoDB. API keys never echoed back (masked preview). Test-connection endpoint with graceful error reporting.
- **Real PDF parsing** via PyMuPDF + automatic text chunking (220 words, 40 overlap).
- **BM25 retrieval** over indexed source chunks → real citations even in mock mode.
- **Multi-chat sessions** per notebook with inline rename, delete, auto-title from first message.
- **Analytics dashboard**: stat cards, 30-day activity heatmap, source/artifact breakdowns, top notebooks list.
- **Theme switcher** (StudyFlow Dark / Solar Lime / Aurora Cyan) via CSS variables + localStorage.
- **Real file upload** (multipart, drag&drop, 25MB cap) at `/api/notebooks/{id}/sources/upload`.
- Inline citation chips with stable test ids.
- 35/35 backend pytest tests passing.

## Implemented in v2.1 (2026-05)
- **Local Piper TTS** for Audio Overview — bundled EN (`en_US-ryan-high`) + RO (`ro_RO-mihai-medium`) ONNX voices at `/app/models/tts/{lang}/voice.onnx`. Lazy-loaded `tts_service.py` with `TTSUnavailableError` for graceful missing-model errors. Audio served via `/api/audio/*.wav` static mount.
- **Audio Overview UI**: EN/RO language picker, real Generate-audio button, HTML5 audio player with controls, error banner when voice model missing.
- **Real LLM Studio artifacts** (all 7 types): when a non-mock provider is configured, `llm_generate_artifact()` builds a grounded prompt from selected sources and parses JSON output. Falls back to mock + visible DEMO badge when LLM fails or no key is set.
- **Web-fetch URL sources** via `web_fetch.py` (httpx + trafilatura) at `POST /api/notebooks/{id}/sources/url` — fetches page, extracts clean readable text, indexes chunks. Returns clear 422 on empty pages / 502 on network errors.
- **Model capability registry** (`capabilities.py`) — 25+ models with text/images/streaming/tools flags. Image attachments are gated UI-side AND server-side dropped if model lacks vision.
- **Image attachments in chat** — PNG/JPG/WEBP up to 4MB each, base64-encoded, preview thumbnails with X button. Hard capability check: button disabled + warning banner when current model is text-only.
- **Markdown export** for any Studio artifact: `GET /api/notebooks/{id}/studio/{aid}/export.md`. `.md` download button in artifact viewer header.
- **DEMO badges** on mock/demo artifacts AND assistant chat messages (`m.meta.demo`).
- **Interactive Mind Map** view (SVG-based, zoom in/out, click-to-select node detail panel).
- **ApiKeyVault abstraction** (`apiKeyVault.js`) — delegates to backend in web prototype with clear TODO for Tauri OS-keychain migration.
- Settings copy updated to clearly disclose "demo-only" key storage.

## P0 / P1 / P2 backlog
**P0** (NotebookLM gaps remaining)
- Audio Overview generator with real TTS (ElevenLabs / OpenAI TTS).
- Real Studio artifacts (briefing/quiz/mind-map) generated from the LLM instead of mock data.
- Web fetch for URL sources (currently saved as references only).
- API key encryption at rest (currently plaintext in MongoDB — UI copy promises encryption).

**P1**
- Multi-modal chat (image + audio attachments).
- Streaming responses (UI scaffold ready via settings.streaming).
- Knowledge graph view (full interactive).
- File-management system (folders, smart tags).
- Export artifacts to PDF / Markdown.

**P2** (polish)
- Mobile-optimised compact view.
- Tauri Rust shell + CLI build script.
- Public share links (read-only notebook view).
- Workspace presets / templates.

## Next tasks
1. Wire a real LLM provider end-to-end (user pastes key → real responses with grounded BM25 retrieval).
2. Audio Overview + TTS integration (needs ElevenLabs or OpenAI TTS API key).
3. Encrypt API keys at rest (Fernet + master key from env).
