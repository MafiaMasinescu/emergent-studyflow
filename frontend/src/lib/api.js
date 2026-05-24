import axios from "axios";

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
export const API = `${BACKEND_URL}/api`;

const client = axios.create({
  baseURL: API,
  headers: { "Content-Type": "application/json" },
});

// Notebooks
export const listNotebooks = () => client.get("/notebooks").then((r) => r.data);
export const createNotebook = (payload) =>
  client.post("/notebooks", payload).then((r) => r.data);
export const getNotebook = (id) =>
  client.get(`/notebooks/${id}`).then((r) => r.data);
export const updateNotebook = (id, payload) =>
  client.patch(`/notebooks/${id}`, payload).then((r) => r.data);
export const deleteNotebook = (id) =>
  client.delete(`/notebooks/${id}`).then((r) => r.data);

// Sources
export const listSources = (nbId) =>
  client.get(`/notebooks/${nbId}/sources`).then((r) => r.data);
export const addSource = (nbId, payload) =>
  client.post(`/notebooks/${nbId}/sources`, payload).then((r) => r.data);
export const addUrlSource = (nbId, url) =>
  client.post(`/notebooks/${nbId}/sources/url`, { url }).then((r) => r.data);
export const uploadSource = (nbId, file, name) => {
  const fd = new FormData();
  fd.append("file", file);
  if (name) fd.append("name", name);
  return axios
    .post(`${API}/notebooks/${nbId}/sources/upload`, fd, {
      headers: { "Content-Type": "multipart/form-data" },
    })
    .then((r) => r.data);
};
export const updateSourceSelection = (nbId, sourceId, selected) =>
  client
    .patch(`/notebooks/${nbId}/sources/${sourceId}`, { selected })
    .then((r) => r.data);
export const deleteSource = (nbId, sourceId) =>
  client.delete(`/notebooks/${nbId}/sources/${sourceId}`).then((r) => r.data);

// Capabilities
export const listCapabilities = () =>
  client.get("/capabilities").then((r) => r.data);
export const getModelCapabilities = (model) =>
  client.get(`/capabilities/${encodeURIComponent(model)}`).then((r) => r.data);

// TTS
export const ttsStatus = () => client.get("/tts/status").then((r) => r.data);
export const ttsSynthesize = (text, language = "en") =>
  client.post("/tts/synthesize", { text, language }).then((r) => r.data);

// Artifact export
export const exportArtifactUrl = (nbId, artifactId) =>
  `${API}/notebooks/${nbId}/studio/${artifactId}/export.md`;
export const exportArtifactPdfUrl = (nbId, artifactId) =>
  `${API}/notebooks/${nbId}/studio/${artifactId}/export.pdf`;

// Sessions
export const listSessions = (nbId) =>
  client.get(`/notebooks/${nbId}/sessions`).then((r) => r.data);
export const createSession = (nbId, title) =>
  client.post(`/notebooks/${nbId}/sessions`, { title }).then((r) => r.data);
export const renameSession = (nbId, sid, title) =>
  client.patch(`/notebooks/${nbId}/sessions/${sid}`, { title }).then((r) => r.data);
export const deleteSession = (nbId, sid) =>
  client.delete(`/notebooks/${nbId}/sessions/${sid}`).then((r) => r.data);

// Chat
export const listChat = (nbId, sid) =>
  client
    .get(`/notebooks/${nbId}/chat`, { params: sid ? { session_id: sid } : {} })
    .then((r) => r.data);
export const sendChat = (nbId, content, sid, attachments = []) =>
  client
    .post(
      `/notebooks/${nbId}/chat`,
      { content, attachments },
      { params: sid ? { session_id: sid } : {} }
    )
    .then((r) => r.data);

/**
 * Stream a chat reply via SSE.
 *
 * Usage:
 *   const ctrl = streamChat(nbId, "hello", sid, [], {
 *     onMeta:  (m) => { ... },
 *     onToken: (t) => { ... },        // each text slice
 *     onCitations: (c) => { ... },
 *     onDone:  (assistantMsg) => { ... },
 *     onError: (err) => { ... },
 *   });
 *   // ctrl.abort()  → cancel
 *
 * Falls back gracefully to non-streaming sendChat if the connection cannot
 * be opened (network blocked / proxy buffering, etc.). The fallback handler
 * still calls onDone with the final assistant message.
 */
export function streamChat(nbId, content, sid, attachments = [], handlers = {}) {
  const ctrl = new AbortController();
  const url = `${API}/notebooks/${nbId}/chat/stream${
    sid ? `?session_id=${encodeURIComponent(sid)}` : ""
  }`;
  const safe = (fn, ...args) => {
    try {
      fn?.(...args);
    } catch {
      /* swallow handler errors */
    }
  };

  (async () => {
    let opened = false;
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "text/event-stream" },
        body: JSON.stringify({ content, attachments }),
        signal: ctrl.signal,
      });
      if (!res.ok || !res.body) {
        throw new Error(`stream HTTP ${res.status}`);
      }
      opened = true;
      const reader = res.body.getReader();
      const decoder = new TextDecoder("utf-8");
      let buf = "";
      // SSE: split on blank line
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        const events = buf.split("\n\n");
        buf = events.pop() || "";
        for (const evt of events) {
          const lines = evt.split("\n").filter((l) => l.startsWith("data:"));
          if (!lines.length) continue;
          const payload = lines.map((l) => l.slice(5).trim()).join("");
          if (!payload) continue;
          let obj;
          try {
            obj = JSON.parse(payload);
          } catch {
            continue;
          }
          if (obj.type === "meta") safe(handlers.onMeta, obj);
          else if (obj.type === "token") safe(handlers.onToken, obj.text || "");
          else if (obj.type === "citations") safe(handlers.onCitations, obj.citations || []);
          else if (obj.type === "done") safe(handlers.onDone, obj.assistant_message);
          else if (obj.type === "error") safe(handlers.onError, new Error(obj.message));
        }
      }
    } catch (err) {
      if (ctrl.signal.aborted) return;
      // Streaming unavailable → fall back to non-streaming once
      if (!opened) {
        try {
          const [, ai] = await sendChat(nbId, content, sid, attachments);
          safe(handlers.onMeta, {
            type: "meta",
            user_message: null,
            session_id: sid,
            streaming: false,
            demo: !!ai?.meta?.demo,
          });
          safe(handlers.onToken, ai?.content || "");
          safe(handlers.onCitations, ai?.citations || []);
          safe(handlers.onDone, ai);
          return;
        } catch (e2) {
          safe(handlers.onError, e2);
          return;
        }
      }
      safe(handlers.onError, err);
    }
  })();

  return ctrl;
}
export const clearChat = (nbId, sid) =>
  client
    .delete(`/notebooks/${nbId}/chat`, { params: sid ? { session_id: sid } : {} })
    .then((r) => r.data);

// Notes
export const listNotes = (nbId) =>
  client.get(`/notebooks/${nbId}/notes`).then((r) => r.data);
export const createNote = (nbId, payload) =>
  client.post(`/notebooks/${nbId}/notes`, payload).then((r) => r.data);
export const deleteNote = (nbId, noteId) =>
  client.delete(`/notebooks/${nbId}/notes/${noteId}`).then((r) => r.data);

// Studio
export const listStudio = (nbId) =>
  client.get(`/notebooks/${nbId}/studio`).then((r) => r.data);
export const generateStudio = (nbId, type) =>
  client.post(`/notebooks/${nbId}/studio/${type}`).then((r) => r.data);
export const deleteStudio = (nbId, artifactId) =>
  client.delete(`/notebooks/${nbId}/studio/${artifactId}`).then((r) => r.data);

// Settings
export const getSettings = () => client.get("/settings").then((r) => r.data);
export const updateSettings = (payload) =>
  client.put("/settings", payload).then((r) => r.data);
export const listProviders = () =>
  client.get("/settings/providers").then((r) => r.data);
export const testConnection = (payload) =>
  client.post("/settings/test", payload).then((r) => r.data);

// Analytics
export const getAnalytics = () =>
  client.get("/analytics/overview").then((r) => r.data);

export default client;
