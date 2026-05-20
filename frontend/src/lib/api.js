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
export const updateSourceSelection = (nbId, sourceId, selected) =>
  client
    .patch(`/notebooks/${nbId}/sources/${sourceId}`, { selected })
    .then((r) => r.data);
export const deleteSource = (nbId, sourceId) =>
  client.delete(`/notebooks/${nbId}/sources/${sourceId}`).then((r) => r.data);

// Chat
export const listChat = (nbId) =>
  client.get(`/notebooks/${nbId}/chat`).then((r) => r.data);
export const sendChat = (nbId, content) =>
  client.post(`/notebooks/${nbId}/chat`, { content }).then((r) => r.data);
export const clearChat = (nbId) =>
  client.delete(`/notebooks/${nbId}/chat`).then((r) => r.data);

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
  client
    .delete(`/notebooks/${nbId}/studio/${artifactId}`)
    .then((r) => r.data);

export default client;
