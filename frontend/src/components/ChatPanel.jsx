import { useEffect, useMemo, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Send,
  Sparkles,
  Trash2,
  StickyNote,
  Bot,
  User as UserIcon,
  ImagePlus,
  X as XIcon,
  AlertTriangle,
} from "lucide-react";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import {
  listChat,
  sendChat,
  streamChat,
  clearChat,
  createNote,
  getSettings,
  getModelCapabilities,
} from "@/lib/api";
import CitationPopover from "@/components/CitationPopover";
import { toast } from "sonner";

const SUGGESTED = [
  "Summarize the key ideas across all sources",
  "Generate a study guide with action items",
  "Create 5 flashcards on the most important concepts",
  "What are the open questions worth exploring?",
];

function TypingDots() {
  return (
    <div className="flex items-center gap-1.5 py-1">
      {[0, 1, 2].map((i) => (
        <span
          key={i}
          className="w-1.5 h-1.5 rounded-full bg-[#B4FF00] sf-typing-dot"
          style={{ animationDelay: `${i * 0.18}s` }}
        />
      ))}
    </div>
  );
}

function renderWithCitations(text, citations, enrich) {
  // Highlight [n] markers; render each marker via CitationPopover
  const parts = [];
  const re = /\[(\d+)\]/g;
  let last = 0;
  let m;
  let key = 0;
  while ((m = re.exec(text)) !== null) {
    if (m.index > last) {
      parts.push(<span key={key++}>{text.slice(last, m.index)}</span>);
    }
    const idxNum = parseInt(m[1], 10);
    const idx = idxNum - 1;
    const c = citations?.[idx];
    const ec = enrich ? enrich(c) : c;
    parts.push(
      <CitationPopover key={key++} citation={ec} index={idxNum}>
        <span
          data-testid={`inline-citation-${m[1]}`}
          className="sf-chip mx-0.5 align-baseline"
        >
          [{m[1]}] {c?.source_name || ""}
        </span>
      </CitationPopover>
    );
    last = m.index + m[0].length;
  }
  if (last < text.length) {
    parts.push(<span key={key++}>{text.slice(last)}</span>);
  }
  return parts;
}

export default function ChatPanel({
  notebookId,
  notebook,
  sources,
  sessionId,
  onSessionUpdated,
  onNoteCreated,
}) {
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [attachments, setAttachments] = useState([]); // {mime_type,data_url,file_name}
  const [caps, setCaps] = useState({ images: false, streaming: false });
  const [providerLabel, setProviderLabel] = useState("mock");
  const [streamingEnabled, setStreamingEnabled] = useState(true);
  const scrollerRef = useRef(null);
  const fileRef = useRef(null);
  const streamCtrlRef = useRef(null);

  // Map source_id → { type, url } for richer citation popovers
  const sourceMeta = useMemo(() => {
    const map = {};
    for (const s of sources || []) {
      map[s.id] = { source_type: s.type, source_url: s.url || null };
    }
    return map;
  }, [sources]);

  const enrichCitation = (c) =>
    c ? { ...c, ...(sourceMeta[c.source_id] || {}) } : c;

  useEffect(() => {
    if (!sessionId) return;
    listChat(notebookId, sessionId).then(setMessages).catch(() => {});
  }, [notebookId, sessionId]);

  useEffect(() => {
    // Load provider + model capabilities so the UI can gate image uploads
    getSettings()
      .then((s) => {
        setProviderLabel(s.provider || "mock");
        setStreamingEnabled(s.streaming ?? true);
        const model = s.model || (s.provider === "mock" ? "mock" : "");
        return getModelCapabilities(model || "mock");
      })
      .then((c) => setCaps(c.capabilities || { images: false }))
      .catch(() => setCaps({ images: false }));
  }, [sessionId]);

  useEffect(() => {
    const el = scrollerRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages, sending]);

  const onImagePick = async (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = "";
    if (!files.length) return;
    if (!caps.images) {
      toast.error("Selected model has no vision", {
        description:
          "Switch to a vision-capable model in Settings (e.g. gpt-4o-mini, gemini-2.5-flash, claude-sonnet-4-5).",
      });
      return;
    }
    const ok = ["image/png", "image/jpeg", "image/jpg", "image/webp"];
    for (const f of files) {
      if (!ok.includes(f.type)) {
        toast.error(`Unsupported file: ${f.name}`);
        continue;
      }
      if (f.size > 4 * 1024 * 1024) {
        toast.error(`Too large (max 4MB): ${f.name}`);
        continue;
      }
      const dataUrl = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = reject;
        reader.readAsDataURL(f);
      });
      setAttachments((a) => [
        ...a,
        { type: "image", mime_type: f.type, data_url: dataUrl, file_name: f.name },
      ]);
    }
  };

  const removeAttachment = (i) =>
    setAttachments((a) => a.filter((_, idx) => idx !== i));

  const send = async (text) => {
    const value = (text ?? input).trim();
    if (!value || sending) return;
    if (attachments.length && !caps.images) {
      toast.error(
        "The selected model does not support image input. Please choose a vision-capable model."
      );
      return;
    }
    setInput("");
    const sentAttachments = attachments;
    setAttachments([]);
    setSending(true);
    const tempUserId = `tmp-u-${Date.now()}`;
    const tempAiId = `tmp-a-${Date.now()}`;
    const tempUser = {
      id: tempUserId,
      role: "user",
      content: value,
      citations: [],
      attachments: sentAttachments,
      created_at: new Date().toISOString(),
    };

    // Choose streaming when (a) feature flag on, (b) provider is mock OR
    // capabilities.streaming === true. Mock always supports our fake stream.
    const useStream =
      streamingEnabled &&
      (providerLabel === "mock" || caps.streaming);

    if (useStream) {
      // Optimistic user bubble + a streaming assistant placeholder
      const placeholder = {
        id: tempAiId,
        role: "assistant",
        content: "",
        citations: [],
        meta: { streaming: true },
        created_at: new Date().toISOString(),
      };
      setMessages((m) => [...m, tempUser, placeholder]);

      let acc = "";
      const ctrl = streamChat(notebookId, value, sessionId, sentAttachments, {
        onMeta: () => {},
        onToken: (t) => {
          acc += t;
          setMessages((m) =>
            m.map((x) => (x.id === tempAiId ? { ...x, content: acc } : x))
          );
        },
        onCitations: (cs) => {
          setMessages((m) =>
            m.map((x) => (x.id === tempAiId ? { ...x, citations: cs || [] } : x))
          );
        },
        onDone: (finalMsg) => {
          setMessages((m) =>
            m
              .map((x) =>
                x.id === tempUserId
                  ? { ...tempUser, id: `${finalMsg.id}-u` }
                  : x.id === tempAiId
                  ? finalMsg
                  : x
              )
          );
          setSending(false);
          streamCtrlRef.current = null;
          onSessionUpdated?.();
        },
        onError: (err) => {
          toast.error("Streaming failed; please retry.");
          // Strip the placeholder + temp user so the user can retry cleanly
          setMessages((m) => m.filter((x) => x.id !== tempUserId && x.id !== tempAiId));
          setSending(false);
          streamCtrlRef.current = null;
          // restore the input so they can retry
          setInput(value);
        },
      });
      streamCtrlRef.current = ctrl;
      return;
    }

    // Non-streaming fallback
    setMessages((m) => [...m, tempUser]);
    try {
      const [, ai] = await sendChat(notebookId, value, sessionId, sentAttachments);
      setMessages((m) =>
        m.filter((x) => x.id !== tempUser.id).concat([
          { ...tempUser, id: `${ai.id}-u` },
          ai,
        ])
      );
      onSessionUpdated?.();
    } catch (e) {
      toast.error("Failed to send message");
      setMessages((m) => m.filter((x) => x.id !== tempUser.id));
    } finally {
      setSending(false);
    }
  };

  const onKey = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      send();
    }
  };

  const clear = async () => {
    setMessages([]);
    await clearChat(notebookId, sessionId).catch(() => {});
    onSessionUpdated?.();
  };

  const saveAsNote = async (msg) => {
    try {
      const note = await createNote(notebookId, {
        title: msg.content.slice(0, 60),
        content: msg.content,
      });
      onNoteCreated?.(note);
      toast.success("Saved as note");
    } catch {
      toast.error("Could not save note");
    }
  };

  const selectedCount = sources.filter((s) => s.selected).length;

  return (
    <section
      data-testid="chat-panel"
      className="flex-1 min-w-0 flex flex-col sf-bg relative"
    >
      <header className="sf-glass border-b border-white/5 px-6 py-3.5 flex items-center justify-between z-10">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-[11px] text-zinc-500 uppercase tracking-wider">
            <span className="inline-flex w-1.5 h-1.5 rounded-full bg-[#B4FF00] sf-pulse" />
            Live chat
          </div>
          <h1 className="text-lg font-semibold tracking-tight truncate flex items-center gap-2">
            <span>{notebook?.emoji}</span>
            <span className="truncate">{notebook?.title}</span>
          </h1>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs text-zinc-400">
            {selectedCount}/{sources.length} sources
          </span>
          {messages.length > 0 && (
            <Button
              variant="ghost"
              size="sm"
              data-testid="clear-chat"
              onClick={clear}
              className="text-zinc-400 hover:text-red-400 hover:bg-red-500/10"
            >
              <Trash2 className="w-3.5 h-3.5 mr-1" /> Clear
            </Button>
          )}
        </div>
      </header>

      <div
        ref={scrollerRef}
        className="flex-1 overflow-y-auto px-6 py-6"
        data-testid="chat-messages"
      >
        {messages.length === 0 && (
          <div className="max-w-2xl mx-auto py-8">
            <div className="w-14 h-14 rounded-2xl sf-card flex items-center justify-center mx-auto mb-5">
              <Sparkles className="w-6 h-6 sf-accent-text" />
            </div>
            <h2 className="text-2xl font-bold tracking-tight text-center">
              Chat with your sources
            </h2>
            <p className="text-sm text-zinc-400 text-center mt-2 max-w-md mx-auto">
              Ask anything — answers are grounded in the {sources.length} source
              {sources.length === 1 ? "" : "s"} you've added.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 mt-8">
              {SUGGESTED.map((p, i) => (
                <motion.button
                  key={p}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: i * 0.06 }}
                  data-testid={`suggested-prompt-${i}`}
                  onClick={() => send(p)}
                  className="text-left text-sm p-4 sf-card sf-glow-hover group"
                >
                  <span className="block text-zinc-300 group-hover:text-white transition">
                    {p}
                  </span>
                  <span className="block text-[11px] text-zinc-500 mt-2">
                    Tap to send
                  </span>
                </motion.button>
              ))}
            </div>
          </div>
        )}

        <div className="max-w-3xl mx-auto space-y-5">
          <AnimatePresence initial={false}>
            {messages.map((m) => (
              <motion.div
                key={m.id}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.22 }}
                data-testid={`chat-msg-${m.role}`}
                className={`flex gap-3 ${
                  m.role === "user" ? "justify-end" : "justify-start"
                }`}
              >
                {m.role === "assistant" && (
                  <div className="w-8 h-8 shrink-0 rounded-lg sf-card flex items-center justify-center">
                    <Bot className="w-4 h-4 sf-accent-text" />
                  </div>
                )}
                <div
                  className={`max-w-[78%] rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                    m.role === "user"
                      ? "bg-[#B4FF00] text-black font-medium"
                      : "sf-card group/msg relative"
                  }`}
                >
                  {m.role === "user" && m.attachments?.length > 0 && (
                    <div
                      className="flex flex-wrap gap-1.5 mb-2"
                      data-testid="msg-attachments"
                    >
                      {m.attachments.map((a, i) => (
                        <img
                          key={i}
                          src={a.data_url}
                          alt={a.file_name || `attachment-${i}`}
                          className="w-20 h-20 rounded-md object-cover border border-black/20"
                        />
                      ))}
                    </div>
                  )}
                  {m.role === "assistant"
                    ? renderWithCitations(m.content, m.citations, enrichCitation)
                    : m.content}
                  {m.role === "assistant" && m.meta?.streaming && !m.content && (
                    <span
                      data-testid="msg-streaming-indicator"
                      className="inline-block w-1.5 h-3 bg-[#B4FF00] align-middle ml-1 animate-pulse rounded-sm"
                    />
                  )}
                  {m.role === "assistant" && m.meta?.demo && (
                    <span
                      data-testid="msg-demo-badge"
                      className="ml-2 px-1.5 py-0.5 text-[9px] uppercase tracking-wider font-semibold rounded bg-amber-500/15 border border-amber-400/30 text-amber-300 align-middle"
                      title="No real LLM key configured — this is mock content. Open Settings to wire a provider."
                    >
                      Demo
                    </span>
                  )}
                  {m.role === "assistant" && m.citations?.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 mt-3 pt-3 border-t border-white/5">
                      {m.citations.map((c, idx) => (
                        <CitationPopover
                          key={idx}
                          citation={enrichCitation(c)}
                          index={idx + 1}
                        >
                          <span className="sf-chip" data-testid={`citation-chip-${idx + 1}`}>
                            [{idx + 1}] {c.source_name}
                          </span>
                        </CitationPopover>
                      ))}
                    </div>
                  )}
                  {m.role === "assistant" && (
                    <button
                      onClick={() => saveAsNote(m)}
                      data-testid={`save-note-${m.id}`}
                      className="absolute -top-2 -right-2 opacity-0 group-hover/msg:opacity-100 transition w-7 h-7 rounded-lg sf-glass flex items-center justify-center text-zinc-300 hover:text-[#B4FF00]"
                      title="Save as note"
                    >
                      <StickyNote className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
                {m.role === "user" && (
                  <div className="w-8 h-8 shrink-0 rounded-lg bg-white/5 border border-white/10 flex items-center justify-center">
                    <UserIcon className="w-4 h-4 text-zinc-300" />
                  </div>
                )}
              </motion.div>
            ))}
          </AnimatePresence>

          {sending && (
            <div className="flex gap-3 justify-start">
              <div className="w-8 h-8 rounded-lg sf-card flex items-center justify-center">
                <Bot className="w-4 h-4 sf-accent-text" />
              </div>
              <div className="sf-card rounded-2xl px-4 py-3">
                <TypingDots />
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="px-6 pb-6 pt-2">
        <div className="max-w-3xl mx-auto">
          {/* Attachments preview */}
          {attachments.length > 0 && (
            <div
              className="flex flex-wrap gap-2 mb-2 sf-glass rounded-xl p-2"
              data-testid="chat-attachments"
            >
              {attachments.map((a, i) => (
                <div
                  key={i}
                  className="relative w-20 h-20 rounded-lg overflow-hidden border border-white/10 group"
                  data-testid={`attachment-${i}`}
                >
                  <img
                    src={a.data_url}
                    alt={a.file_name}
                    className="w-full h-full object-cover"
                  />
                  <button
                    onClick={() => removeAttachment(i)}
                    className="absolute top-1 right-1 w-5 h-5 rounded-full bg-black/70 backdrop-blur text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition"
                    data-testid={`remove-attachment-${i}`}
                  >
                    <XIcon className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
          )}

          {!caps.images && attachments.length === 0 && providerLabel !== "mock" && (
            <div className="text-[10px] text-amber-300/80 mb-1.5 flex items-center gap-1.5">
              <AlertTriangle className="w-3 h-3" />
              Current model is text-only · switch to a vision model to attach
              images.
            </div>
          )}

          <div className="sf-glass rounded-2xl p-2 flex items-end gap-2">
            <input
              ref={fileRef}
              type="file"
              hidden
              multiple
              accept="image/png,image/jpeg,image/webp"
              data-testid="image-input"
              onChange={onImagePick}
            />
            <button
              onClick={() => fileRef.current?.click()}
              disabled={!caps.images}
              data-testid="attach-image-btn"
              className={`w-10 h-10 shrink-0 rounded-xl flex items-center justify-center transition border ${
                caps.images
                  ? "bg-white/5 border-white/10 hover:bg-[#B4FF00]/10 hover:border-[#B4FF00]/30 text-zinc-300"
                  : "bg-white/[0.02] border-white/5 text-zinc-600 cursor-not-allowed"
              }`}
              title={
                caps.images
                  ? "Attach an image"
                  : "Selected model does not support image input"
              }
            >
              <ImagePlus className="w-4 h-4" />
            </button>
            <Textarea
              data-testid="chat-input"
              placeholder={
                selectedCount > 0
                  ? "Ask anything about your sources…"
                  : "Add a source to start chatting"
              }
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={onKey}
              rows={1}
              disabled={selectedCount === 0}
              className="resize-none bg-transparent border-0 focus-visible:ring-0 text-sm min-h-[44px] max-h-40 leading-relaxed placeholder:text-zinc-500 text-white"
            />
            <button
              data-testid="chat-send-btn"
              onClick={() => send()}
              disabled={!input.trim() || sending}
              className={`w-10 h-10 shrink-0 rounded-xl flex items-center justify-center transition ${
                input.trim() && !sending
                  ? "sf-accent-bg hover:shadow-[0_0_24px_rgba(180,255,0,0.5)]"
                  : "bg-white/5 text-zinc-500"
              }`}
            >
              <Send className="w-4 h-4" />
            </button>
          </div>
        </div>
        <p className="text-[10px] text-zinc-600 text-center mt-2">
          Configure your AI provider in Settings · falls back to a mock model if
          no key is set.
        </p>
      </div>
    </section>
  );
}
