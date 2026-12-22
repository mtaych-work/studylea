"use client";

import { useEffect, useState } from "react";
import { Loader2, Square } from "lucide-react";

export type ProgressStage = {
  /** Elapsed seconds at which this stage begins. */
  fromSeconds: number;
  /** Target percentage reached by the end of this stage. */
  targetPercent: number;
  /** Status line displayed during this stage. */
  message: string;
};

const DEFAULT_STAGES: ProgressStage[] = [
  { fromSeconds: 0, targetPercent: 28, message: "Preparing prompt and reference materials…" },
  { fromSeconds: 4, targetPercent: 58, message: "Generating content with AI…" },
  { fromSeconds: 10, targetPercent: 82, message: "Structuring and formatting AI output…" },
  { fromSeconds: 20, targetPercent: 95, message: "Finalizing results for review…" },
];

/**
 * Tracks elapsed seconds, smooth progress percentage, and status message while an AI generation request is active.
 */
export function useAIGenerationProgress(active: boolean, stages: ProgressStage[] = DEFAULT_STAGES) {
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [progressPercent, setProgressPercent] = useState(0);
  const [progressMessage, setProgressMessage] = useState("");

  useEffect(() => {
    if (!active) return;
    setElapsedSeconds(0);
    setProgressPercent(8);
    setProgressMessage(stages[0]?.message ?? "Generating with AI…");

    const startedAt = Date.now();
    const timer = window.setInterval(() => {
      const secs = Math.floor((Date.now() - startedAt) / 1000);
      setElapsedSeconds(secs);

      let stageIndex = 0;
      for (let i = 0; i < stages.length; i += 1) {
        if (secs >= stages[i].fromSeconds) stageIndex = i;
      }
      const current = stages[stageIndex];
      const next = stages[stageIndex + 1];
      const prevTarget = stageIndex === 0 ? 8 : stages[stageIndex - 1].targetPercent;
      const spanSeconds = next ? Math.max(1, next.fromSeconds - current.fromSeconds) : 30;
      const ratio = Math.min(1, (secs - current.fromSeconds) / spanSeconds);
      const computed = prevTarget + (current.targetPercent - prevTarget) * ratio;

      setProgressPercent((prev) => Math.max(prev, Math.min(95, computed)));
      setProgressMessage(current.message);
    }, 1000);

    return () => window.clearInterval(timer);
  }, [active, stages]);

  return { elapsedSeconds, progressPercent, progressMessage };
}

type Props = {
  title?: string;
  progressPercent: number;
  elapsedSeconds: number;
  progressMessage: string;
  onAbort?: () => void;
};

/**
 * Moving progress bar and single-line status indicator for AI generation requests.
 */
export default function AIGenerationProgress({
  title = "Generating with AI…",
  progressPercent,
  elapsedSeconds,
  progressMessage,
  onAbort,
}: Props) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="space-y-2.5 rounded-2xl border border-teal-300 bg-teal-50/70 p-4 dark:border-teal-300/25 dark:bg-teal-950/30"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-black text-teal-900 dark:text-teal-200">
          <Loader2 className="h-4 w-4 animate-spin" />
          <span>{title}</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="font-mono text-xs font-bold text-teal-800 dark:text-teal-300">
            {Math.round(progressPercent)}% · {elapsedSeconds}s
          </span>
          {onAbort && (
            <button
              type="button"
              onClick={onAbort}
              className="inline-flex items-center gap-1 rounded-lg border border-red-300 bg-white px-2.5 py-1 text-[11px] font-bold text-red-700 hover:bg-red-50 dark:bg-slate-900 dark:text-red-300"
            >
              <Square className="h-3 w-3" /> Stop
            </button>
          )}
        </div>
      </div>
      <div className="relative h-3 w-full overflow-hidden rounded-full bg-teal-200/70 dark:bg-white/10">
        <div
          className="relative h-full overflow-hidden rounded-full bg-gradient-to-r from-teal-600 via-emerald-500 to-cyan-500 transition-all duration-500 ease-out"
          style={{ width: `${Math.max(8, progressPercent)}%` }}
        >
          <div className="absolute inset-0 animate-pulse bg-gradient-to-r from-transparent via-white/35 to-transparent" />
        </div>
      </div>
      <p className="truncate text-xs font-medium text-slate-700 dark:text-slate-200">
        {progressMessage}
      </p>
    </div>
  );
}
