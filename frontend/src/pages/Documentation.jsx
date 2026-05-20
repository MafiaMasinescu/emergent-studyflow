import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import {
  Folder,
  FolderOpen,
  FileCode,
  FileText,
  ChevronRight,
  ChevronDown,
  Copy,
  Check,
  Terminal,
  Package,
  Wrench,
  X,
} from "lucide-react";
import { toast } from "sonner";

const SNIPPETS = {
  "package.json":
    '{\n  "name": "studyflow-ai",\n  "version": "1.0.0",\n  "private": true,\n  "dependencies": {\n    "react": "^19",\n    "react-router-dom": "^7",\n    "framer-motion": "^12",\n    "lucide-react": "^0.5",\n    "tailwindcss": "^3",\n    "axios": "^1.8",\n    "sonner": "^2"\n  },\n  "scripts": {\n    "start": "craco start",\n    "build": "craco build"\n  }\n}',
  "App.js":
    'import { HashRouter, Routes, Route } from "react-router-dom";\nimport Dashboard from "@/pages/Dashboard";\nimport NotebookPage from "@/pages/Notebook";\nimport Settings from "@/pages/Settings";\nimport Documentation from "@/pages/Documentation";\nimport AppShell from "@/components/AppShell";\n\nfunction App() {\n  return (\n    <HashRouter>\n      <Routes>\n        <Route element={<AppShell />}>\n          <Route path="/" element={<Dashboard />} />\n          <Route path="/notebook/:id" element={<NotebookPage />} />\n          <Route path="/settings" element={<Settings />} />\n          <Route path="/docs" element={<Documentation />} />\n        </Route>\n      </Routes>\n    </HashRouter>\n  );\n}\nexport default App;',
  "AppShell.jsx":
    "// 68px collapsible rail + outlet.\n// Mounts CommandPalette with Cmd/Ctrl + K.\n// Tauri-friendly: pure CSS sticky + hash routing.",
  "Dashboard.jsx":
    '// Notebooks grid view, search, list/grid toggle.\n// "Create notebook" dialog with emoji + accent picker.',
  "Notebook.jsx":
    "// 3-column layout:\n//   <SourcesPanel /> | <ChatPanel /> | <StudioPanel />\n// + <NotesOverlay /> slides in from the right.",
  "SourcesPanel.jsx":
    "// Selectable source list with type icons.\n// Drag-and-drop upload zone + sample-file shortcuts.",
  "ChatPanel.jsx":
    "// Grounded chat with citation chips,\n// suggested prompts, AI typing dots, save-as-note hover.",
  "StudioPanel.jsx":
    "// Bento grid of generators:\n//   Audio Overview, Mind Map, Quiz, Briefing,\n//   FAQ, Timeline, Study Guide.\n// Slide-in artifact viewer per item.",
  "NotesOverlay.jsx":
    "// Right-edge drawer for saved notes.\n// Backdrop blur + spring entry.",
  "AddSourceModal.jsx":
    "// Tabs: Upload / Link / Paste text.\n// Sample file shortcuts for instant demo.",
  "CommandPalette.jsx":
    "// cmdk-powered Cmd/Ctrl + K palette.\n// Navigates pages + jumps to recent notebooks.",
  "api.js":
    'import axios from "axios";\nconst BACKEND_URL = process.env.REACT_APP_BACKEND_URL;\nexport const API = BACKEND_URL + "/api";\nconst client = axios.create({ baseURL: API });\n// notebooks / sources / chat / notes / studio CRUD…\nexport default client;',
  "server.py":
    "from fastapi import FastAPI, APIRouter\nfrom motor.motor_asyncio import AsyncIOMotorClient\n# Notebooks, Sources, Chat, Notes, Studio routes\n# Mock AI response builder with citation injection.\napp = FastAPI()\napi = APIRouter(prefix='/api')\n# … endpoints …\napp.include_router(api)",
  "index.css":
    "/* Dark palette + Satoshi font + glow utilities */\n:root {\n  --sf-bg: 1 2 3;\n  --sf-accent: 180 255 0;\n}\n.sf-card { background: rgb(30 34 40); border: 1px solid rgba(255,255,255,.08); }\n.sf-glow-hover:hover { box-shadow: 0 0 60px -20px rgba(180,255,0,.45); }",
  "README.md":
    "# StudyFlow AI\n\nGrounded AI study workspace · NotebookLM-style 3-column UI.\n\n## Run locally\n\n    yarn\n    yarn start\n\nBackend:\n\n    uvicorn server:app --reload --port 8001",
};

const TREE = [
  {
    name: "frontend",
    type: "folder",
    children: [
      {
        name: "src",
        type: "folder",
        children: [
          { name: "App.js", type: "file" },
          { name: "index.css", type: "file" },
          {
            name: "components",
            type: "folder",
            children: [
              { name: "AppShell.jsx", type: "file" },
              { name: "AddSourceModal.jsx", type: "file" },
              { name: "ChatPanel.jsx", type: "file" },
              { name: "CommandPalette.jsx", type: "file" },
              { name: "NotesOverlay.jsx", type: "file" },
              { name: "NotebookCard.jsx", type: "file" },
              { name: "SourcesPanel.jsx", type: "file" },
              { name: "StudioPanel.jsx", type: "file" },
            ],
          },
          {
            name: "pages",
            type: "folder",
            children: [
              { name: "Dashboard.jsx", type: "file" },
              { name: "Notebook.jsx", type: "file" },
              { name: "Settings.jsx", type: "file" },
              { name: "Documentation.jsx", type: "file" },
              { name: "Onboarding.jsx", type: "file" },
            ],
          },
          {
            name: "lib",
            type: "folder",
            children: [{ name: "api.js", type: "file" }],
          },
        ],
      },
      { name: "package.json", type: "file" },
      { name: "tailwind.config.js", type: "file" },
    ],
  },
  {
    name: "backend",
    type: "folder",
    children: [
      { name: "server.py", type: "file" },
      { name: "requirements.txt", type: "file" },
    ],
  },
  { name: "README.md", type: "file" },
];

const KEYWORDS = [
  "import","from","export","default","const","let","var","function","return",
  "if","else","for","while","class","new","await","async","true","false",
  "null","undefined","def","app",
];

function colorizeWord(w) {
  if (KEYWORDS.includes(w)) return "text-fuchsia-300";
  if (/^[A-Z][A-Za-z0-9_]*$/.test(w)) return "text-cyan-300";
  if (/^\d+(\.\d+)?$/.test(w)) return "text-amber-300";
  return "";
}

function highlightLine(line) {
  // very small tokenizer: comments, strings (single & double), words, punct
  const out = [];
  let i = 0;
  let key = 0;
  while (i < line.length) {
    const rest = line.slice(i);
    // comment
    if (rest.startsWith("//") || rest.startsWith("#")) {
      out.push(
        <span key={key++} className="text-zinc-500">
          {rest}
        </span>
      );
      break;
    }
    // string
    const ch = line[i];
    if (ch === '"' || ch === "'") {
      let j = i + 1;
      while (j < line.length && line[j] !== ch) {
        if (line[j] === "\\") j += 2;
        else j++;
      }
      out.push(
        <span key={key++} className="text-[#B4FF00]">
          {line.slice(i, Math.min(j + 1, line.length))}
        </span>
      );
      i = j + 1;
      continue;
    }
    // word
    const wm = rest.match(/^[A-Za-z_][A-Za-z0-9_]*/);
    if (wm) {
      const w = wm[0];
      const cls = colorizeWord(w);
      out.push(
        <span key={key++} className={cls}>
          {w}
        </span>
      );
      i += w.length;
      continue;
    }
    // number
    const nm = rest.match(/^\d+(\.\d+)?/);
    if (nm) {
      out.push(
        <span key={key++} className="text-amber-300">
          {nm[0]}
        </span>
      );
      i += nm[0].length;
      continue;
    }
    // punct / whitespace / other
    if (/[{}[\]()<>;,:.=+\-*/!?|&%]/.test(ch)) {
      out.push(
        <span key={key++} className="text-zinc-500">
          {ch}
        </span>
      );
    } else {
      out.push(<span key={key++}>{ch}</span>);
    }
    i++;
  }
  return out;
}

function flattenTree(nodes, openPaths) {
  const out = [];
  const walk = (arr, depth, parent) => {
    for (const n of arr) {
      const here = parent ? parent + "/" + n.name : n.name;
      const isOpen = openPaths.has(here);
      out.push({ ...n, depth, here, isOpen });
      if (n.type === "folder" && isOpen && n.children) {
        walk(n.children, depth + 1, here);
      }
    }
  };
  walk(nodes, 0, "");
  return out;
}

export default function Documentation() {
  const [tabs, setTabs] = useState([
    { path: "frontend/src/App.js", name: "App.js" },
  ]);
  const [active, setActive] = useState("frontend/src/App.js");
  const [openPaths, setOpenPaths] = useState(
    new Set([
      "frontend",
      "frontend/src",
      "frontend/src/components",
      "frontend/src/pages",
    ])
  );
  const [copied, setCopied] = useState(false);

  const open = (path, name) => {
    setActive(path);
    if (!tabs.find((t) => t.path === path)) {
      setTabs((t) => [...t, { path, name }]);
    }
  };

  const close = (path) => {
    const idx = tabs.findIndex((t) => t.path === path);
    const next = tabs.filter((t) => t.path !== path);
    setTabs(next);
    if (path === active && next.length) {
      setActive(next[Math.max(0, idx - 1)].path);
    } else if (!next.length) {
      setActive(null);
    }
  };

  const code = useMemo(() => {
    if (!active) return "";
    const name = active.split("/").pop();
    return SNIPPETS[name] || "// Snippet ships in iteration 2.";
  }, [active]);

  const copy = () => {
    navigator.clipboard.writeText(code);
    setCopied(true);
    toast.success("Copied to clipboard");
    setTimeout(() => setCopied(false), 1200);
  };

  const lines = code.split("\n");

  return (
    <div className="h-full flex flex-col sf-bg overflow-y-auto">
      <div className="border-b border-white/5 px-8 py-8 sf-ambient relative">
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
        >
          <p className="text-[11px] uppercase tracking-wider text-zinc-500">
            Developer documentation
          </p>
          <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight leading-none mt-2">
            StudyFlow AI · Source map
          </h1>
          <p className="text-sm text-zinc-400 mt-3 max-w-2xl">
            Browse the project structure, inspect snippets of each file, and
            follow the setup guide to run StudyFlow locally — or wrap it in
            Tauri for a desktop build.
          </p>
        </motion.div>
      </div>

      <div className="flex min-h-[560px] border-b border-white/5">
        <aside
          className="w-72 shrink-0 sf-bg-soft border-r border-white/5 flex flex-col"
          data-testid="docs-tree"
        >
          <div className="px-3 py-2 border-b border-white/5 flex items-center gap-1.5 text-[11px] uppercase tracking-wider text-zinc-500">
            <Folder className="w-3.5 h-3.5" /> Explorer
          </div>
          <div className="flex-1 overflow-y-auto py-2 px-2">
            <ul className="space-y-0.5">
              {flattenTree(TREE, openPaths).map((node) => {
                if (node.type === "folder") {
                  return (
                    <li key={node.here}>
                      <button
                        data-testid={"tree-folder-" + node.name}
                        onClick={() => {
                          const next = new Set(openPaths);
                          if (node.isOpen) next.delete(node.here);
                          else next.add(node.here);
                          setOpenPaths(next);
                        }}
                        className="w-full flex items-center gap-1.5 px-2 py-1 rounded-md hover:bg-white/5 text-xs"
                        style={{ paddingLeft: 8 + node.depth * 12 }}
                      >
                        {node.isOpen ? (
                          <ChevronDown className="w-3 h-3 text-zinc-500" />
                        ) : (
                          <ChevronRight className="w-3 h-3 text-zinc-500" />
                        )}
                        {node.isOpen ? (
                          <FolderOpen className="w-3.5 h-3.5 text-[#B4FF00]" />
                        ) : (
                          <Folder className="w-3.5 h-3.5 text-zinc-400" />
                        )}
                        <span className="text-zinc-200 font-medium">
                          {node.name}
                        </span>
                      </button>
                    </li>
                  );
                }
                const isActive = active === node.here;
                return (
                  <li key={node.here}>
                    <button
                      data-testid={"tree-file-" + node.name}
                      onClick={() => open(node.here, node.name)}
                      className={
                        "w-full flex items-center gap-1.5 px-2 py-1 rounded-md text-xs transition " +
                        (isActive
                          ? "bg-[#B4FF00]/10 text-[#B4FF00]"
                          : "text-zinc-400 hover:text-white hover:bg-white/5")
                      }
                      style={{ paddingLeft: 8 + node.depth * 12 + 14 }}
                    >
                      {node.name.endsWith(".md") ? (
                        <FileText className="w-3.5 h-3.5 shrink-0" />
                      ) : (
                        <FileCode className="w-3.5 h-3.5 shrink-0" />
                      )}
                      <span className="truncate">{node.name}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        </aside>

        <div className="flex-1 min-w-0 flex flex-col" data-testid="docs-editor">
          <div className="flex items-end border-b border-white/5 sf-bg-soft pl-2 pt-2 overflow-x-auto">
            {tabs.length === 0 && (
              <div className="px-4 py-3 text-xs text-zinc-500">
                Pick a file from the tree.
              </div>
            )}
            {tabs.map((t) => {
              const isActive = t.path === active;
              return (
                <div
                  key={t.path}
                  className={
                    "flex items-center gap-2 px-3 py-2 text-xs rounded-t-md border border-b-0 " +
                    (isActive
                      ? "bg-[#0a0c0f] text-white border-white/10"
                      : "bg-transparent text-zinc-400 hover:text-white border-transparent")
                  }
                >
                  <button
                    onClick={() => setActive(t.path)}
                    className="flex items-center gap-1.5"
                    data-testid={"tab-" + t.name}
                  >
                    <FileCode className="w-3 h-3" />
                    {t.name}
                  </button>
                  <button
                    onClick={() => close(t.path)}
                    className="w-4 h-4 rounded hover:bg-white/10 flex items-center justify-center"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              );
            })}
          </div>

          <div className="flex-1 min-h-0 overflow-auto bg-[#0a0c0f] relative">
            {active && (
              <button
                onClick={copy}
                data-testid="copy-code"
                className="absolute top-3 right-3 z-10 px-2.5 py-1.5 rounded-md text-xs bg-white/5 border border-white/10 hover:border-[#B4FF00]/40 hover:text-[#B4FF00] transition flex items-center gap-1.5"
              >
                {copied ? (
                  <Check className="w-3 h-3" />
                ) : (
                  <Copy className="w-3 h-3" />
                )}
                {copied ? "Copied" : "Copy"}
              </button>
            )}
            <div className="font-mono text-[12.5px] leading-[1.65] px-2 py-4">
              {lines.map((line, i) => (
                <div key={i} className="flex gap-4 hover:bg-white/[0.015]">
                  <span className="select-none w-10 text-right pr-2 text-zinc-600 shrink-0">
                    {i + 1}
                  </span>
                  <code className="whitespace-pre-wrap break-all">
                    {highlightLine(line || " ")}
                  </code>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      <section className="px-8 py-10 max-w-5xl mx-auto w-full">
        <div className="grid sm:grid-cols-3 gap-4">
          {[
            {
              icon: Package,
              t: "1 · Install",
              steps: [
                "Node 18+ and Python 3.11+",
                "yarn install (frontend)",
                "pip install -r requirements.txt (backend)",
              ],
            },
            {
              icon: Wrench,
              t: "2 · Configure",
              steps: [
                "frontend/.env → REACT_APP_BACKEND_URL",
                "backend/.env → MONGO_URL, DB_NAME",
                "All keys via env — never hardcoded.",
              ],
            },
            {
              icon: Terminal,
              t: "3 · Run",
              steps: [
                "yarn start (frontend, :3000)",
                "uvicorn server:app --reload --port 8001",
                "Open the app, create a notebook.",
              ],
            },
          ].map(({ icon: Icon, t, steps }) => (
            <div key={t} className="sf-card p-5">
              <div className="w-9 h-9 rounded-lg bg-[#B4FF00]/10 border border-[#B4FF00]/30 flex items-center justify-center">
                <Icon className="w-4 h-4 sf-accent-text" />
              </div>
              <h3 className="text-sm font-semibold mt-3">{t}</h3>
              <ul className="text-xs text-zinc-400 mt-2 space-y-1.5 leading-relaxed">
                {steps.map((s) => (
                  <li key={s} className="flex gap-1.5">
                    <span className="text-[#B4FF00]">›</span> {s}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <div className="mt-8 sf-card p-6">
          <h3 className="text-sm font-semibold">Tauri desktop build</h3>
          <p className="text-xs text-zinc-400 mt-2 leading-relaxed max-w-2xl">
            The frontend uses <code className="sf-accent-text">HashRouter</code>{" "}
            and avoids browser-only APIs, so it embeds cleanly inside a Tauri
            WebView. Add a Tauri Rust shell with{" "}
            <code className="sf-accent-text">cargo tauri init</code>, point
            <code className="sf-accent-text"> distDir</code> at the React build,
            and ship.
          </p>
        </div>
      </section>
    </div>
  );
}
