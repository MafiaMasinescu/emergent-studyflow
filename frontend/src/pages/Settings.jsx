import { useState } from "react";
import { motion } from "framer-motion";
import {
  Key,
  Palette,
  Bot,
  Shield,
  Save,
  Eye,
  EyeOff,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "sonner";

const PROVIDERS = [
  { id: "mock", label: "Mock (default)" },
  { id: "ollama", label: "Ollama (local)" },
  { id: "openrouter", label: "OpenRouter" },
  { id: "gemini", label: "Google Gemini" },
  { id: "openai", label: "OpenAI" },
  { id: "anthropic", label: "Anthropic" },
];

export default function Settings() {
  const [provider, setProvider] = useState("mock");
  const [apiKey, setApiKey] = useState("");
  const [reveal, setReveal] = useState(false);
  const [streaming, setStreaming] = useState(true);
  const [reduceMotion, setReduceMotion] = useState(false);
  const [autoCite, setAutoCite] = useState(true);

  const save = () => {
    toast.success("Settings saved locally", {
      description: "Wired to your backend in iteration 2.",
    });
  };

  return (
    <div className="h-full overflow-y-auto sf-ambient">
      <div className="relative max-w-3xl mx-auto px-8 py-12">
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3 }}
        >
          <p className="text-[11px] uppercase tracking-wider text-zinc-500">
            Workspace
          </p>
          <h1 className="text-4xl font-extrabold tracking-tight leading-none mt-1.5">
            Settings
          </h1>
          <p className="text-sm text-zinc-400 mt-3 max-w-xl">
            Configure your AI provider, appearance, and chat behaviour. Keys are
            stored locally — never transmitted until iteration 2.
          </p>
        </motion.div>

        {/* AI Provider */}
        <section className="sf-card p-6 mt-10" data-testid="settings-ai">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-[#B4FF00]/10 border border-[#B4FF00]/30 flex items-center justify-center">
              <Bot className="w-4 h-4 sf-accent-text" />
            </div>
            <div>
              <h2 className="text-base font-semibold tracking-tight">
                AI Provider
              </h2>
              <p className="text-xs text-zinc-500">
                Choose where the AI inference runs.
              </p>
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-4 mt-6">
            <div>
              <label className="text-xs uppercase tracking-wider text-zinc-500">
                Provider
              </label>
              <Select value={provider} onValueChange={setProvider}>
                <SelectTrigger
                  data-testid="provider-select"
                  className="mt-1.5 bg-white/5 border-white/10 text-white"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="sf-glass">
                  {PROVIDERS.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <label className="text-xs uppercase tracking-wider text-zinc-500 flex items-center gap-1.5">
                <Key className="w-3 h-3" /> API Key
              </label>
              <div className="mt-1.5 flex gap-2">
                <Input
                  data-testid="api-key-input"
                  type={reveal ? "text" : "password"}
                  placeholder="sk-…"
                  value={apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                  className="bg-white/5 border-white/10 text-white"
                />
                <button
                  onClick={() => setReveal((v) => !v)}
                  className="w-10 h-10 rounded-md bg-white/5 border border-white/10 flex items-center justify-center text-zinc-400 hover:text-white"
                  data-testid="reveal-key"
                >
                  {reveal ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>
          </div>

          <p className="text-[11px] text-zinc-500 mt-4 leading-relaxed">
            Tip: In this preview the chat is wired to a mock model. Real
            providers ship in the next iteration.
          </p>
        </section>

        {/* Behaviour */}
        <section className="sf-card p-6 mt-6" data-testid="settings-behavior">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-white/5 border border-white/10 flex items-center justify-center">
              <Shield className="w-4 h-4 text-zinc-300" />
            </div>
            <div>
              <h2 className="text-base font-semibold tracking-tight">
                Chat behaviour
              </h2>
              <p className="text-xs text-zinc-500">
                How answers are produced and presented.
              </p>
            </div>
          </div>

          <div className="mt-6 space-y-4">
            {[
              {
                label: "Streaming responses",
                hint: "Tokens animate as they arrive.",
                v: streaming,
                set: setStreaming,
                t: "toggle-streaming",
              },
              {
                label: "Always show citations",
                hint: "Every assistant message includes source chips.",
                v: autoCite,
                set: setAutoCite,
                t: "toggle-citations",
              },
              {
                label: "Reduce motion",
                hint: "Disable parallax & transitions.",
                v: reduceMotion,
                set: setReduceMotion,
                t: "toggle-motion",
              },
            ].map((row) => (
              <label
                key={row.label}
                className="flex items-center justify-between gap-4 cursor-pointer"
              >
                <div>
                  <p className="text-sm font-medium">{row.label}</p>
                  <p className="text-xs text-zinc-500 mt-0.5">{row.hint}</p>
                </div>
                <Switch
                  data-testid={row.t}
                  checked={row.v}
                  onCheckedChange={row.set}
                />
              </label>
            ))}
          </div>
        </section>

        {/* Appearance */}
        <section
          className="sf-card p-6 mt-6"
          data-testid="settings-appearance"
        >
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-white/5 border border-white/10 flex items-center justify-center">
              <Palette className="w-4 h-4 text-zinc-300" />
            </div>
            <div>
              <h2 className="text-base font-semibold tracking-tight">
                Appearance
              </h2>
              <p className="text-xs text-zinc-500">
                Theme is locked to StudyFlow Dark in this iteration.
              </p>
            </div>
          </div>

          <div className="mt-6 grid sm:grid-cols-3 gap-3">
            {[
              { name: "StudyFlow Dark", color: "#B4FF00", active: true },
              { name: "Solar Lime", color: "#D9FF6B", active: false },
              { name: "Aurora Cyan", color: "#7CF5FF", active: false },
            ].map((t) => (
              <div
                key={t.name}
                className={`p-4 rounded-xl border ${
                  t.active
                    ? "border-[#B4FF00]/40 bg-[#B4FF00]/5"
                    : "border-white/5 bg-white/[0.02] opacity-50"
                }`}
              >
                <div
                  className="h-12 rounded-md"
                  style={{
                    background: `linear-gradient(135deg, #010203, ${t.color}33)`,
                    border: `1px solid ${t.color}55`,
                  }}
                />
                <p className="text-xs font-semibold mt-3">{t.name}</p>
                <p className="text-[10px] text-zinc-500 mt-0.5">
                  {t.active ? "Active" : "Coming soon"}
                </p>
              </div>
            ))}
          </div>
        </section>

        <div className="flex justify-end mt-8">
          <Button
            data-testid="save-settings"
            onClick={save}
            className="sf-btn-accent"
          >
            <Save className="w-4 h-4" />
            Save settings
          </Button>
        </div>
      </div>
    </div>
  );
}
