import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import {
  Key,
  Palette,
  Bot,
  Shield,
  Save,
  Eye,
  EyeOff,
  Plug,
  CheckCircle2,
  XCircle,
  Loader2,
  Link as LinkIcon,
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
import {
  getSettings,
  updateSettings,
  listProviders,
  testConnection,
} from "@/lib/api";
import { useTheme, THEMES } from "@/contexts/ThemeContext";

export default function Settings() {
  const [providers, setProviders] = useState([]);
  const [provider, setProvider] = useState("mock");
  const [model, setModel] = useState("");
  const [apiKey, setApiKey] = useState("");
  const [baseUrl, setBaseUrl] = useState("");
  const [reveal, setReveal] = useState(false);
  const [streaming, setStreaming] = useState(true);
  const [reduceMotion, setReduceMotion] = useState(false);
  const [autoCite, setAutoCite] = useState(true);
  const [keySet, setKeySet] = useState(false);
  const [keyPreview, setKeyPreview] = useState("");
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState(null);
  const { themeId, setTheme } = useTheme();

  useEffect(() => {
    Promise.all([getSettings(), listProviders()])
      .then(([s, p]) => {
        setProvider(s.provider || "mock");
        setModel(s.model || "");
        setBaseUrl(s.base_url || "");
        setStreaming(s.streaming ?? true);
        setReduceMotion(s.reduce_motion ?? false);
        setAutoCite(s.auto_cite ?? true);
        setKeySet(!!s.api_key_set);
        setKeyPreview(s.api_key_preview || "");
        setProviders(p.providers || []);
      })
      .catch(() => toast.error("Failed to load settings"));
  }, []);

  const currentProvider = providers.find((p) => p.id === provider);

  const onProviderChange = (next) => {
    setProvider(next);
    const meta = providers.find((p) => p.id === next);
    setModel(meta?.default_model || "");
    setTestResult(null);
  };

  const save = async () => {
    setSaving(true);
    try {
      const payload = {
        provider,
        model,
        base_url: baseUrl,
        streaming,
        auto_cite: autoCite,
        reduce_motion: reduceMotion,
        theme: themeId,
      };
      if (apiKey) payload.api_key = apiKey;
      const saved = await updateSettings(payload);
      setKeySet(!!saved.api_key_set);
      setKeyPreview(saved.api_key_preview || "");
      setApiKey("");
      toast.success("Settings saved");
    } catch (e) {
      toast.error("Save failed");
    } finally {
      setSaving(false);
    }
  };

  const runTest = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      const res = await testConnection({
        provider,
        model,
        api_key: apiKey || undefined,
        base_url: baseUrl || undefined,
      });
      setTestResult(res);
      if (res.ok) toast.success("Connection OK");
      else toast.error(res.message || "Connection failed");
    } catch (e) {
      setTestResult({ ok: false, message: e.message });
      toast.error("Connection failed");
    } finally {
      setTesting(false);
    }
  };

  const PROVIDER_DOCS = {
    openai: "platform.openai.com/api-keys",
    openrouter: "openrouter.ai/keys",
    gemini: "aistudio.google.com/apikey",
    anthropic: "console.anthropic.com",
    ollama: "ollama.com (run locally)",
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
            Bring your own AI provider — keys are optional. The app works in
            mock/demo mode without any key.
          </p>
          <p
            data-testid="settings-demo-banner"
            className="text-[11px] text-amber-300/90 mt-2 max-w-xl bg-amber-500/[0.05] border border-amber-500/25 rounded-md px-3 py-2 leading-relaxed"
          >
            ⚠️ <strong>Prototype mode.</strong> API keys are <strong>not</strong>{" "}
            required and are <strong>not</strong> encrypted in this hosted
            prototype. Do not enter production API keys here. Secure desktop
            storage (OS keychain / Tauri Stronghold) will ship with the Tauri
            desktop version.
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
                Choose where AI inference runs.
              </p>
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-4 mt-6">
            <div>
              <label className="text-xs uppercase tracking-wider text-zinc-500">
                Provider
              </label>
              <Select value={provider} onValueChange={onProviderChange}>
                <SelectTrigger
                  data-testid="provider-select"
                  className="mt-1.5 bg-white/5 border-white/10 text-white"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="sf-glass">
                  <SelectItem value="mock">Mock (no AI)</SelectItem>
                  {providers.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {provider !== "mock" && PROVIDER_DOCS[provider] && (
                <p className="text-[10px] text-zinc-500 mt-1.5 flex items-center gap-1">
                  <LinkIcon className="w-2.5 h-2.5" />
                  Get a key: {PROVIDER_DOCS[provider]}
                </p>
              )}
            </div>
            <div>
              <label className="text-xs uppercase tracking-wider text-zinc-500">
                Model
              </label>
              {currentProvider?.models?.length ? (
                <Select value={model} onValueChange={setModel}>
                  <SelectTrigger
                    data-testid="model-select"
                    className="mt-1.5 bg-white/5 border-white/10 text-white"
                  >
                    <SelectValue placeholder="Select a model" />
                  </SelectTrigger>
                  <SelectContent className="sf-glass">
                    {currentProvider.models.map((m) => (
                      <SelectItem key={m} value={m}>
                        {m}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ) : (
                <Input
                  data-testid="model-input"
                  placeholder={provider === "mock" ? "—" : "Model id"}
                  value={model}
                  onChange={(e) => setModel(e.target.value)}
                  className="mt-1.5 bg-white/5 border-white/10 text-white"
                  disabled={provider === "mock"}
                />
              )}
            </div>
          </div>

          {provider !== "mock" && (
            <div className="grid sm:grid-cols-2 gap-4 mt-4">
              <div>
                <label className="text-xs uppercase tracking-wider text-zinc-500 flex items-center gap-1.5">
                  <Key className="w-3 h-3" /> API Key
                  {keySet && (
                    <span className="ml-1 text-[#B4FF00]">
                      · saved {keyPreview}
                    </span>
                  )}
                </label>
                <div className="mt-1.5 flex gap-2">
                  <Input
                    data-testid="api-key-input"
                    type={reveal ? "text" : "password"}
                    placeholder={
                      keySet ? "Enter to replace…" : "sk-… or paste your key"
                    }
                    value={apiKey}
                    onChange={(e) => setApiKey(e.target.value)}
                    className="bg-white/5 border-white/10 text-white"
                    disabled={!currentProvider?.needs_api_key}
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
              <div>
                <label className="text-xs uppercase tracking-wider text-zinc-500">
                  Base URL (optional)
                </label>
                <Input
                  data-testid="base-url-input"
                  placeholder={
                    provider === "ollama"
                      ? "http://localhost:11434"
                      : "Override endpoint (advanced)"
                  }
                  value={baseUrl}
                  onChange={(e) => setBaseUrl(e.target.value)}
                  className="mt-1.5 bg-white/5 border-white/10 text-white"
                />
              </div>
            </div>
          )}

          {provider !== "mock" && (
            <div className="flex items-center gap-3 mt-5">
              <Button
                data-testid="test-connection-btn"
                onClick={runTest}
                disabled={testing}
                variant="outline"
                className="border-white/10 bg-white/5 hover:bg-[#B4FF00]/10 hover:border-[#B4FF00]/40 hover:text-[#B4FF00]"
              >
                {testing ? (
                  <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                ) : (
                  <Plug className="w-3.5 h-3.5 mr-1.5" />
                )}
                Test connection
              </Button>
              {testResult && (
                <span
                  data-testid="test-result"
                  className={`text-xs flex items-center gap-1.5 ${
                    testResult.ok ? "text-[#B4FF00]" : "text-red-400"
                  }`}
                >
                  {testResult.ok ? (
                    <CheckCircle2 className="w-3.5 h-3.5" />
                  ) : (
                    <XCircle className="w-3.5 h-3.5" />
                  )}
                  {testResult.message}
                </span>
              )}
            </div>
          )}

          <p className="text-[11px] text-zinc-500 mt-5 leading-relaxed">
            Tip: pick <span className="sf-accent-text">Ollama</span> if you want
            everything local & free — no key required, just run{" "}
            <code className="font-mono text-[10px] sf-accent-text">
              ollama serve
            </code>{" "}
            on your machine and set the base URL to{" "}
            <code className="font-mono text-[10px] sf-accent-text">
              http://localhost:11434
            </code>
            .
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
        <section className="sf-card p-6 mt-6" data-testid="settings-appearance">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-white/5 border border-white/10 flex items-center justify-center">
              <Palette className="w-4 h-4 text-zinc-300" />
            </div>
            <div>
              <h2 className="text-base font-semibold tracking-tight">
                Appearance
              </h2>
              <p className="text-xs text-zinc-500">
                Choose your accent palette — applies instantly.
              </p>
            </div>
          </div>

          <div className="mt-6 grid sm:grid-cols-3 gap-3">
            {Object.entries(THEMES).map(([id, t]) => {
              const active = themeId === id;
              return (
                <button
                  key={id}
                  data-testid={`theme-${id}`}
                  onClick={() => setTheme(id)}
                  className={`text-left p-4 rounded-xl border transition ${
                    active
                      ? "border-[#B4FF00]/50 bg-[#B4FF00]/5"
                      : "border-white/10 bg-white/[0.02] hover:border-white/20"
                  }`}
                >
                  <div
                    className="h-14 rounded-md"
                    style={{
                      background: `linear-gradient(135deg, rgb(${t.bg}), ${t.accentHex}33)`,
                      border: `1px solid ${t.accentHex}55`,
                    }}
                  />
                  <p className="text-xs font-semibold mt-3">{t.name}</p>
                  <p className="text-[10px] text-zinc-500 mt-0.5">
                    {active ? "Active" : "Click to apply"}
                  </p>
                </button>
              );
            })}
          </div>
        </section>

        <div className="flex justify-end mt-8">
          <Button
            data-testid="save-settings"
            onClick={save}
            disabled={saving}
            className="sf-btn-accent"
          >
            {saving ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Save className="w-4 h-4" />
            )}
            Save settings
          </Button>
        </div>
      </div>
    </div>
  );
}
