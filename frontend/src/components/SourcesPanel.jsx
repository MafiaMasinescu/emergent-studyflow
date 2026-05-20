import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  FileText,
  Globe,
  Youtube,
  Plus,
  Trash2,
  CheckSquare,
  Square,
  Search,
  Loader2,
  PanelLeftClose,
  PanelLeftOpen,
  ScrollText,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { updateSourceSelection, deleteSource } from "@/lib/api";
import { toast } from "sonner";
import AddSourceModal from "@/components/AddSourceModal";

const ICONS = {
  pdf: FileText,
  text: ScrollText,
  markdown: ScrollText,
  url: Globe,
  website: Globe,
  youtube: Youtube,
};

export default function SourcesPanel({
  notebookId,
  sources,
  setSources,
  collapsed,
  onToggle,
}) {
  const [query, setQuery] = useState("");
  const [addOpen, setAddOpen] = useState(false);

  const filtered = sources.filter((s) =>
    s.name.toLowerCase().includes(query.toLowerCase())
  );

  const allSelected = sources.length > 0 && sources.every((s) => s.selected);

  const toggle = async (src) => {
    const next = !src.selected;
    setSources((prev) =>
      prev.map((s) => (s.id === src.id ? { ...s, selected: next } : s))
    );
    try {
      await updateSourceSelection(notebookId, src.id, next);
    } catch {
      toast.error("Could not update selection");
    }
  };

  const toggleAll = async () => {
    const next = !allSelected;
    setSources((prev) => prev.map((s) => ({ ...s, selected: next })));
    await Promise.all(
      sources.map((s) => updateSourceSelection(notebookId, s.id, next))
    ).catch(() => {});
  };

  const remove = async (src) => {
    setSources((prev) => prev.filter((s) => s.id !== src.id));
    try {
      await deleteSource(notebookId, src.id);
      toast.success(`Removed ${src.name}`);
    } catch {
      toast.error("Failed to remove source");
    }
  };

  if (collapsed) {
    return (
      <div className="w-12 border-r border-white/5 sf-bg-soft flex flex-col items-center py-4">
        <button
          onClick={onToggle}
          data-testid="expand-sources"
          className="w-9 h-9 rounded-lg flex items-center justify-center text-zinc-400 hover:text-[#B4FF00] hover:bg-white/5"
          title="Expand sources"
        >
          <PanelLeftOpen className="w-4 h-4" />
        </button>
      </div>
    );
  }

  return (
    <aside
      data-testid="sources-panel"
      className="w-[300px] shrink-0 sf-bg-soft border-r border-white/5 flex flex-col"
    >
      <div className="px-4 py-3 flex items-center justify-between border-b border-white/5">
        <div>
          <h2 className="text-sm font-semibold tracking-tight">Sources</h2>
          <p className="text-[11px] text-zinc-500 mt-0.5">
            {sources.length} item{sources.length === 1 ? "" : "s"} •{" "}
            {sources.filter((s) => s.selected).length} selected
          </p>
        </div>
        <button
          onClick={onToggle}
          data-testid="collapse-sources"
          className="w-7 h-7 rounded-md text-zinc-400 hover:text-white hover:bg-white/5 flex items-center justify-center"
        >
          <PanelLeftClose className="w-4 h-4" />
        </button>
      </div>

      <div className="px-3 pt-3 pb-2 space-y-2">
        <Button
          data-testid="add-source-btn"
          onClick={() => setAddOpen(true)}
          className="w-full sf-btn-accent justify-center"
        >
          <Plus className="w-4 h-4" />
          Add source
        </Button>

        <div className="relative">
          <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search sources"
            data-testid="sources-search"
            className="pl-9 h-9 bg-white/5 border-white/10 focus-visible:ring-[#B4FF00]/40 text-sm placeholder:text-zinc-500"
          />
        </div>

        {sources.length > 0 && (
          <button
            data-testid="select-all-sources"
            onClick={toggleAll}
            className="w-full flex items-center justify-between text-[11px] uppercase tracking-wider text-zinc-500 hover:text-white transition px-1 pt-1"
          >
            <span>Select all</span>
            {allSelected ? (
              <CheckSquare className="w-3.5 h-3.5 text-[#B4FF00]" />
            ) : (
              <Square className="w-3.5 h-3.5" />
            )}
          </button>
        )}
      </div>

      <div className="flex-1 overflow-y-auto px-2 pb-4 space-y-1">
        <AnimatePresence initial={false}>
          {filtered.map((s) => {
            const Icon = ICONS[s.type] || FileText;
            return (
              <motion.div
                key={s.id}
                layout
                initial={{ opacity: 0, x: -6 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -6 }}
                transition={{ duration: 0.18 }}
                data-testid={`source-row-${s.id}`}
                className={`group px-3 py-2.5 rounded-lg border transition cursor-pointer flex items-start gap-2.5 ${
                  s.selected
                    ? "bg-[#B4FF00]/[0.06] border-[#B4FF00]/30"
                    : "bg-white/[0.02] border-transparent hover:bg-white/5 hover:border-white/10"
                }`}
                onClick={() => toggle(s)}
              >
                <button
                  className="mt-0.5 shrink-0"
                  data-testid={`source-toggle-${s.id}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    toggle(s);
                  }}
                >
                  {s.selected ? (
                    <CheckSquare className="w-4 h-4 text-[#B4FF00]" />
                  ) : (
                    <Square className="w-4 h-4 text-zinc-500" />
                  )}
                </button>

                <Icon
                  className={`w-4 h-4 mt-0.5 shrink-0 ${
                    s.selected ? "text-[#B4FF00]" : "text-zinc-400"
                  }`}
                />

                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium truncate leading-tight">
                    {s.name}
                  </p>
                  <p className="text-[10px] text-zinc-500 mt-0.5 uppercase tracking-wider">
                    {s.type} · {s.size_kb} KB
                  </p>
                </div>

                <button
                  data-testid={`delete-source-${s.id}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    remove(s);
                  }}
                  className="opacity-0 group-hover:opacity-100 text-zinc-500 hover:text-red-400 transition"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </motion.div>
            );
          })}
        </AnimatePresence>

        {sources.length === 0 && (
          <div className="text-center py-12 px-4">
            <div className="w-12 h-12 rounded-2xl mx-auto sf-bg flex items-center justify-center border border-white/5">
              <FileText className="w-5 h-5 text-zinc-500" />
            </div>
            <p className="text-sm font-medium mt-3">No sources yet</p>
            <p className="text-xs text-zinc-500 mt-1 leading-relaxed">
              Upload a PDF, paste text, or add a link to start chatting with
              your materials.
            </p>
          </div>
        )}
      </div>

      <AddSourceModal
        notebookId={notebookId}
        open={addOpen}
        onOpenChange={setAddOpen}
        onAdded={(s) => setSources((prev) => [s, ...prev])}
      />
    </aside>
  );
}
