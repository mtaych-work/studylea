"use client";

import { useEffect, useState } from "react";

export function useElapsedSeconds(active: boolean): number {
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    if (!active) return;
    const started = Date.now();
    setElapsed(0);
    const timer = window.setInterval(() => setElapsed(Math.floor((Date.now() - started) / 1000)), 1000);
    return () => window.clearInterval(timer);
  }, [active]);
  return elapsed;
}

export function ImageGenerationProgress({ label, elapsed }: { label: string; elapsed: number }) {
  return (
    <div role="status" aria-live="polite" className="rounded-lg border border-slate-200 bg-white/70 p-3 dark:border-white/10 dark:bg-white/[0.04]">
      <div className="flex items-center justify-between text-sm font-bold text-slate-800 dark:text-slate-200">
        <span>{label}</span>
        <span className="tabular-nums text-slate-600 dark:text-slate-400">{elapsed}s</span>
      </div>
      <div className="relative mt-2 h-1.5 overflow-hidden rounded-full bg-slate-200 dark:bg-white/10">
        <div className="progress-indeterminate rounded-full bg-amber-500" />
      </div>
      <p className="mt-2 text-xs text-slate-600 dark:text-slate-400">Image generation usually takes 30–90 seconds. Keep this page open until it finishes.</p>
    </div>
  );
}
