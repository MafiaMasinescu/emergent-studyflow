import { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Send,
  Sparkles,
  Trash2,
  StickyNote,
  Bot,
  User as UserIcon,
} from "lucide-react";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { listChat, sendChat, clearChat, createNote } from "@/lib/api";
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

function renderWithCitations(text, citations) {
  // Highlight [n] markers; keep simple inline rendering
  const parts = [];
  const re = /\[(\d+)\]/g;
  let last = 0;
  let m;
  let key = 0;
  while ((m = re.exec(text)) !== null) {
    if (m.index > last) {
      parts.push(<span key={key++}>{text.slice(last, m.index)}</span>);
    }
    const idx = parseInt(m[1], 10) - 1;
    const c = citations?.[idx];
    parts.push(
      <span
        key={key++}
        data-testid={`inline-citation-${m[1]}`}
        className="sf-chip mx-0.5 align-baseline"
        title={c?.snippet || `Source ${m[1]}`}
      >
        [{m[1]}] {c?.source_name || ""}
      </span>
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
  const scrollerRef = useRef(null);

  useEffect(() => {
    if (!sessionId) return;
    listChat(notebookId, sessionId).then(setMessages).catch(() => {});
  }, [notebookId, sessionId]);

  useEffect(() => {
    const el = scrollerRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages, sending]);

  const send = async (text) => {
    const value = (text ?? input).trim();
    if (!value || sending) return;
    setInput("");
    setSending(true);
    const tempUser = {
      id: `tmp-${Date.now()}`,
      role: "user",
      content: value,
      citations: [],
      created_at: new Date().toISOString(),
    };
    setMessages((m) => [...m, tempUser]);
    try {
      const [, ai] = await sendChat(notebookId, value, sessionId);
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
                  {m.role === "assistant"
                    ? renderWithCitations(m.content, m.citations)
                    : m.content}
                  {m.role === "assistant" && m.citations?.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 mt-3 pt-3 border-t border-white/5">
                      {m.citations.map((c, idx) => (
                        <span
                          key={idx}
                          className="sf-chip"
                          title={c.snippet}
                        >
                          [{idx + 1}] {c.source_name}
                        </span>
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
        <div className="max-w-3xl mx-auto sf-glass rounded-2xl p-2 flex items-end gap-2">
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
        <p className="text-[10px] text-zinc-600 text-center mt-2">
          Configure your AI provider in Settings · falls back to a mock model if
          no key is set.
        </p>
      </div>
    </section>
  );
}
