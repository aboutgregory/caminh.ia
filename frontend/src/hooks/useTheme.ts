import { useCallback, useEffect, useState } from "react";

export type Theme = "light" | "dark";

const STORAGE_KEY = "caminhia-tema";

/** Mesma regra da homepage: ?tema= na URL > escolha salva > preferência do sistema. */
function initialTheme(): Theme {
  if (typeof window === "undefined") return "dark";
  const q = new URLSearchParams(window.location.search).get("tema");
  if (q === "escuro") return "dark";
  if (q === "claro") return "light";
  const saved = window.localStorage.getItem(STORAGE_KEY);
  if (saved === "light" || saved === "dark") return saved;
  return window.matchMedia?.("(prefers-color-scheme: light)").matches ? "light" : "dark";
}

export function useTheme() {
  const [theme, setThemeState] = useState<Theme>(initialTheme);

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = theme;
    root.classList.toggle("dark", theme === "dark");
  }, [theme]);

  const setTheme = useCallback((next: Theme) => {
    // preferência de tema é cookie/armazenamento necessário (não depende de consentimento)
    window.localStorage.setItem(STORAGE_KEY, next);
    setThemeState(next);
  }, []);

  return { theme, setTheme };
}
