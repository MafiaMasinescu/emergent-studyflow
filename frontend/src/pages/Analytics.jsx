import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import {
  BookOpen,
  FileText,
  MessageSquare,
  StickyNote,
  Sparkles,
  Layers,
  TrendingUp,
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import { getAnalytics } from "@/lib/api";
import { toast } from "sonner";

const ARTIFACT_LABELS = {
  audio_overview: "Audio",
  mind_map: "Mind Map",
  quiz: "Quiz",
  briefing_doc: "Briefing",
  faq: "FAQ",
  timeline: "Timeline",
  study_guide: "Study Guide",
};

const SOURCE_LABELS = {
  pdf: "PDF",
  text: "Text",
  url: "Link",
  website: "Web",
  youtube: "YouTube",
  markdown: "MD",
};

function StatCard({ icon: Icon, label, value, delay = 0 }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay }}
      className="sf-card p-5"
      data-testid={`stat-${label.toLowerCase()}`}
    >
      <div className="flex items-center justify-between">
        <div className="w-9 h-9 rounded-lg bg-[#B4FF00]/10 border border-[#B4FF00]/30 flex items-center justify-center">
          <Icon className="w-4 h-4 sf-accent-text" />
        </div>
        <span className="text-[10px] uppercase tracking-wider text-zinc-500">
          Total
        </span>
      </div>
      <p className="text-3xl font-extrabold tracking-tight mt-4">{value}</p>
      <p className="text-xs text-zinc-400 mt-1">{label}</p>
    </motion.div>
  );
}

function Heatmap({ activity }) {
  // 30 days as 5 weeks x ~6 days grid (or single row)
  const max = Math.max(1, ...activity.map((d) => d.count));
  return (
    <div className="sf-card p-5" data-testid="heatmap-card">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold tracking-tight">
          Activity · last 30 days
        </h3>
        <span className="text-[11px] text-zinc-500">
          {activity.reduce((s, d) => s + d.count, 0)} events
        </span>
      </div>
      <div className="mt-5 grid grid-cols-15 gap-1.5" style={{ gridTemplateColumns: "repeat(15, minmax(0, 1fr))" }}>
        {activity.map((d, i) => {
          const intensity = d.count / max;
          const bg =
            d.count === 0
              ? "rgba(255,255,255,0.04)"
              : `rgba(180, 255, 0, ${Math.max(0.18, intensity)})`;
          return (
            <motion.div
              key={d.date}
              initial={{ opacity: 0, scale: 0.5 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: i * 0.012 }}
              className="aspect-square rounded-md border border-white/[0.04] group relative"
              style={{ background: bg }}
              data-testid={`heatmap-cell-${d.date}`}
            >
              <span className="pointer-events-none absolute -top-7 left-1/2 -translate-x-1/2 text-[10px] px-1.5 py-0.5 rounded-md sf-glass opacity-0 group-hover:opacity-100 transition whitespace-nowrap z-10">
                {d.date.slice(5)} · {d.count}
              </span>
            </motion.div>
          );
        })}
      </div>
      <div className="flex items-center gap-2 mt-4 text-[11px] text-zinc-500">
        <span>Less</span>
        <div className="flex gap-1">
          {[0.1, 0.3, 0.55, 0.8, 1].map((a, i) => (
            <span
              key={i}
              className="w-3 h-3 rounded-sm border border-white/5"
              style={{ background: `rgba(180,255,0,${a})` }}
            />
          ))}
        </div>
        <span>More</span>
      </div>
    </div>
  );
}

function BreakdownBars({ title, data, labels }) {
  const entries = Object.entries(data || {});
  const total = entries.reduce((s, [, v]) => s + v, 0);
  return (
    <div className="sf-card p-5">
      <h3 className="text-sm font-semibold tracking-tight">{title}</h3>
      {entries.length === 0 ? (
        <p className="text-xs text-zinc-500 mt-4">No data yet.</p>
      ) : (
        <div className="mt-4 space-y-2.5">
          {entries
            .sort((a, b) => b[1] - a[1])
            .map(([k, v]) => {
              const pct = total ? Math.round((v / total) * 100) : 0;
              return (
                <div key={k} data-testid={`bar-${k}`}>
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-zinc-300">{labels[k] || k}</span>
                    <span className="text-zinc-500">
                      {v} · {pct}%
                    </span>
                  </div>
                  <div className="mt-1.5 h-1.5 rounded-full bg-white/5 overflow-hidden">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${pct}%` }}
                      transition={{ duration: 0.6, ease: "easeOut" }}
                      className="h-full bg-[#B4FF00] rounded-full"
                    />
                  </div>
                </div>
              );
            })}
        </div>
      )}
    </div>
  );
}

export default function Analytics() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();

  useEffect(() => {
    getAnalytics()
      .then(setData)
      .catch(() => toast.error("Failed to load analytics"))
      .finally(() => setLoading(false));
  }, []);

  const t = data?.totals || {};
  const activity = useMemo(() => data?.activity_30d || [], [data]);
  const topNotebooks = data?.top_notebooks || [];

  const messagesToday = useMemo(() => {
    if (!activity.length) return 0;
    return activity[activity.length - 1].count;
  }, [activity]);

  return (
    <div className="h-full overflow-y-auto sf-ambient">
      <div className="absolute inset-0 sf-grid-overlay pointer-events-none" />
      <div className="relative max-w-7xl mx-auto px-8 py-10">
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
        >
          <p className="text-[11px] uppercase tracking-wider text-zinc-500">
            Workspace insights
          </p>
          <h1 className="text-4xl font-extrabold tracking-tight leading-none mt-1.5">
            Analytics
          </h1>
          <p className="text-sm text-zinc-400 mt-3 max-w-xl">
            Real-time view of your study workspace: notebooks, sources,
            messages, and AI artifacts.
          </p>
        </motion.div>

        {loading ? (
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-4 mt-10">
            {[...Array(5)].map((_, i) => (
              <div key={i} className="sf-card p-5 h-32 sf-shimmer opacity-50" />
            ))}
          </div>
        ) : (
          <>
            <section
              className="grid grid-cols-2 lg:grid-cols-5 gap-4 mt-10"
              data-testid="stat-grid"
            >
              <StatCard icon={BookOpen} label="Notebooks" value={t.notebooks ?? 0} delay={0.0} />
              <StatCard icon={FileText} label="Sources" value={t.sources ?? 0} delay={0.05} />
              <StatCard icon={MessageSquare} label="Messages" value={t.messages ?? 0} delay={0.1} />
              <StatCard icon={Sparkles} label="Artifacts" value={t.artifacts ?? 0} delay={0.15} />
              <StatCard icon={StickyNote} label="Notes" value={t.notes ?? 0} delay={0.2} />
            </section>

            <section className="grid lg:grid-cols-3 gap-4 mt-6">
              <div className="lg:col-span-2">
                <Heatmap activity={activity} />
              </div>
              <div className="sf-card p-5">
                <h3 className="text-sm font-semibold tracking-tight flex items-center gap-1.5">
                  <TrendingUp className="w-3.5 h-3.5 sf-accent-text" />
                  Today
                </h3>
                <p className="text-4xl font-extrabold tracking-tight mt-3">
                  {messagesToday}
                </p>
                <p className="text-xs text-zinc-400 mt-1">messages today</p>
                <div className="mt-5 pt-5 border-t border-white/5 space-y-2.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-zinc-400">Avg. messages / notebook</span>
                    <span className="font-semibold">
                      {t.notebooks ? Math.round((t.messages || 0) / t.notebooks) : 0}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-zinc-400">Avg. sources / notebook</span>
                    <span className="font-semibold">
                      {t.notebooks ? Math.round((t.sources || 0) / t.notebooks) : 0}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-zinc-400">Chat sessions</span>
                    <span className="font-semibold">{t.sessions ?? 0}</span>
                  </div>
                </div>
              </div>
            </section>

            <section className="grid lg:grid-cols-2 gap-4 mt-6">
              <BreakdownBars
                title="Source types"
                data={data?.source_types}
                labels={SOURCE_LABELS}
              />
              <BreakdownBars
                title="Artifacts generated"
                data={data?.artifact_types}
                labels={ARTIFACT_LABELS}
              />
            </section>

            <section className="sf-card p-5 mt-6" data-testid="top-notebooks">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold tracking-tight flex items-center gap-1.5">
                  <Layers className="w-3.5 h-3.5 sf-accent-text" />
                  Recently active notebooks
                </h3>
                <span className="text-[11px] text-zinc-500">
                  Tap to open
                </span>
              </div>
              {topNotebooks.length === 0 ? (
                <p className="text-sm text-zinc-500 mt-4">
                  No notebooks yet — create one from the dashboard.
                </p>
              ) : (
                <ul className="mt-4 space-y-1.5">
                  {topNotebooks.map((nb) => (
                    <li key={nb.id}>
                      <button
                        onClick={() => navigate(`/notebook/${nb.id}`)}
                        className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg bg-white/[0.02] hover:bg-white/5 border border-white/5 hover:border-[#B4FF00]/30 transition text-left"
                        data-testid={`top-notebook-${nb.id}`}
                      >
                        <span
                          className="w-9 h-9 rounded-lg flex items-center justify-center text-lg"
                          style={{
                            background: `${nb.color || "#B4FF00"}1A`,
                            border: `1px solid ${nb.color || "#B4FF00"}33`,
                          }}
                        >
                          {nb.emoji || "📓"}
                        </span>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-semibold truncate">
                            {nb.title}
                          </p>
                          <p className="text-[11px] text-zinc-500">
                            {nb.sources_count || 0} sources · updated{" "}
                            {new Date(nb.updated_at).toLocaleDateString()}
                          </p>
                        </div>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </>
        )}
      </div>
    </div>
  );
}
