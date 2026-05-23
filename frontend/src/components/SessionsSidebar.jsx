import { motion, AnimatePresence } from "framer-motion";
import { Plus, MessageSquare, Trash2, Pencil, Check, X } from "lucide-react";
import { useState } from "react";
import { createSession, deleteSession, renameSession } from "@/lib/api";
import { toast } from "sonner";

export default function SessionsSidebar({
  notebookId,
  sessions,
  setSessions,
  activeId,
  onSelect,
}) {
  const [editing, setEditing] = useState(null);
  const [draftTitle, setDraftTitle] = useState("");
  const [busy, setBusy] = useState(false);

  const add = async () => {
    setBusy(true);
    try {
      const s = await createSession(notebookId, "New chat");
      setSessions((prev) => [...prev, s]);
      onSelect(s.id);
    } catch {
      toast.error("Could not create session");
    } finally {
      setBusy(false);
    }
  };

  const remove = async (id, e) => {
    e?.stopPropagation();
    if (sessions.length <= 1) {
      toast.error("Keep at least one session");
      return;
    }
    setSessions((prev) => prev.filter((s) => s.id !== id));
    if (id === activeId) {
      const remaining = sessions.filter((s) => s.id !== id);
      if (remaining[0]) onSelect(remaining[0].id);
    }
    try {
      await deleteSession(notebookId, id);
    } catch {
      toast.error("Failed to delete session");
    }
  };

  const startRename = (s, e) => {
    e.stopPropagation();
    setEditing(s.id);
    setDraftTitle(s.title);
  };

  const saveRename = async (id, e) => {
    e?.stopPropagation();
    const title = draftTitle.trim() || "Untitled";
    setSessions((prev) =>
      prev.map((s) => (s.id === id ? { ...s, title } : s))
    );
    setEditing(null);
    try {
      await renameSession(notebookId, id, title);
    } catch {
      toast.error("Rename failed");
    }
  };

  return (
    <div
      className="w-[200px] shrink-0 border-r border-white/5 sf-bg-soft flex flex-col"
      data-testid="sessions-sidebar"
    >
      <div className="px-3 py-3 border-b border-white/5 flex items-center justify-between">
        <span className="text-[11px] uppercase tracking-wider text-zinc-500 font-medium">
          Sessions
        </span>
        <button
          onClick={add}
          disabled={busy}
          data-testid="new-session-btn"
          className="w-7 h-7 rounded-md text-zinc-400 hover:text-[#B4FF00] hover:bg-white/5 flex items-center justify-center transition"
          title="New session"
        >
          <Plus className="w-3.5 h-3.5" />
        </button>
      </div>
      <div className="flex-1 overflow-y-auto p-2 space-y-1">
        <AnimatePresence initial={false}>
          {sessions.map((s) => {
            const active = s.id === activeId;
            const isEditing = editing === s.id;
            return (
              <motion.div
                key={s.id}
                layout
                initial={{ opacity: 0, x: -4 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -4 }}
                onClick={() => !isEditing && onSelect(s.id)}
                data-testid={`session-row-${s.id}`}
                className={`group rounded-lg px-2.5 py-2 cursor-pointer transition border ${
                  active
                    ? "bg-[#B4FF00]/10 border-[#B4FF00]/30"
                    : "border-transparent hover:bg-white/5"
                }`}
              >
                <div className="flex items-start gap-2">
                  <MessageSquare
                    className={`w-3.5 h-3.5 mt-0.5 shrink-0 ${
                      active ? "text-[#B4FF00]" : "text-zinc-500"
                    }`}
                  />
                  <div className="flex-1 min-w-0">
                    {isEditing ? (
                      <input
                        autoFocus
                        value={draftTitle}
                        onChange={(e) => setDraftTitle(e.target.value)}
                        onClick={(e) => e.stopPropagation()}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") saveRename(s.id, e);
                          if (e.key === "Escape") setEditing(null);
                        }}
                        className="w-full bg-white/5 text-xs text-white rounded px-1.5 py-0.5 border border-[#B4FF00]/30 focus:outline-none"
                      />
                    ) : (
                      <p className="text-xs font-medium truncate leading-tight">
                        {s.title || "Untitled"}
                      </p>
                    )}
                    <p className="text-[10px] text-zinc-500 mt-0.5">
                      {s.message_count} msg
                    </p>
                  </div>
                  {!isEditing && (
                    <div className="flex items-center opacity-0 group-hover:opacity-100 transition gap-0.5">
                      <button
                        onClick={(e) => startRename(s, e)}
                        className="w-5 h-5 rounded text-zinc-500 hover:text-white hover:bg-white/5 flex items-center justify-center"
                        data-testid={`rename-session-${s.id}`}
                      >
                        <Pencil className="w-3 h-3" />
                      </button>
                      <button
                        onClick={(e) => remove(s.id, e)}
                        className="w-5 h-5 rounded text-zinc-500 hover:text-red-400 hover:bg-white/5 flex items-center justify-center"
                        data-testid={`delete-session-${s.id}`}
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  )}
                  {isEditing && (
                    <div className="flex items-center gap-0.5">
                      <button
                        onClick={(e) => saveRename(s.id, e)}
                        className="w-5 h-5 rounded text-[#B4FF00] hover:bg-white/5 flex items-center justify-center"
                      >
                        <Check className="w-3 h-3" />
                      </button>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setEditing(null);
                        }}
                        className="w-5 h-5 rounded text-zinc-400 hover:bg-white/5 flex items-center justify-center"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  )}
                </div>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
    </div>
  );
}
