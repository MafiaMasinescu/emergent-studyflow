import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import {
  Plus,
  Search,
  Sparkles,
  LayoutGrid,
  Rows3,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { listNotebooks, createNotebook, deleteNotebook } from "@/lib/api";
import { toast } from "sonner";
import { useNavigate } from "react-router-dom";
import NotebookCard from "@/components/NotebookCard";

const EMOJI_OPTIONS = [
  "📓",
  "🧠",
  "📚",
  "🧪",
  "📐",
  "🎯",
  "🪐",
  "🌱",
  "⚡",
  "🛰️",
  "🧬",
  "🎓",
];

const COLOR_OPTIONS = [
  "#B4FF00",
  "#7CF5FF",
  "#FF7AD9",
  "#FFB547",
  "#9F7AFF",
  "#5DFFB1",
];

export default function Dashboard() {
  const [notebooks, setNotebooks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [view, setView] = useState("grid");
  const [form, setForm] = useState({
    title: "",
    description: "",
    emoji: "📓",
    color: "#B4FF00",
  });
  const navigate = useNavigate();

  const refresh = () => {
    setLoading(true);
    listNotebooks()
      .then(setNotebooks)
      .catch(() => toast.error("Failed to load notebooks"))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    refresh();
  }, []);

  const submit = async () => {
    if (!form.title.trim()) {
      toast.error("Give your notebook a title");
      return;
    }
    try {
      const nb = await createNotebook(form);
      setOpen(false);
      setForm({
        title: "",
        description: "",
        emoji: "📓",
        color: "#B4FF00",
      });
      toast.success("Notebook created");
      navigate(`/notebook/${nb.id}`);
    } catch {
      toast.error("Could not create");
    }
  };

  const onDelete = async (nb) => {
    setNotebooks((p) => p.filter((x) => x.id !== nb.id));
    try {
      await deleteNotebook(nb.id);
      toast.success("Notebook deleted");
    } catch {
      toast.error("Delete failed");
      refresh();
    }
  };

  const filtered = notebooks.filter((n) =>
    n.title.toLowerCase().includes(query.toLowerCase())
  );

  return (
    <div className="h-full overflow-y-auto sf-ambient">
      <div className="absolute inset-0 sf-grid-overlay pointer-events-none" />
      <div className="relative max-w-7xl mx-auto px-8 py-12">
        {/* Hero */}
        <motion.section
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
          className="mb-12"
        >
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#B4FF00]/10 border border-[#B4FF00]/30 text-[#B4FF00] text-[11px] font-semibold tracking-wider uppercase">
            <Sparkles className="w-3 h-3" />
            StudyFlow AI · v1.0 preview
          </div>
          <h1
            className="mt-5 text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight leading-[0.95]"
            style={{ fontFamily: "Satoshi, sans-serif" }}
          >
            Your AI <span className="sf-accent-text">study workspace</span>.
            <br />
            <span className="text-zinc-400">Grounded in your sources.</span>
          </h1>
          <p className="mt-5 text-base text-zinc-400 max-w-2xl leading-relaxed">
            Create notebooks, drop in PDFs, articles, or notes, and let
            StudyFlow synthesize, quiz, and map your knowledge — every answer
            cited.
          </p>

          <div className="mt-7 flex flex-wrap items-center gap-3">
            <Button
              data-testid="create-notebook-btn"
              onClick={() => setOpen(true)}
              className="sf-btn-accent h-11 px-5 text-sm"
            >
              <Plus className="w-4 h-4" />
              New notebook
            </Button>
            <div className="relative flex-1 min-w-[240px] max-w-md">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" />
              <Input
                data-testid="dashboard-search"
                placeholder="Search notebooks…"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="pl-9 h-11 bg-white/[0.03] border-white/10 focus-visible:ring-[#B4FF00]/40 text-white"
              />
            </div>
            <div className="flex bg-white/[0.03] border border-white/10 rounded-lg p-1">
              <button
                onClick={() => setView("grid")}
                data-testid="view-grid"
                className={`w-9 h-9 rounded-md flex items-center justify-center transition ${
                  view === "grid"
                    ? "bg-[#B4FF00]/10 text-[#B4FF00]"
                    : "text-zinc-500 hover:text-white"
                }`}
              >
                <LayoutGrid className="w-4 h-4" />
              </button>
              <button
                onClick={() => setView("list")}
                data-testid="view-list"
                className={`w-9 h-9 rounded-md flex items-center justify-center transition ${
                  view === "list"
                    ? "bg-[#B4FF00]/10 text-[#B4FF00]"
                    : "text-zinc-500 hover:text-white"
                }`}
              >
                <Rows3 className="w-4 h-4" />
              </button>
            </div>
          </div>
        </motion.section>

        {/* Notebooks */}
        <section>
          <div className="flex items-baseline justify-between mb-5">
            <h2 className="text-lg font-semibold tracking-tight">
              Recent notebooks
            </h2>
            <span className="text-xs text-zinc-500">
              {filtered.length} of {notebooks.length}
            </span>
          </div>

          {loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {[...Array(6)].map((_, i) => (
                <div
                  key={i}
                  className="sf-card p-5 min-h-[200px] sf-shimmer opacity-50"
                />
              ))}
            </div>
          ) : filtered.length === 0 ? (
            <div className="sf-card p-12 text-center">
              <div className="w-14 h-14 rounded-2xl mx-auto bg-[#B4FF00]/10 border border-[#B4FF00]/30 flex items-center justify-center mb-4">
                <Sparkles className="w-6 h-6 sf-accent-text" />
              </div>
              <h3 className="text-lg font-semibold">No notebooks yet</h3>
              <p className="text-sm text-zinc-400 mt-1.5 max-w-md mx-auto">
                Start by creating your first notebook — it'll be your container
                for sources, chat, and AI-generated study artifacts.
              </p>
              <Button
                data-testid="create-notebook-empty"
                onClick={() => setOpen(true)}
                className="sf-btn-accent mt-6"
              >
                <Plus className="w-4 h-4" />
                Create your first notebook
              </Button>
            </div>
          ) : (
            <div
              className={
                view === "grid"
                  ? "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4"
                  : "space-y-2"
              }
            >
              {filtered.map((nb) =>
                view === "grid" ? (
                  <NotebookCard
                    key={nb.id}
                    notebook={nb}
                    onDelete={onDelete}
                  />
                ) : (
                  <button
                    key={nb.id}
                    data-testid={`notebook-list-${nb.id}`}
                    onClick={() => navigate(`/notebook/${nb.id}`)}
                    className="w-full flex items-center gap-4 sf-card px-5 py-4 sf-glow-hover text-left"
                  >
                    <div
                      className="w-10 h-10 rounded-lg flex items-center justify-center text-xl"
                      style={{
                        background: `${nb.color || "#B4FF00"}1A`,
                        border: `1px solid ${nb.color || "#B4FF00"}33`,
                      }}
                    >
                      {nb.emoji}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold truncate">
                        {nb.title}
                      </p>
                      <p className="text-xs text-zinc-500 truncate">
                        {nb.sources_count || 0} sources ·{" "}
                        {new Date(nb.updated_at).toLocaleDateString()}
                      </p>
                    </div>
                  </button>
                )
              )}
            </div>
          )}
        </section>
      </div>

      {/* Create dialog */}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          data-testid="create-notebook-dialog"
          className="sf-glass border-white/10 text-white max-w-lg"
        >
          <DialogHeader>
            <DialogTitle className="text-xl">New notebook</DialogTitle>
            <DialogDescription className="text-zinc-400">
              Group your sources by topic, course, or project.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 mt-2">
            <div>
              <label className="text-xs uppercase tracking-wider text-zinc-500">
                Title
              </label>
              <Input
                data-testid="new-notebook-title"
                placeholder="e.g. Neuroscience 201"
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                className="mt-1.5 bg-white/5 border-white/10 text-white focus-visible:ring-[#B4FF00]/50"
              />
            </div>
            <div>
              <label className="text-xs uppercase tracking-wider text-zinc-500">
                Description (optional)
              </label>
              <Textarea
                data-testid="new-notebook-description"
                placeholder="What's this notebook for?"
                rows={2}
                value={form.description}
                onChange={(e) =>
                  setForm({ ...form, description: e.target.value })
                }
                className="mt-1.5 bg-white/5 border-white/10 text-white resize-none focus-visible:ring-[#B4FF00]/50"
              />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="text-xs uppercase tracking-wider text-zinc-500">
                  Emoji
                </label>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {EMOJI_OPTIONS.map((e) => (
                    <button
                      key={e}
                      data-testid={`emoji-${e}`}
                      onClick={() => setForm({ ...form, emoji: e })}
                      className={`w-9 h-9 rounded-lg flex items-center justify-center text-base transition ${
                        form.emoji === e
                          ? "bg-[#B4FF00]/15 ring-1 ring-[#B4FF00]/50"
                          : "bg-white/5 hover:bg-white/10"
                      }`}
                    >
                      {e}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="text-xs uppercase tracking-wider text-zinc-500">
                  Accent
                </label>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {COLOR_OPTIONS.map((c) => (
                    <button
                      key={c}
                      data-testid={`color-${c}`}
                      onClick={() => setForm({ ...form, color: c })}
                      className={`w-9 h-9 rounded-lg transition ring-1 ${
                        form.color === c
                          ? "ring-white/80"
                          : "ring-white/10 hover:ring-white/30"
                      }`}
                      style={{
                        background: `${c}1A`,
                        border: `1px solid ${c}66`,
                      }}
                    >
                      <span
                        className="block w-3 h-3 rounded-full mx-auto"
                        style={{ background: c }}
                      />
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-2 mt-2">
            <Button
              variant="ghost"
              onClick={() => setOpen(false)}
              className="text-zinc-400 hover:text-white hover:bg-white/5"
            >
              Cancel
            </Button>
            <Button
              data-testid="confirm-create-notebook"
              onClick={submit}
              className="sf-btn-accent"
            >
              <Sparkles className="w-4 h-4" />
              Create notebook
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
