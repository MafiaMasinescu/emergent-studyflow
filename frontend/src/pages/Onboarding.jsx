import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { Sparkles, ArrowRight, FileText, MessagesSquare, Network } from "lucide-react";
import { Button } from "@/components/ui/button";

const STEPS = [
  {
    icon: FileText,
    title: "Drop in your sources",
    body: "PDFs, articles, lecture notes, YouTube links — anything you'd like to study from.",
  },
  {
    icon: MessagesSquare,
    title: "Chat with everything",
    body: "Ask questions grounded in your sources. Every answer arrives with citations you can trust.",
  },
  {
    icon: Network,
    title: "Generate study artifacts",
    body: "Audio overviews, mind maps, quizzes, and briefing docs — created in seconds.",
  },
];

export default function Onboarding() {
  const navigate = useNavigate();
  return (
    <div className="h-full w-full sf-bg flex items-center justify-center sf-ambient">
      <div className="absolute inset-0 sf-grid-overlay pointer-events-none" />
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6 }}
        className="relative max-w-2xl mx-auto px-8 text-center"
      >
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#B4FF00]/10 border border-[#B4FF00]/30 text-[#B4FF00] text-[11px] font-semibold tracking-wider uppercase">
          <Sparkles className="w-3 h-3" /> Welcome
        </div>
        <h1
          className="text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight mt-5 leading-[0.95]"
          style={{ fontFamily: "Satoshi, sans-serif" }}
        >
          Meet <span className="sf-accent-text">StudyFlow AI</span>
        </h1>
        <p className="mt-5 text-base text-zinc-400 max-w-md mx-auto leading-relaxed">
          A grounded AI workspace for serious study. Your sources, your
          questions, cited answers.
        </p>

        <div className="grid sm:grid-cols-3 gap-3 mt-10 text-left">
          {STEPS.map((s, i) => {
            const Icon = s.icon;
            return (
              <motion.div
                key={s.title}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.2 + i * 0.1 }}
                className="sf-card p-5"
              >
                <Icon className="w-5 h-5 sf-accent-text" />
                <h3 className="text-sm font-semibold mt-3">{s.title}</h3>
                <p className="text-xs text-zinc-400 mt-1.5 leading-relaxed">
                  {s.body}
                </p>
              </motion.div>
            );
          })}
        </div>

        <Button
          data-testid="start-using-app"
          onClick={() => navigate("/")}
          className="sf-btn-accent mt-10 h-12 px-6 text-sm"
        >
          Open my workspace
          <ArrowRight className="w-4 h-4" />
        </Button>
      </motion.div>
    </div>
  );
}
