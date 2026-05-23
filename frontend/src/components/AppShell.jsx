import { Outlet, useLocation, useNavigate, Link } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import {
  LayoutGrid,
  Settings as SettingsIcon,
  Command,
  Sparkles,
  FileCode2,
  BarChart3,
} from "lucide-react";
import { useEffect, useState } from "react";
import CommandPalette from "@/components/CommandPalette";

const NAV = [
  { to: "/", icon: LayoutGrid, label: "Notebooks" },
  { to: "/analytics", icon: BarChart3, label: "Analytics" },
  { to: "/docs", icon: FileCode2, label: "Developer Docs" },
  { to: "/settings", icon: SettingsIcon, label: "Settings" },
];

export default function AppShell() {
  const location = useLocation();
  const navigate = useNavigate();
  const [paletteOpen, setPaletteOpen] = useState(false);

  useEffect(() => {
    const handler = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((v) => !v);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);

  return (
    <div className="h-screen w-screen flex sf-bg relative overflow-hidden">
      {/* Left rail */}
      <aside
        data-testid="app-sidebar"
        className="w-[68px] shrink-0 sf-bg-soft border-r border-white/5 flex flex-col items-center py-5 gap-2 z-20"
      >
        <button
          data-testid="sidebar-logo"
          onClick={() => navigate("/")}
          className="w-11 h-11 rounded-2xl flex items-center justify-center mb-3 sf-accent-bg sf-pulse"
          aria-label="StudyFlow"
        >
          <Sparkles className="w-5 h-5" strokeWidth={2.4} />
        </button>

        {NAV.map(({ to, icon: Icon, label }) => {
          const active =
            to === "/"
              ? location.pathname === "/"
              : location.pathname.startsWith(to);
          return (
            <Link
              key={to}
              to={to}
              data-testid={`nav-${label.toLowerCase().replace(/\s+/g, "-")}`}
              className={`relative group w-11 h-11 rounded-xl flex items-center justify-center transition-all ${
                active
                  ? "bg-[#B4FF00]/10 text-[#B4FF00]"
                  : "text-zinc-400 hover:text-white hover:bg-white/5"
              }`}
              title={label}
            >
              <Icon className="w-5 h-5" />
              {active && (
                <motion.span
                  layoutId="rail-active"
                  className="absolute -left-[1px] top-2 bottom-2 w-[2px] rounded-full bg-[#B4FF00]"
                />
              )}
              <span className="pointer-events-none absolute left-full ml-3 whitespace-nowrap text-xs px-2 py-1 rounded-md sf-glass opacity-0 group-hover:opacity-100 transition-opacity">
                {label}
              </span>
            </Link>
          );
        })}

        <div className="flex-1" />
        <button
          data-testid="open-command-palette"
          onClick={() => setPaletteOpen(true)}
          className="w-11 h-11 rounded-xl flex items-center justify-center text-zinc-400 hover:text-[#B4FF00] hover:bg-white/5 transition-all"
          title="Command palette ⌘K"
        >
          <Command className="w-5 h-5" />
        </button>
      </aside>

      {/* Main */}
      <main className="flex-1 relative overflow-hidden">
        <AnimatePresence mode="wait">
          <motion.div
            key={location.pathname}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.22, ease: "easeOut" }}
            className="h-full"
          >
            <Outlet />
          </motion.div>
        </AnimatePresence>
      </main>

      <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} />
    </div>
  );
}
