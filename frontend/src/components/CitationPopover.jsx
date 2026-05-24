import { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { FileText, Link2, FileSearch } from "lucide-react";

/**
 * CitationPopover
 *
 * Wraps a citation chip and shows a hover/click preview with:
 *   - source name
 *   - source type icon
 *   - snippet
 *   - URL (if the source is a web page)
 *
 * `citation` shape:
 *   { source_id, source_name, snippet, source_type?, source_url?, page? }
 *
 * Designed to drop into any existing chip-style element. The trigger is the
 * children prop (a chip), so the visual identity stays consistent.
 */
export default function CitationPopover({ citation, index, children }) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef(null);
  const hideTimer = useRef(null);

  useEffect(() => {
    const onDocClick = (e) => {
      if (!wrapRef.current?.contains(e.target)) setOpen(false);
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  if (!citation) return children;

  const showSoon = () => {
    if (hideTimer.current) clearTimeout(hideTimer.current);
    setOpen(true);
  };
  const hideSoon = () => {
    hideTimer.current = setTimeout(() => setOpen(false), 120);
  };

  const Icon =
    citation.source_url || citation.source_type === "url" ? Link2 :
    citation.source_type === "pdf" ? FileText :
    FileSearch;

  return (
    <span
      ref={wrapRef}
      className="relative inline-block"
      onMouseEnter={showSoon}
      onMouseLeave={hideSoon}
    >
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        data-testid={`citation-trigger-${citation.source_id || index || ""}`}
        className="inline align-baseline cursor-pointer focus:outline-none"
      >
        {children}
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 6, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 6, scale: 0.97 }}
            transition={{ duration: 0.14 }}
            data-testid={`citation-popover-${citation.source_id || index || ""}`}
            className="absolute z-50 left-0 mt-2 w-80 max-w-[min(80vw,22rem)] sf-glass rounded-xl border border-white/10 p-3 shadow-xl text-left"
            onMouseEnter={showSoon}
            onMouseLeave={hideSoon}
          >
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-md bg-[#B4FF00]/10 border border-[#B4FF00]/25 flex items-center justify-center shrink-0">
                <Icon className="w-3.5 h-3.5 sf-accent-text" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-[11px] uppercase tracking-wider text-zinc-500 leading-none">
                  Source {index ?? ""}
                </p>
                <p
                  className="text-sm font-semibold truncate text-white"
                  title={citation.source_name}
                >
                  {citation.source_name || "Untitled source"}
                </p>
              </div>
            </div>

            {citation.snippet && (
              <p className="text-[12px] text-zinc-300 leading-relaxed mt-2 line-clamp-6">
                “{citation.snippet}”
              </p>
            )}

            <div className="flex items-center gap-2 mt-2 text-[10px] text-zinc-500">
              {citation.source_type && (
                <span className="px-1.5 py-0.5 rounded bg-white/5 border border-white/10 uppercase tracking-wider">
                  {citation.source_type}
                </span>
              )}
              {citation.page != null && (
                <span className="px-1.5 py-0.5 rounded bg-white/5 border border-white/10">
                  p.{citation.page}
                </span>
              )}
              {citation.source_url && (
                <a
                  href={citation.source_url}
                  target="_blank"
                  rel="noreferrer"
                  className="ml-auto sf-accent-text truncate max-w-[60%] hover:underline"
                  title={citation.source_url}
                >
                  {citation.source_url.replace(/^https?:\/\//, "")}
                </a>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </span>
  );
}
