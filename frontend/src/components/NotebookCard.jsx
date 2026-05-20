import { motion } from "framer-motion";
import { FileText, MoreHorizontal, Trash2 } from "lucide-react";
import { useNavigate } from "react-router-dom";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

const formatDate = (iso) => {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  } catch {
    return iso.slice(0, 10);
  }
};

export default function NotebookCard({ notebook, onDelete }) {
  const navigate = useNavigate();
  return (
    <motion.div
      data-testid={`notebook-card-${notebook.id}`}
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      whileHover={{ y: -3 }}
      transition={{ duration: 0.25, ease: "easeOut" }}
      onClick={() => navigate(`/notebook/${notebook.id}`)}
      className="sf-card sf-glow-hover p-5 cursor-pointer relative group min-h-[200px] flex flex-col"
    >
      <div className="flex items-start justify-between">
        <div
          className="w-12 h-12 rounded-xl flex items-center justify-center text-2xl"
          style={{
            background: `${notebook.color || "#B4FF00"}1A`,
            border: `1px solid ${notebook.color || "#B4FF00"}33`,
          }}
        >
          {notebook.emoji || "📓"}
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              onClick={(e) => e.stopPropagation()}
              className="opacity-0 group-hover:opacity-100 w-8 h-8 rounded-md flex items-center justify-center text-zinc-400 hover:text-white hover:bg-white/5 transition"
            >
              <MoreHorizontal className="w-4 h-4" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="sf-glass">
            <DropdownMenuItem
              onClick={(e) => {
                e.stopPropagation();
                onDelete?.(notebook);
              }}
              className="text-red-400 focus:text-red-300"
            >
              <Trash2 className="w-4 h-4 mr-2" />
              Delete notebook
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <h3 className="mt-5 text-lg font-semibold tracking-tight leading-snug line-clamp-2">
        {notebook.title}
      </h3>

      {notebook.description && (
        <p className="mt-2 text-sm text-zinc-400 line-clamp-2">
          {notebook.description}
        </p>
      )}

      <div className="mt-auto pt-5 flex items-center justify-between text-xs text-zinc-500">
        <span className="inline-flex items-center gap-1.5">
          <FileText className="w-3.5 h-3.5" />
          {notebook.sources_count || 0} source
          {(notebook.sources_count || 0) === 1 ? "" : "s"}
        </span>
        <span>{formatDate(notebook.updated_at)}</span>
      </div>
    </motion.div>
  );
}
