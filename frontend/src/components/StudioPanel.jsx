import { useEffect, useState } from "react";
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
  StickyNote,
  Plus,
} from "lucide-react";
import { listStudio, generateStudio } from "@/lib/api";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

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

function ArtifactDetail({ artifact }) {
  const d = artifact.data || {};
  if (artifact.type === "audio_overview") {
    return (
      <div className="space-y-4">
        <div className="sf-card p-4 flex items-center gap-3">
          <button className="w-11 h-11 rounded-full sf-accent-bg flex items-center justify-center hover:shadow-[0_0_20px_rgba(180,255,0,0.5)] transition">
            <Play className="w-4 h-4 ml-0.5" />
          </button>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-semibold">
              Deep dive · {Math.round((d.duration_seconds || 0) / 60)} min
            </p>
            <p className="text-xs text-zinc-500">
              Hosts: {(d.hosts || []).join(" & ")}
            </p>
          </div>
        </div>
        <p className="text-sm text-zinc-300 leading-relaxed">{d.summary}</p>
        <pre className="text-xs text-zinc-400 font-mono whitespace-pre-wrap p-3 bg-white/[0.02] rounded-lg border border-white/5">
          {d.transcript_preview}
        </pre>
      </div>
    );
  }
  if (artifact.type === "mind_map") {
    return (
      <div className="relative h-72 sf-card p-4 overflow-hidden">
        <div className="absolute inset-0 sf-grid-overlay" />
        <div className="relative h-full flex items-center justify-center">
          <div className="absolute w-24 h-24 rounded-full bg-[#B4FF00]/10 border border-[#B4FF00]/30 flex items-center justify-center text-xs font-semibold text-[#B4FF00]">
            {d.nodes?.[0]?.label || "Core"}
          </div>
          {d.nodes?.slice(1).map((n, i) => {
            const angle = (i / (d.nodes.length - 1)) * Math.PI * 2;
            const r = 110;
            const x = Math.cos(angle) * r;
            const y = Math.sin(angle) * r;
            return (
              <motion.div
                key={n.id}
                initial={{ opacity: 0, scale: 0.6 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: i * 0.08 }}
                className="absolute text-[11px] px-2.5 py-1.5 rounded-lg sf-card border-white/10"
                style={{ transform: `translate(${x}px, ${y}px)` }}
              >
                {n.label}
              </motion.div>
            );
          })}
        </div>
      </div>
    );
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
              <h3 className="text-sm font-semibold tracking-tight">
                {active.title}
              </h3>
              <button
                onClick={() => setActive(null)}
                className="w-7 h-7 rounded-md text-zinc-400 hover:text-white hover:bg-white/5 flex items-center justify-center"
                data-testid="close-artifact"
              >
                <X className="w-4 h-4" />
              </button>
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
