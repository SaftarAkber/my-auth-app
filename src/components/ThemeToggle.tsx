"use client";

import { useSyncExternalStore } from "react";
import { Icon } from "@/components/ui";

/** Seçim localStorage-da saxlanır; seçim yoxdursa sistemin rejimi götürülür (layout-dakı skript ilk çəkilişdən əvvəl tətbiq edir) */
export const THEME_KEY = "tworing-theme";

// Rejim <html class="dark"> sinfindədir: sinif dəyişəndə düymə də yenilənir
function subscribe(onChange: () => void) {
  const mo = new MutationObserver(onChange);
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
  return () => mo.disconnect();
}
const isDark = () => document.documentElement.classList.contains("dark");
const serverSnapshot = () => null; // server rejimi bilmir

/** Gecə/gündüz düyməsi: gündüz rejimində ay, gecə rejimində günəş göstərir */
export default function ThemeToggle() {
  const dark = useSyncExternalStore<boolean | null>(subscribe, isDark, serverSnapshot);

  function toggle() {
    const next = !isDark();
    document.documentElement.classList.toggle("dark", next);
    try {
      localStorage.setItem(THEME_KEY, next ? "dark" : "light");
    } catch {}
  }

  const label = dark ? "Gündüz rejimi" : "Gecə rejimi";
  return (
    <button type="button" className="bar-ib" onClick={toggle} aria-label={label} title={label}>
      {dark !== null && <Icon name={dark ? "sun" : "moon"} size={21} />}
    </button>
  );
}
