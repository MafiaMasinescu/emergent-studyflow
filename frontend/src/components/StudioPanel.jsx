import { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Headphones,
  Network,
  HelpCircle,
  FileText,
  ListChecks,
  Clock,
  ScrollText,
  Sparkles,
  X,
  Play,
  Pause,
  StickyNote,
  Download,
  Loader2,
} from "lucide-react";
import {
  listStudio,
  generateStudio,
  ttsSynthesize,
  ttsStatus,
  exportArtifactUrl,
  exportArtifactPdfUrl,
  API,
} from "@/lib/api";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

const BACKEND_BASE = (process.env.REACT_APP_BACKEND_URL || "").replace(/\/$/, "");

const STUDIO_CARDS = [
  {
    type: "audio_overview",
    title: "Audio Overview",
    description: "Two AI hosts discuss your sources in a 5-min podcast.",
    icon: Headphones,
    accent: "from-[#B4FF00]/20 to-transparent",
  },
  {
    type: "mind_map",
    title: "Mind Map",
    description: "Visualize concepts and their relationships.",
    icon: Network,
    accent: "from-cyan-500/20 to-transparent",
  },
  {
    type: "quiz",
    title: "Quiz",
    description: "Auto-generated multiple-choice questions.",
    icon: HelpCircle,
    accent: "from-fuchsia-500/20 to-transparent",
  },
  {
    type: "briefing_doc",
    title: "Briefing Doc",
    description: "An executive summary across your selected sources.",
    icon: FileText,
    accent: "from-amber-500/20 to-transparent",
  },
  {
    type: "faq",
    title: "FAQ",
    description: "The most likely questions, pre-answered.",
    icon: ListChecks,
    accent: "from-emerald-500/20 to-transparent",
  },
  {
    type: "timeline",
    title: "Timeline",
    description: "A chronological view of key events.",
    icon: Clock,
    accent: "from-rose-500/20 to-transparent",
  },
  {
    type: "study_guide",
    title: "Study Guide",
    description: "A structured outline for spaced review.",
    icon: ScrollText,
    accent: "from-violet-500/20 to-transparent",
  },
];

function QuizCard({ data }) {
  const [idx, setIdx] = useState(0);
  const [picked, setPicked] = useState(null);
  const q = data.questions?.[idx];
  if (!q) return null;
  return (
    <div className="space-y-3">
      <p className="text-xs text-zinc-500 uppercase tracking-wider">
        Question {idx + 1} of {data.questions.length}
      </p>
      <p className="text-sm font-medium leading-relaxed">{q.q}</p>
      <div className="space-y-1.5">
        {q.options.map((opt, i) => {
          const isAns = i === q.answer;
          const isPicked = picked === i;
          const reveal = picked !== null;
          return (
            <button
              key={i}
              data-testid={`quiz-option-${i}`}
              disabled={reveal}
              onClick={() => setPicked(i)}
              className={`w-full text-left text-sm px-3 py-2.5 rounded-lg border transition ${
                reveal
                  ? isAns
                    ? "border-[#B4FF00]/60 bg-[#B4FF00]/10 text-white"
                    : isPicked
                      ? "border-red-500/40 bg-red-500/10"
                      : "border-white/5 opacity-50"
                  : "border-white/10 hover:border-[#B4FF00]/40 hover:bg-white/5"
              }`}
            >
              {opt}
            </button>
          );
        })}
      </div>
      {picked !== null && (
        <div className="text-xs text-zinc-400 p-3 bg-white/[0.03] rounded-lg border border-white/5">
          {q.explanation}
        </div>
      )}
      <div className="flex justify-between pt-2">
        <Button
          variant="ghost"
          size="sm"
          disabled={idx === 0}
          onClick={() => {
            setIdx(idx - 1);
            setPicked(null);
          }}
        >
          Previous
        </Button>
        <Button
          size="sm"
          className="sf-btn-accent"
          disabled={idx >= data.questions.length - 1}
          onClick={() => {
            setIdx(idx + 1);
            setPicked(null);
          }}
        >
          Next
        </Button>
      </div>
    </div>
  );
}

function AudioOverviewPlayer({ data }) {
  const [language, setLanguage] = useState("en");
  const [busy, setBusy] = useState(false);
  const [audioUrl, setAudioUrl] = useState(null);
  const [error, setError] = useState(null);
  const [ttsAvailable, setTtsAvailable] = useState({ en: true, ro: true });
  const audioRef = useRef(null);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    ttsStatus()
      .then((s) => {
        setTtsAvailable({
          en: !!s.languages?.en?.available,
          ro: !!s.languages?.ro?.available,
        });
      })
      .catch(() => {});
  }, []);

  const scriptText =
    data?.transcript ||
    data?.transcript_preview ||
    data?.summary ||
    "Welcome to StudyFlow AI. This is an audio overview of your selected sources.";

  const generate = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await ttsSynthesize(scriptText.slice(0, 2000), language);
      // Absolute URL (audio_url starts with /api/...)
      setAudioUrl(`${BACKEND_BASE}${res.audio_url}`);
      toast.success(`Audio ready · ${Math.round(res.duration_seconds)}s`);
    } catch (e) {
      const msg = e?.response?.data?.detail || e.message || "TTS failed";
      setError(msg);
      toast.error("Audio generation failed", { description: msg });
    } finally {
      setBusy(false);
    }
  };

  const toggle = () => {
    if (!audioRef.current) return;
    if (playing) audioRef.current.pause();
    else audioRef.current.play();
  };

  const langDisabled = !ttsAvailable[language];

  return (
    <div className="space-y-4">
      <div className="sf-card p-4 space-y-3">
        <div className="flex items-center gap-2">
          <span className="text-[11px] uppercase tracking-wider text-zinc-500">
            Language
          </span>
          <div className="flex gap-1.5">
            {["en", "ro"].map((lng) => (
              <button
                key={lng}
                onClick={() => setLanguage(lng)}
                data-testid={`tts-lang-${lng}`}
                disabled={!ttsAvailable[lng]}
                className={`px-2.5 py-1 rounded-md text-xs font-medium border transition ${
                  language === lng
                    ? "bg-[#B4FF00]/15 border-[#B4FF00]/40 text-[#B4FF00]"
                    : "bg-white/5 border-white/10 text-zinc-400 hover:text-white"
                } ${!ttsAvailable[lng] ? "opacity-40 cursor-not-allowed" : ""}`}
                title={
                  ttsAvailable[lng]
                    ? `Synthesize in ${lng.toUpperCase()}`
                    : `Voice model for ${lng.toUpperCase()} not installed`
                }
              >
                {lng.toUpperCase()}
              </button>
            ))}
          </div>
          <span className="ml-auto text-[10px] text-zinc-500">
            Local Piper TTS
          </span>
        </div>

        <div className="flex items-center gap-3">
          {audioUrl ? (
            <button
              onClick={toggle}
              data-testid="tts-play-pause"
              className="w-11 h-11 rounded-full sf-accent-bg flex items-center justify-center hover:shadow-[0_0_20px_rgba(180,255,0,0.5)] transition"
            >
              {playing ? (
                <Pause className="w-4 h-4" />
              ) : (
                <Play className="w-4 h-4 ml-0.5" />
              )}
            </button>
          ) : (
            <Button
              data-testid="tts-generate-btn"
              onClick={generate}
              disabled={busy || langDisabled}
              className="sf-btn-accent"
            >
              {busy ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Headphones className="w-3.5 h-3.5" />
              )}
              Generate audio
            </Button>
          )}
          <div className="flex-1 min-w-0">
            <p className="text-sm font-semibold">
              Hosts: {(data?.hosts || ["Alex", "Jordan"]).join(" & ")}
            </p>
            <p className="text-[11px] text-zinc-500">
              {audioUrl
                ? "Tap play to listen — Piper local synthesis"
                : langDisabled
                  ? `${language.toUpperCase()} voice not installed`
                  : "Click Generate to synthesize"}
            </p>
          </div>
        </div>

        {audioUrl && (
          <audio
            ref={audioRef}
            src={audioUrl}
            data-testid="tts-audio-element"
            onPlay={() => setPlaying(true)}
            onPause={() => setPlaying(false)}
            onEnded={() => setPlaying(false)}
            controls
            className="w-full mt-2 [&::-webkit-media-controls-panel]:bg-black/40"
          />
        )}

        {error && (
          <p className="text-xs text-red-400 bg-red-500/10 border border-red-500/20 rounded-md px-3 py-2">
            {error}
          </p>
        )}
      </div>

      <p className="text-sm text-zinc-300 leading-relaxed">{data?.summary}</p>
      <pre className="text-xs text-zinc-400 font-mono whitespace-pre-wrap p-3 bg-white/[0.02] rounded-lg border border-white/5 max-h-64 overflow-y-auto">
        {scriptText}
      </pre>
    </div>
  );
}

function MindMapView({ data }) {
  const [selected, setSelected] = useState(null);
  const [zoom, setZoom] = useState(1);
  const nodes = data?.nodes || [];
  const edges = data?.edges || [];
  if (!nodes.length) {
    return (
      <div className="sf-card p-6 text-center text-zinc-500 text-sm">
        Mind map is empty.
      </div>
    );
  }

  // Layout: first node = root (center), rest around
  const W = 420;
  const H = 320;
  const cx = W / 2;
  const cy = H / 2;
  const positions = {};
  positions[nodes[0].id] = { x: cx, y: cy, root: true };
  const ring = nodes.slice(1);
  ring.forEach((n, i) => {
    const angle = (i / Math.max(1, ring.length)) * Math.PI * 2 - Math.PI / 2;
    const r = 120;
    positions[n.id] = {
      x: cx + Math.cos(angle) * r,
      y: cy + Math.sin(angle) * r,
    };
  });

  return (
    <div className="space-y-3">
      <div className="sf-card p-3 relative overflow-hidden" data-testid="mindmap-view">
        <div className="absolute inset-0 sf-grid-overlay" />
        <div className="relative" style={{ height: H }}>
          <svg
            viewBox={`0 0 ${W} ${H}`}
            className="w-full h-full"
            style={{ transform: `scale(${zoom})`, transformOrigin: "center" }}
          >
            {edges.map(([from, to], i) => {
              const a = positions[from];
              const b = positions[to];
              if (!a || !b) return null;
              return (
                <line
                  key={i}
                  x1={a.x}
                  y1={a.y}
                  x2={b.x}
                  y2={b.y}
                  stroke="rgba(180,255,0,0.25)"
                  strokeWidth="1"
                />
              );
            })}
            {nodes.map((n) => {
              const p = positions[n.id];
              if (!p) return null;
              const isRoot = p.root;
              const isSel = selected?.id === n.id;
              return (
                <g
                  key={n.id}
                  data-testid={`mindmap-node-${n.id}`}
                  onClick={() => setSelected(n)}
                  className="cursor-pointer"
                >
                  <circle
                    cx={p.x}
                    cy={p.y}
                    r={isRoot ? 36 : 26}
                    fill={
                      isRoot
                        ? "rgba(180,255,0,0.15)"
                        : isSel
                          ? "rgba(180,255,0,0.18)"
                          : "rgba(255,255,255,0.04)"
                    }
                    stroke={
                      isSel
                        ? "rgba(180,255,0,0.9)"
                        : isRoot
                          ? "rgba(180,255,0,0.5)"
                          : "rgba(255,255,255,0.15)"
                    }
                    strokeWidth={isSel ? 2 : 1}
                  />
                  <text
                    x={p.x}
                    y={p.y + 4}
                    textAnchor="middle"
                    fill={isRoot ? "#B4FF00" : "#fff"}
                    fontSize={isRoot ? 11 : 10}
                    fontWeight={isRoot ? 700 : 500}
                  >
                    {(n.label || "").slice(0, 18)}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
        <div className="absolute top-2 right-2 flex gap-1">
          <button
            onClick={() => setZoom((z) => Math.max(0.6, z - 0.1))}
            data-testid="mindmap-zoom-out"
            className="w-7 h-7 rounded-md bg-white/5 border border-white/10 text-zinc-300 text-sm hover:text-[#B4FF00]"
          >
            −
          </button>
          <button
            onClick={() => setZoom((z) => Math.min(2, z + 0.1))}
            data-testid="mindmap-zoom-in"
            className="w-7 h-7 rounded-md bg-white/5 border border-white/10 text-zinc-300 text-sm hover:text-[#B4FF00]"
          >
            +
          </button>
        </div>
      </div>
      {selected && (
        <div
          className="sf-card p-4"
          data-testid={`mindmap-detail-${selected.id}`}
        >
          <p className="text-[10px] uppercase tracking-wider text-zinc-500">
            Node
          </p>
          <p className="text-sm font-semibold mt-1">{selected.label}</p>
          <p className="text-xs text-zinc-400 mt-2 leading-relaxed">
            Connected via {edges.filter((e) => e.includes(selected.id)).length}{" "}
            edge(s). In a future iteration this panel will show citations and
            related sources for the concept.
          </p>
        </div>
      )}
    </div>
  );
}

function ArtifactDetail({ artifact }) {
  const d = artifact.data || {};
  if (artifact.type === "audio_overview") {
    return <AudioOverviewPlayer data={d} />;
  }
  if (artifact.type === "mind_map") {
    return <MindMapView data={d} />;
  }
  if (artifact.type === "quiz") return <QuizCard data={d} />;
  if (artifact.type === "briefing_doc")
    return (
      <div className="space-y-3">
        {(d.sections || []).map((s, i) => (
          <div key={i} className="sf-card p-4">
            <h4 className="text-xs uppercase tracking-wider text-[#B4FF00] mb-1.5">
              {s.heading}
            </h4>
            <p className="text-sm text-zinc-300 leading-relaxed">{s.body}</p>
          </div>
        ))}
      </div>
    );
  if (artifact.type === "faq")
    return (
      <div className="space-y-2.5">
        {(d.items || []).map((it, i) => (
          <div key={i} className="sf-card p-3.5">
            <p className="text-sm font-semibold">{it.q}</p>
            <p className="text-xs text-zinc-400 mt-1.5">{it.a}</p>
          </div>
        ))}
      </div>
    );
  if (artifact.type === "timeline")
    return (
      <div className="space-y-2 relative pl-4 border-l border-white/10">
        {(d.events || []).map((e, i) => (
          <div key={i} className="relative pl-2 pb-3">
            <span className="absolute -left-[22px] top-1.5 w-2.5 h-2.5 rounded-full bg-[#B4FF00] ring-4 ring-[#B4FF00]/20" />
            <p className="text-[11px] uppercase tracking-wider text-zinc-500">
              {e.date}
            </p>
            <p className="text-sm font-semibold">{e.title}</p>
            <p className="text-xs text-zinc-400 mt-0.5">{e.body}</p>
          </div>
        ))}
      </div>
    );
  if (artifact.type === "study_guide")
    return (
      <div className="space-y-2">
        {(d.outline || []).map((line, i) => (
          <div
            key={i}
            className="text-sm px-3 py-2.5 sf-card flex items-center gap-2.5"
          >
            <span className="w-5 h-5 rounded-md bg-[#B4FF00]/10 text-[#B4FF00] text-[10px] font-bold flex items-center justify-center">
              {i + 1}
            </span>
            <span>{line.replace(/^\d+\.\s*/, "")}</span>
          </div>
        ))}
      </div>
    );
  return null;
}

export default function StudioPanel({
  notebookId,
  notes,
  setNotes,
  onOpenNotes,
}) {
  const [artifacts, setArtifacts] = useState([]);
  const [generatingType, setGeneratingType] = useState(null);
  const [active, setActive] = useState(null);

  useEffect(() => {
    listStudio(notebookId).then(setArtifacts).catch(() => {});
  }, [notebookId]);

  const generate = async (type) => {
    setGeneratingType(type);
    try {
      const art = await generateStudio(notebookId, type);
      setArtifacts((a) => [art, ...a]);
      setActive(art);
      toast.success(`${art.title} generated`);
    } catch {
      toast.error("Generation failed");
    } finally {
      setGeneratingType(null);
    }
  };

  return (
    <aside
      data-testid="studio-panel"
      className="w-[360px] shrink-0 sf-bg-soft border-l border-white/5 flex flex-col"
    >
      <header className="px-5 py-3 border-b border-white/5 flex items-center justify-between">
        <div>
          <h2 className="text-sm font-semibold tracking-tight flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 sf-accent-text" />
            Studio
          </h2>
          <p className="text-[11px] text-zinc-500 mt-0.5">
            AI-crafted artifacts
          </p>
        </div>
        <Button
          data-testid="open-notes-btn"
          variant="ghost"
          size="sm"
          onClick={onOpenNotes}
          className="text-zinc-400 hover:text-[#B4FF00] hover:bg-white/5"
        >
          <StickyNote className="w-3.5 h-3.5 mr-1" />
          Notes ({notes.length})
        </Button>
      </header>

      <div className="flex-1 overflow-y-auto p-4 space-y-5">
        {/* Bento generators */}
        <section>
          <p className="text-[10px] uppercase tracking-wider text-zinc-500 mb-2.5">
            Generate
          </p>
          <div className="grid grid-cols-2 gap-2.5">
            {STUDIO_CARDS.map((card) => {
              const Icon = card.icon;
              const isBusy = generatingType === card.type;
              return (
                <motion.button
                  key={card.type}
                  data-testid={`generate-${card.type}`}
                  onClick={() => generate(card.type)}
                  whileHover={{ y: -2 }}
                  whileTap={{ scale: 0.98 }}
                  disabled={isBusy}
                  className="relative overflow-hidden text-left p-3.5 sf-card sf-glow-hover group min-h-[110px] flex flex-col"
                >
                  <div
                    className={`absolute inset-0 bg-gradient-to-br ${card.accent} opacity-0 group-hover:opacity-100 transition`}
                  />
                  <Icon className="w-4 h-4 sf-accent-text relative z-10" />
                  <h4 className="text-sm font-semibold mt-2 relative z-10">
                    {card.title}
                  </h4>
                  <p className="text-[11px] text-zinc-500 mt-1 leading-snug relative z-10">
                    {card.description}
                  </p>
                  {isBusy && (
                    <div className="absolute inset-0 sf-glass flex items-center justify-center">
                      <div className="flex gap-1">
                        {[0, 1, 2].map((i) => (
                          <span
                            key={i}
                            className="w-1.5 h-1.5 rounded-full bg-[#B4FF00] sf-typing-dot"
                            style={{ animationDelay: `${i * 0.15}s` }}
                          />
                        ))}
                      </div>
                    </div>
                  )}
                </motion.button>
              );
            })}
          </div>
        </section>

        {/* Generated artifacts list */}
        {artifacts.length > 0 && (
          <section>
            <p className="text-[10px] uppercase tracking-wider text-zinc-500 mb-2.5">
              Library · {artifacts.length}
            </p>
            <div className="space-y-1.5">
              {artifacts.map((a) => {
                const card = STUDIO_CARDS.find((c) => c.type === a.type);
                const Icon = card?.icon || Sparkles;
                return (
                  <button
                    key={a.id}
                    data-testid={`artifact-row-${a.id}`}
                    onClick={() => setActive(a)}
                    className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg bg-white/[0.02] hover:bg-white/5 border border-white/5 hover:border-[#B4FF00]/30 transition text-left"
                  >
                    <Icon className="w-3.5 h-3.5 sf-accent-text shrink-0" />
                    <span className="text-sm flex-1 truncate">{a.title}</span>
                    <span className="text-[10px] text-zinc-500">
                      {new Date(a.created_at).toLocaleTimeString([], {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        )}
      </div>

      {/* Artifact viewer overlay */}
      <AnimatePresence>
        {active && (
          <motion.div
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ type: "spring", damping: 28, stiffness: 220 }}
            className="absolute inset-0 sf-bg-soft border-l border-white/5 flex flex-col z-30"
            data-testid="artifact-viewer"
          >
            <header className="px-5 py-3 border-b border-white/5 flex items-center justify-between">
              <div className="flex items-center gap-2 min-w-0">
                <h3 className="text-sm font-semibold tracking-tight truncate">
                  {active.title}
                </h3>
                {active.data?._meta?.demo && (
                  <span
                    data-testid="artifact-demo-badge"
                    className="px-1.5 py-0.5 text-[9px] uppercase tracking-wider font-semibold rounded bg-amber-500/15 border border-amber-400/30 text-amber-300"
                    title="Demo content — configure a real LLM provider in Settings to get LLM-generated artifacts."
                  >
                    Demo
                  </span>
                )}
                {active.data?._meta?.provider &&
                  active.data._meta.provider !== "mock" && (
                    <span
                      className="px-1.5 py-0.5 text-[9px] uppercase tracking-wider font-semibold rounded bg-[#B4FF00]/10 border border-[#B4FF00]/30 text-[#B4FF00]"
                      title={`Generated by ${active.data._meta.provider} · ${active.data._meta.model}`}
                    >
                      {active.data._meta.provider}
                    </span>
                  )}
              </div>
              <div className="flex items-center gap-1">
                <a
                  href={exportArtifactUrl(active.notebook_id, active.id)}
                  download
                  data-testid="export-artifact-md"
                  className="px-2 py-1.5 rounded-md text-xs text-zinc-400 hover:text-[#B4FF00] hover:bg-white/5 flex items-center gap-1.5 transition"
                  title="Export as Markdown"
                >
                  <Download className="w-3.5 h-3.5" />
                  .md
                </a>
                <a
                  href={exportArtifactPdfUrl(active.notebook_id, active.id)}
                  download
                  data-testid="export-artifact-pdf"
                  className="px-2 py-1.5 rounded-md text-xs text-zinc-400 hover:text-[#B4FF00] hover:bg-white/5 flex items-center gap-1.5 transition"
                  title="Export as PDF"
                >
                  <Download className="w-3.5 h-3.5" />
                  .pdf
                </a>
                <button
                  onClick={() => setActive(null)}
                  className="w-7 h-7 rounded-md text-zinc-400 hover:text-white hover:bg-white/5 flex items-center justify-center"
                  data-testid="close-artifact"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </header>
            <div className="flex-1 overflow-y-auto p-5">
              <ArtifactDetail artifact={active} />
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </aside>
  );
}
