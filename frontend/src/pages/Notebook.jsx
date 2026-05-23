import { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { ArrowLeft, Share2 } from "lucide-react";
import SourcesPanel from "@/components/SourcesPanel";
import ChatPanel from "@/components/ChatPanel";
import StudioPanel from "@/components/StudioPanel";
import NotesOverlay from "@/components/NotesOverlay";
import SessionsSidebar from "@/components/SessionsSidebar";
import {
  getNotebook,
  listSources,
  listNotes,
  listSessions,
} from "@/lib/api";
import { toast } from "sonner";

export default function NotebookPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [notebook, setNotebook] = useState(null);
  const [sources, setSources] = useState([]);
  const [notes, setNotes] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [activeSessionId, setActiveSessionId] = useState(null);
  const [collapsed, setCollapsed] = useState(false);
  const [notesOpen, setNotesOpen] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    Promise.all([
      getNotebook(id),
      listSources(id),
      listNotes(id),
      listSessions(id),
    ])
      .then(([nb, srcs, ns, ss]) => {
        setNotebook(nb);
        setSources(srcs);
        setNotes(ns);
        setSessions(ss);
        setActiveSessionId(ss[0]?.id || null);
      })
      .catch(() => {
        toast.error("Notebook not found");
        navigate("/");
      })
      .finally(() => setLoading(false));
  }, [id, navigate]);

  const refreshSessions = () => {
    listSessions(id).then(setSessions).catch(() => {});
  };

  if (loading || !notebook) {
    return (
      <div className="h-full w-full flex items-center justify-center">
        <div className="flex items-center gap-2 text-zinc-500">
          <span className="w-2 h-2 rounded-full bg-[#B4FF00] sf-typing-dot" />
          <span className="w-2 h-2 rounded-full bg-[#B4FF00] sf-typing-dot" style={{ animationDelay: "0.15s" }} />
          <span className="w-2 h-2 rounded-full bg-[#B4FF00] sf-typing-dot" style={{ animationDelay: "0.3s" }} />
          <span className="ml-2 text-sm">Loading notebook…</span>
        </div>
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col">
      <div className="sf-glass border-b border-white/5 px-4 py-2 flex items-center justify-between z-10">
        <button
          onClick={() => navigate("/")}
          data-testid="back-to-dashboard"
          className="inline-flex items-center gap-1.5 text-xs text-zinc-400 hover:text-white transition"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          All notebooks
        </button>
        <button className="inline-flex items-center gap-1.5 text-xs text-zinc-400 hover:text-[#B4FF00] transition">
          <Share2 className="w-3.5 h-3.5" /> Share
        </button>
      </div>

      <div className="flex-1 flex min-h-0 relative">
        <SourcesPanel
          notebookId={id}
          sources={sources}
          setSources={setSources}
          collapsed={collapsed}
          onToggle={() => setCollapsed((v) => !v)}
        />
        <SessionsSidebar
          notebookId={id}
          sessions={sessions}
          setSessions={setSessions}
          activeId={activeSessionId}
          onSelect={setActiveSessionId}
        />
        <ChatPanel
          notebookId={id}
          notebook={notebook}
          sources={sources}
          sessionId={activeSessionId}
          onSessionUpdated={refreshSessions}
          onNoteCreated={(n) => setNotes((prev) => [n, ...prev])}
        />
        <StudioPanel
          notebookId={id}
          notes={notes}
          setNotes={setNotes}
          onOpenNotes={() => setNotesOpen(true)}
        />
        <NotesOverlay
          notebookId={id}
          open={notesOpen}
          onClose={() => setNotesOpen(false)}
          notes={notes}
          setNotes={setNotes}
        />
      </div>
    </div>
  );
}
