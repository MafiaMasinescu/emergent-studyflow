import { motion, AnimatePresence } from "framer-motion";
import { X, StickyNote, Plus, Trash2, Pin } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { createNote, deleteNote } from "@/lib/api";
import { toast } from "sonner";

export default function NotesOverlay({
  notebookId,
  open,
  onClose,
  notes,
  setNotes,
}) {
  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");

  const save = async () => {
    if (!title.trim() && !body.trim()) {
      toast.error("Add a title or body");
      return;
    }
    try {
      const n = await createNote(notebookId, {
        title: title.trim() || "Untitled note",
        content: body,
      });
      setNotes((prev) => [n, ...prev]);
      setTitle("");
      setBody("");
      setAdding(false);
      toast.success("Note saved");
    } catch {
      toast.error("Could not save");
    }
  };

  const remove = async (id) => {
    setNotes((prev) => prev.filter((n) => n.id !== id));
    await deleteNote(notebookId, id).catch(() => {});
  };

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="absolute inset-0 bg-black/40 backdrop-blur-sm z-40"
            onClick={onClose}
          />
          <motion.aside
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ type: "spring", damping: 26, stiffness: 220 }}
            className="absolute top-0 right-0 bottom-0 w-full sm:w-[420px] sf-bg-soft border-l border-white/10 z-50 flex flex-col"
            data-testid="notes-overlay"
          >
            <header className="px-5 py-4 border-b border-white/5 flex items-center justify-between">
              <div>
                <h2 className="text-base font-semibold tracking-tight flex items-center gap-2">
                  <StickyNote className="w-4 h-4 sf-accent-text" />
                  Notes
                </h2>
                <p className="text-[11px] text-zinc-500 mt-0.5">
                  {notes.length} saved
                </p>
              </div>
              <button
                onClick={onClose}
                data-testid="close-notes"
                className="w-8 h-8 rounded-md text-zinc-400 hover:text-white hover:bg-white/5 flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </header>

            <div className="px-5 py-3 border-b border-white/5">
              {adding ? (
                <div className="space-y-2">
                  <Input
                    data-testid="note-title-input"
                    placeholder="Note title"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    className="bg-white/5 border-white/10 text-white"
                  />
                  <Textarea
                    data-testid="note-body-input"
                    placeholder="Write something…"
                    rows={4}
                    value={body}
                    onChange={(e) => setBody(e.target.value)}
                    className="bg-white/5 border-white/10 text-white resize-none"
                  />
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      data-testid="save-note-btn"
                      onClick={save}
                      className="sf-btn-accent"
                    >
                      Save note
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => setAdding(false)}
                      className="text-zinc-400 hover:text-white"
                    >
                      Cancel
                    </Button>
                  </div>
                </div>
              ) : (
                <Button
                  data-testid="add-note-btn"
                  onClick={() => setAdding(true)}
                  className="w-full sf-btn-accent justify-center"
                >
                  <Plus className="w-4 h-4" />
                  New note
                </Button>
              )}
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
              {notes.length === 0 && !adding && (
                <div className="text-center py-12 text-zinc-500">
                  <StickyNote className="w-7 h-7 mx-auto mb-2 opacity-50" />
                  <p className="text-sm">No notes yet</p>
                  <p className="text-xs mt-1">
                    Save AI responses or write your own.
                  </p>
                </div>
              )}
              {notes.map((n) => (
                <motion.article
                  key={n.id}
                  layout
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  data-testid={`note-${n.id}`}
                  className="sf-card p-3.5 group"
                >
                  <div className="flex items-start justify-between gap-2">
                    <h4 className="text-sm font-semibold leading-tight">
                      {n.title}
                    </h4>
                    <button
                      onClick={() => remove(n.id)}
                      data-testid={`delete-note-${n.id}`}
                      className="text-zinc-500 hover:text-red-400 opacity-0 group-hover:opacity-100 transition shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <p className="text-xs text-zinc-400 mt-1.5 leading-relaxed whitespace-pre-wrap line-clamp-6">
                    {n.content}
                  </p>
                  <p className="text-[10px] text-zinc-600 mt-2">
                    {new Date(n.created_at).toLocaleString()}
                  </p>
                </motion.article>
              ))}
            </div>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}
