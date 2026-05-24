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
