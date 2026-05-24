# StudyFlow AI — Running Locally

This guide explains how to run StudyFlow AI on your own machine after
downloading the project from Emergent. The application is a NotebookLM-style
study workspace with:

- **Backend:** FastAPI + Motor (async MongoDB) + Piper TTS + trafilatura
- **Frontend:** React (Create React App) + Tailwind + shadcn/ui + Framer Motion
- **Database:** MongoDB
- **Future target:** Tauri desktop app (see `MIGRATION_TO_TAURI.md`)

The app works **without any LLM API key** thanks to a mock/demo provider
that returns grounded, BM25-retrieved citations from your uploaded sources.

---

## 1. Required tools

| Tool | Minimum version | Notes |
|------|----------------|-------|
| Python | 3.11 | Backend |
| Node.js | 18 LTS | Frontend |
| Yarn | 1.22+ | Used in this repo |
| MongoDB | 6.x or 7.x | Local install or Docker |
| espeak-ng | recent | Required by Piper TTS at runtime |

On Debian/Ubuntu:
```bash
sudo apt-get update
sudo apt-get install -y python3 python3-venv python3-pip nodejs yarn mongodb espeak-ng
```

On macOS (Homebrew):
```bash
brew install python node yarn mongodb-community espeak-ng
brew services start mongodb-community
```

On Windows: install Python, Node, Yarn, MongoDB Community Edition, and grab
the `espeak-ng` Windows release from the espeak-ng GitHub.

---

## 2. Project layout

```
studyflow-ai/
├── backend/                 # FastAPI app
│   ├── server.py            # All API routes (prefixed with /api)
│   ├── llm_client.py        # LLM dispatcher (OpenAI / OpenRouter / Gemini /
│   │                        # Anthropic / Ollama) + streaming helpers
│   ├── tts_service.py       # Piper TTS wrapper
│   ├── web_fetch.py         # trafilatura URL ingestion
│   ├── capabilities.py      # Model capability registry
│   ├── requirements.txt
│   ├── static/audio/        # Generated audio (auto-created)
│   └── .env.example         # Copy to .env
│
├── frontend/                # React app
│   ├── src/
│   ├── package.json
│   └── .env.example         # Copy to .env
│
├── models/tts/              # Piper voice models
│   ├── en/voice.onnx        # ~120MB — en_US-ryan-high
│   ├── en/voice.onnx.json
│   ├── ro/voice.onnx        # ~60MB — ro_RO-mihai-medium
│   └── ro/voice.onnx.json
│
├── memory/                  # PRD & notes
├── README_LOCAL_RUN.md      # ← you are here
└── MIGRATION_TO_TAURI.md
```

---

## 3. Configuration — environment variables

Copy the two example files into real `.env` files:

```bash
cp backend/.env.example   backend/.env
cp frontend/.env.example  frontend/.env
```

### backend/.env (minimum required)

```env
# REQUIRED
MONGO_URL=mongodb://localhost:27017
DB_NAME=studyflow

# Piper voice files. The defaults below assume the repo layout above.
PIPER_EN_MODEL_PATH=models/tts/en/voice.onnx
PIPER_RO_MODEL_PATH=models/tts/ro/voice.onnx

# OPTIONAL — leave blank to run in mock/demo mode
OPENAI_API_KEY=
OPENROUTER_API_KEY=
GEMINI_API_KEY=
ANTHROPIC_API_KEY=
OLLAMA_BASE_URL=http://localhost:11434
```

> Note: API keys are normally configured through the **Settings UI**, not
> through environment variables. The env vars above are only used as defaults
> on first boot if you want to pre-seed them.

### frontend/.env

```env
REACT_APP_BACKEND_URL=http://localhost:8001
```

The frontend talks to the backend only through `REACT_APP_BACKEND_URL` —
never hardcode URLs in code.

---

## 4. Backend setup

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate         # Windows: .venv\Scripts\activate
pip install --upgrade pip
pip install -r requirements.txt
```

Make sure MongoDB is running on `mongodb://localhost:27017`, then start the
API:

```bash
uvicorn server:app --reload --host 0.0.0.0 --port 8001
```

Smoke test:
```bash
curl http://localhost:8001/api/
# → {"message":"StudyFlow AI API","version":"2.0.0"}

curl http://localhost:8001/api/tts/status
curl http://localhost:8001/api/capabilities
```

---

## 5. Frontend setup

```bash
cd frontend
yarn install
yarn start          # dev server on http://localhost:3000
```

Production build:
```bash
yarn build          # outputs to frontend/build/
```

The dev server proxies API calls via `REACT_APP_BACKEND_URL` (see
`frontend/.env`).

---

## 6. Piper TTS — voice model files

Piper voices are **not** distributed in the repo. Place them under
`models/tts/<lang>/`:

| Language | Expected files                                |
|----------|-----------------------------------------------|
| English  | `models/tts/en/voice.onnx` + `voice.onnx.json` |
| Romanian | `models/tts/ro/voice.onnx` + `voice.onnx.json` |

Suggested voices:
- English: `en_US-ryan-high.onnx`  (~120 MB)
- Romanian: `ro_RO-mihai-medium.onnx`  (~60 MB)

Download from the official Piper voices repo:
<https://huggingface.co/rhasspy/piper-voices/tree/main>

If a model file is missing, the `/api/tts/status` endpoint will report
`available: false` for that language and the UI will show a friendly
"voice not installed" error instead of crashing.

---

## 7. Verifying everything works

Once backend + frontend are running:

1. Open <http://localhost:3000>
2. Create a notebook
3. Add a source — try both **PDF upload** and **URL ingestion**
   (e.g. `https://en.wikipedia.org/wiki/Retrieval-augmented_generation`)
4. Ask a chat question — you should get a response with `[1]` citations
   and a yellow **DEMO** badge (because no LLM key is configured)
5. Open the **Studio** panel and generate an **Audio Overview**.
   You should hear real Piper-synthesized speech in EN or RO
6. Generate a **Briefing Doc** and try the `.md` and `.pdf` export buttons
7. Open **Settings** — verify the amber prototype-mode banner is visible

---

## 8. Common issues

| Symptom                                                  | Fix |
|----------------------------------------------------------|-----|
| `ModuleNotFoundError` on backend start                  | `pip install -r requirements.txt` |
| Frontend can't reach API                                 | Check `REACT_APP_BACKEND_URL` in `frontend/.env` and that backend is on port 8001 |
| `MongoConnectionError`                                  | Make sure `mongod` is running and `MONGO_URL` matches |
| TTS returns 503 `TTSUnavailable`                        | Voice file missing or `espeak-ng` not installed |
| TTS returns 413                                          | Input text > 4000 chars — split the text |
| Audio plays nothing                                      | Check `backend/static/audio/` — files must be readable |
| Streaming chat shows `streaming failed`                  | Some corporate proxies buffer SSE. The UI auto-retries non-streaming on the next send |
| `Could not extract readable content` on URL ingestion    | The page has too little textual content (returned 422) |
| Studio artifact stuck on "generating"                   | Check backend logs; on real-provider failure it falls back to mock with a DEMO badge |

---

## 9. Running the test suites

```bash
# Backend (pytest)
cd backend
pytest tests/ -q

# Frontend production build sanity
cd frontend
yarn build
```

All iteration 1–3 backend tests should be green.
