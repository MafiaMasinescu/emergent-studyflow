# Migrating StudyFlow AI to a Tauri Desktop App

This document is intended for **after** you've downloaded the project locally
and are ready to package it as a desktop application using
[Tauri](https://tauri.app/). It is **not** an in-Emergent migration plan —
the web prototype stays as-is.

---

## 1. What stays the same

- **React frontend** — entire `frontend/src/` ships unchanged. Tailwind,
  shadcn/ui, Framer Motion and the futurist dark + lime aesthetic all work
  inside a Tauri WebView.
- **FastAPI backend** — keep it as the local sidecar process. Tauri's
  sidecar feature is the simplest path: bundle a `uvicorn` binary (or a
  PyInstaller-built one) and have Tauri spawn it on app start.
- **MongoDB**? Optional. Most desktop users won't want to install MongoDB.
  See section 6 — recommended migration is to swap Motor for SQLite/Tantivy.
- **Piper TTS** — already 100% local. Just bundle the `.onnx` voice files
  inside the Tauri app's `resources/` directory.

## 2. What needs to change

| Concern                       | Web prototype                                | Tauri version                                                  |
|-------------------------------|----------------------------------------------|----------------------------------------------------------------|
| Router                        | `BrowserRouter`                              | **`HashRouter`** (Tauri's `tauri://localhost` doesn't honor history API for deep links — already supported by the codebase) |
| Backend URL                   | `REACT_APP_BACKEND_URL` from `.env`         | `http://127.0.0.1:<dynamic_port>` set at app boot              |
| API key storage               | Plaintext in MongoDB (prototype)             | OS keychain via `tauri-plugin-stronghold` / `keyring`         |
| Audio mount                   | Served at `/api/audio/*.wav`                 | Same, but the FastAPI sidecar serves from a writable app-data dir |
| File uploads (PDF/TXT)        | Sent as multipart over HTTP                  | Use `@tauri-apps/plugin-fs` for instant local-disk reads       |
| DB                            | MongoDB (Motor)                              | SQLite (`aiosqlite`) — see section 6                          |
| Piper voice files             | Loaded from `/app/models/tts/...`            | Loaded from `resourcesDir() + '/models/tts/...'`               |
| Build                         | `yarn build` → static `build/`              | `tauri build` → native installer                              |

---

## 3. Routing — `HashRouter`

If the project currently uses `BrowserRouter`, swap it for `HashRouter`
when wrapping `<App />`:

```jsx
import { HashRouter } from "react-router-dom";
// ...
<HashRouter>
  <App />
</HashRouter>
```

Deep links and command palette navigation will keep working. No other code
changes are required.

---

## 4. Backend URL discovery

The Python sidecar should bind to a free port and write it to a known file
(`%APPDATA%/StudyFlow/backend.port` or equivalent). The Tauri frontend
reads this file at startup via `@tauri-apps/api/fs` and sets it as
`window.__BACKEND_BASE_URL__`. In `frontend/src/lib/api.js` use this in
place of `REACT_APP_BACKEND_URL`:

```js
const API = (window.__BACKEND_BASE_URL__ || process.env.REACT_APP_BACKEND_URL) + "/api";
```

That single change keeps both web prototype and desktop builds working.

---

## 5. Secure API key storage

**Prototype today:** keys are stored in Mongo's `settings` document as
plaintext. The Settings UI explicitly warns users about this.

**Replace with one of:**

- [`tauri-plugin-stronghold`](https://github.com/tauri-apps/plugins-workspace/tree/v2/plugins/stronghold) — best for full vault semantics
- OS-native keychain via the `keyring` crate (Rust side) exposed as a Tauri command
- Windows Credential Manager / macOS Keychain / Linux Secret Service (libsecret)

A minimal implementation is already scaffolded in
`frontend/src/lib/apiKeyVault.js` — replace the in-memory adapter with a
Tauri-backed one:

```js
import { invoke } from "@tauri-apps/api/core";

export const apiKeyVault = {
  getKey:   (id) => invoke("vault_get", { provider: id }),
  setKey:   (id, k) => invoke("vault_set", { provider: id, key: k }),
  deleteKey:(id) => invoke("vault_delete", { provider: id }),
  hasKey:   (id) => invoke("vault_has", { provider: id }).then(Boolean),
};
```

The Rust side (in `src-tauri/src/main.rs`) wraps the chosen backing store.

> ⚠️ **Important:** once secure storage is wired, also update the Settings UI
> banner to drop the "keys are not encrypted" warning. The Tauri build should
> print `Secured by OS keychain` instead.

---

## 6. Database migration: Mongo → SQLite (recommended)

MongoDB is heavyweight for a single-user desktop app. Recommended swap:

- `aiosqlite` for async access
- One table per Mongo collection (notebooks, sources, source_chunks,
  chat_sessions, chat_messages, notes, studio_artifacts, settings)
- IDs already use UUID strings (no ObjectId leakage), so the migration is
  mechanical: only the data layer changes
- Keep BM25 retrieval — `rank-bm25` works the same

Backend changes:
- Replace the `motor.AsyncIOMotorClient` lines in `server.py` with an
  `aiosqlite` wrapper that exposes a similar `db.<collection>.find_one()`
  shape (or refactor the call sites — both are fine).

If you'd rather keep MongoDB, bundle a portable `mongod` binary via
Tauri's resource directory — but that adds ~250 MB to the installer.

---

## 7. Piper voice files

Bundle the `.onnx` and `.onnx.json` files in `src-tauri/resources/models/tts/`.
In `tauri.conf.json`:

```json
"bundle": {
  "resources": ["resources/models/**/*"]
}
```

Then in `tts_service.py`, allow `PIPER_EN_MODEL_PATH` and
`PIPER_RO_MODEL_PATH` to be overridden by the sidecar startup args so the
Tauri launcher can point at the unpacked resource dir.

---

## 8. File uploads

The web prototype uses multipart `POST /sources/upload` for PDFs and TXTs.
In Tauri you can short-circuit this:

1. Use `@tauri-apps/plugin-dialog` to let the user pick files
2. Read them with `@tauri-apps/plugin-fs`
3. POST the bytes directly to the local sidecar — or, better, hand the path
   to a new `POST /sources/upload_path` endpoint that streams from disk to
   avoid copying large PDFs through the WebView's memory.

---

## 9. Known limitations to address during migration

- **Streaming chat over SSE** works fine inside Tauri (the WebView speaks
  standard `fetch` + ReadableStream). No changes needed.
- **Studio artifacts** are stored as JSON blobs — they'll port to SQLite
  as a TEXT column. PDF/Markdown export already works locally.
- **Mind Map** is rendered client-side as SVG — no port needed.
- **PDF artifact export** uses `reportlab` (pure Python). Works inside
  PyInstaller-bundled sidecars.
- **`audio/*.wav` static mount** — make sure the sidecar's static directory
  is writable from the Tauri runtime (use `app_data_dir()`, not
  `resourcesDir()` which is read-only on Windows).
- **Auto-update** — wire `tauri-plugin-updater` after the first stable
  desktop release.

---

## 10. Suggested migration order

1. ✅ Verify the web prototype is green (this iteration).
2. Download the project to your machine.
3. Run it locally per `README_LOCAL_RUN.md` and confirm everything works.
4. `npm create tauri-app@latest` next to `frontend/`, scaffold the Tauri
   shell, point `tauri.conf.json.build.devUrl` at your dev server.
5. Add a Python sidecar entry; bundle Piper voice files as resources.
6. Switch `BrowserRouter` → `HashRouter` and update `api.js` to read the
   backend URL from `window.__BACKEND_BASE_URL__`.
7. Replace MongoDB with `aiosqlite` (largest single change).
8. Wire `tauri-plugin-stronghold` and replace the `apiKeyVault.js`
   in-memory adapter.
9. `tauri build` → installer.

---

## TL;DR

- React + FastAPI + Piper TTS already work locally. **The hard parts are
  done.** The migration is mostly:
    1. Add a Tauri shell (a few config files).
    2. Switch Mongo → SQLite.
    3. Replace the API-key vault adapter with a Tauri-secure one.
- Everything else (citations, BM25, mind map, audio overview, streaming
  chat, capability gating, PDF/MD export) is portable as-is.
