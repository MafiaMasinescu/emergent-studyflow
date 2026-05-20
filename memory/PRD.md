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

## P0 / P1 / P2 backlog (next iterations)
**P0** (NotebookLM gaps)
- Real file ingestion (PDF/TXT parsing) — currently mocked.
- Wire real provider (Ollama / OpenRouter / Gemini) via Settings.
- Audio Overview generator with real TTS.
- Real semantic retrieval (embeddings index) → citation accuracy.

**P1** (StudyFlow extras requested)
- Analytics & progress dashboard with heatmaps + quiz performance.
- Knowledge graph view (full interactive).
- Multi-chat sessions per notebook.
- File-management system (folders, smart tags).

**P2** (polish)
- Theme switcher (Solar Lime / Aurora Cyan presets already stubbed).
- Tauri Rust shell + CLI build script.
- Mobile-optimised compact view.
- Share/export artifacts.

## Next tasks
1. Run end-to-end testing across backend + UI.
2. Connect real LLM via Settings page once user supplies key/provider.
3. Replace mock studio artifacts with real generation pipelines.
