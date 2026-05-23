import { createContext, useContext, useEffect, useState, useCallback } from "react";

const THEMES = {
  "studyflow-dark": {
    name: "StudyFlow Dark",
    bg: "1 2 3",
    bgSoft: "21 23 26",
    card: "30 34 40",
    accent: "180 255 0",
    accentHex: "#B4FF00",
  },
  "solar-lime": {
    name: "Solar Lime",
    bg: "12 10 6",
    bgSoft: "28 24 14",
    card: "38 32 18",
    accent: "217 255 107",
    accentHex: "#D9FF6B",
  },
  "aurora-cyan": {
    name: "Aurora Cyan",
    bg: "3 8 14",
    bgSoft: "9 18 28",
    card: "16 30 42",
    accent: "124 245 255",
    accentHex: "#7CF5FF",
  },
};

const ThemeContext = createContext({
  themeId: "studyflow-dark",
  theme: THEMES["studyflow-dark"],
  themes: THEMES,
  setTheme: () => {},
});

const STORAGE_KEY = "studyflow-theme";

function applyTheme(theme) {
  const root = document.documentElement;
  root.style.setProperty("--sf-bg", theme.bg);
  root.style.setProperty("--sf-bg-soft", theme.bgSoft);
  root.style.setProperty("--sf-card", theme.card);
  root.style.setProperty("--sf-accent", theme.accent);
}

export function ThemeProvider({ children }) {
  const [themeId, setThemeId] = useState(() => {
    try {
      return localStorage.getItem(STORAGE_KEY) || "studyflow-dark";
    } catch {
      return "studyflow-dark";
    }
  });

  useEffect(() => {
    const theme = THEMES[themeId] || THEMES["studyflow-dark"];
    applyTheme(theme);
    try {
      localStorage.setItem(STORAGE_KEY, themeId);
    } catch {}
  }, [themeId]);

  const setTheme = useCallback((id) => {
    if (THEMES[id]) setThemeId(id);
  }, []);

  return (
    <ThemeContext.Provider
      value={{
        themeId,
        theme: THEMES[themeId] || THEMES["studyflow-dark"],
        themes: THEMES,
        setTheme,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export const useTheme = () => useContext(ThemeContext);
export { THEMES };
