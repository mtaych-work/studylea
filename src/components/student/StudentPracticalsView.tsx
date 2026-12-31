"use client";

import { useState } from "react";
import {
  Check,
  Code2,
  Download,
  Loader2,
  Lock,
  LockOpen,
} from "lucide-react";
import { ModuleShell } from "@/components/ModuleShell";

export type StudentPracticalItem = {
  id: string;
  exerciseNumber: number;
  title: string;
  topicFolder: string;
  summary: string | null;
  hasPdf: boolean;
  solutionsReleased: boolean;
  questions: {
    id: string;
    orderIndex: number;
    title: string;
    prompt: string;
    functionSignature: string;
    hints: string | null;
    examples: string | null;
    explanation: string | null;
    solutionCode: string | null;
  }[];
};

function fmtNum(n: number) {
  return String(Math.max(1, n)).padStart(2, "0");
}

export default function StudentPracticalsView({
  classroom,
  practicals,
}: {
  classroom: { id: string; name: string; subject: string; flashCardsEnabled?: boolean };
  practicals: StudentPracticalItem[];
}) {
  const [downloadKey, setDownloadKey] = useState<string | null>(null);
  const [downloadedKey, setDownloadedKey] = useState<string | null>(null);
  const [coinNotice, setCoinNotice] = useState("");
  const [error, setError] = useState("");

  async function downloadZip(id: string, mode: "exercises" | "solutions") {
    const key = `${id}:${mode}`;
    setDownloadKey(key);
    setDownloadedKey(null);
    setCoinNotice("");
    setError("");
    try {
      const res = await fetch(`/api/student/practicals/${id}/export?mode=${mode}`);
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || "Download failed.");
      }
      const coinsEarned = Number(res.headers.get("X-Coins-Earned") || "0");
      const blob = await res.blob();
      const disp = res.headers.get("Content-Disposition") || "";
      const m = disp.match(/filename="([^"]+)"/);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = m?.[1] || `practical-${mode}.zip`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      if (coinsEarned > 0) {
        setCoinNotice(`+${coinsEarned} coin${coinsEarned === 1 ? "" : "s"} earned for downloading ${mode === "exercises" ? "Exercises.zip" : "Solutions.zip"}!`);
      }
      setDownloadedKey(key);
      setTimeout(() => setDownloadedKey((curr) => (curr === key ? null : curr)), 2500);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Download failed.");
    } finally {
      setDownloadKey(null);
    }
  }

  return (
    <ModuleShell classroom={classroom} active="practicals">
      <div className="space-y-6">
        <section className="rounded-3xl border border-teal-400/50 bg-gradient-to-br from-teal-100 via-white to-cyan-100 p-6 dark:border-teal-300/15 dark:from-[#153d37] dark:via-slate-800 dark:to-[#153444]">
          <p className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-[.16em] text-teal-800 dark:text-teal-300">
            <Code2 className="h-4 w-4" /> Coding Practicals
          </p>
          <h1 className="mt-1 text-3xl font-black tracking-tight text-slate-900 dark:text-white">
            Practice Coding Exercises
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-slate-700 dark:text-slate-300">
            Download the <code className="rounded bg-black/10 px-1 py-0.5 text-xs">Exercises.zip</code> pack, set your <code className="rounded bg-black/10 px-1 py-0.5 text-xs">studentId</code> and <code className="rounded bg-black/10 px-1 py-0.5 text-xs">className</code> in <code className="rounded bg-black/10 px-1 py-0.5 text-xs">package.json</code>, write your code in <code className="rounded bg-black/10 px-1 py-0.5 text-xs">code.js</code>, and run <code className="rounded bg-black/10 px-1 py-0.5 text-xs">node run.js</code> locally.
          </p>
        </section>

        {error && (
          <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-semibold text-red-700 dark:border-red-300/20 dark:bg-red-950/40 dark:text-red-200">
            {error}
          </div>
        )}
        {coinNotice && (
          <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm font-bold text-amber-900 dark:border-amber-400/30 dark:bg-amber-400/15 dark:text-amber-200">
            🪙 {coinNotice}
          </div>
        )}

        {practicals.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-12 text-center dark:border-white/15 dark:bg-slate-800">
            <Code2 className="mx-auto h-10 w-10 text-teal-600/70 dark:text-teal-300/70" />
            <p className="mt-3 text-base font-bold text-slate-800 dark:text-white">No coding practicals published yet</p>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              Your tutor will publish coding practical sets here when they are ready.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {practicals.map((item) => {
              const exNum = fmtNum(item.exerciseNumber);
              const exKey = `${item.id}:exercises`;
              const solKey = `${item.id}:solutions`;
              return (
                <div
                  key={item.id}
                  className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-slate-800"
                >
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-full bg-slate-900 px-2.5 py-0.5 text-xs font-extrabold text-white dark:bg-teal-400 dark:text-slate-950">
                          Practical_{exNum}
                        </span>
                        <h2 className="text-lg font-black text-slate-900 dark:text-white">{item.title}</h2>
                        <span className="rounded-full bg-sky-100 px-2.5 py-0.5 text-[11px] font-bold text-sky-900 dark:bg-sky-400/20 dark:text-sky-200">
                          {item.questions.length} {item.questions.length === 1 ? "question" : "questions"}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                            item.solutionsReleased
                              ? "bg-indigo-100 text-indigo-800 dark:bg-indigo-400/20 dark:text-indigo-200"
                              : "bg-slate-100 text-slate-600 dark:bg-white/10 dark:text-slate-300"
                          }`}
                        >
                          {item.solutionsReleased ? <LockOpen className="h-3 w-3" /> : <Lock className="h-3 w-3" />}
                          {item.solutionsReleased ? "Solutions Released" : "Solutions Locked"}
                        </span>
                      </div>
                      {item.summary && !item.summary.startsWith("Imported from ") && (
                        <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300">{item.summary}</p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={downloadKey === exKey}
                        onClick={() => void downloadZip(item.id, "exercises")}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-3.5 py-2 text-xs font-bold text-white hover:bg-teal-800 disabled:opacity-50"
                      >
                        {downloadKey === exKey ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : downloadedKey === exKey ? (
                          <Check className="h-3.5 w-3.5" />
                        ) : (
                          <Download className="h-3.5 w-3.5" />
                        )}
                        {downloadKey === exKey ? "Downloading…" : downloadedKey === exKey ? "Downloaded" : "Exercises.zip"}
                      </button>
                      {item.solutionsReleased && (
                        <button
                          type="button"
                          disabled={downloadKey === solKey}
                          onClick={() => void downloadZip(item.id, "solutions")}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-300 bg-indigo-50 px-3.5 py-2 text-xs font-bold text-indigo-800 hover:bg-indigo-100 disabled:opacity-50 dark:border-indigo-400/30 dark:bg-indigo-400/15 dark:text-indigo-200"
                        >
                          {downloadKey === solKey ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : downloadedKey === solKey ? (
                            <Check className="h-3.5 w-3.5" />
                          ) : (
                            <Download className="h-3.5 w-3.5" />
                          )}
                          {downloadKey === solKey ? "Downloading…" : downloadedKey === solKey ? "Downloaded" : "Solutions.zip"}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </ModuleShell>
  );
}
