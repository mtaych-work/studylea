"use client";

import { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";
import AppTips from "@/components/AppTips";

export default function ThemeToggle() {
  const [isDark, setIsDark] = useState(false);

  useEffect(() => {
    setIsDark(document.documentElement.classList.contains("dark"));
  }, []);

  function toggleTheme() {
    const next = !isDark;
    document.documentElement.classList.toggle("dark", next);
    document.documentElement.dataset.themeLocked = "1";
    setIsDark(next);
    // Persist per-user when signed in; unauthenticated toggles affect only the current page session.
    void fetch("/api/profile/preferences", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ theme: next ? "dark" : "light" }),
    }).catch(() => {});
  }

  return (
    <div className="flex items-center gap-[6px] sm:gap-[10px]">
      <AppTips />
      <button
        type="button"
        onClick={toggleTheme}
        aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
        title={isDark ? "Switch to light mode" : "Switch to dark mode"}
        className="inline-flex h-[40px] w-[40px] items-center justify-center rounded-xl border border-gray-200 bg-white/70 text-gray-600 shadow-sm transition hover:border-teal-300 hover:bg-teal-100 hover:text-teal-700 dark:border-white/10 dark:bg-white/5 dark:text-slate-300 dark:hover:border-teal-300/30 dark:hover:bg-teal-300/10 dark:hover:text-teal-200"
      >
        {isDark ? <Sun className="h-[20px] w-[20px]" /> : <Moon className="h-[20px] w-[20px]" />}
      </button>
    </div>
  );
}
