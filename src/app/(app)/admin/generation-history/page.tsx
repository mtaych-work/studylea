"use client";

/*
 * Change history
 * - 2026-12-12: Source names in the sources and lessons tables are shown without the type prefix, using sourceDisplayName.
 */

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowLeft, History } from "lucide-react";
import ThemeToggle from "@/components/ThemeToggle";
import { sourceDisplayName } from "@/lib/source-display";

type Person = { id: string; name: string | null; email: string | null } | null;
type HistoryEntry = {
  id: string;
  status: string;
  step: string;
  error: string | null;
  createdAt: string;
  updatedAt: string;
  generatedBy: Person;
  requestedBy: Person;
  sources: string[];
  lessonCountRequested: number | null;
  courseTitle: string | null;
  lessonsSaved: number;
};

type SourceSummary = {
  label: string;
  timesProcessed: number;
  firstProcessedAt: string;
  lastProcessedAt: string;
  lastStatus: string;
  lastRunBy: Person;
  lastRequestedBy: Person;
};

type InferredLesson = {
  lessonId: string;
  title: string;
  createdAt: string;
  sources: string;
  inferredRunId: string | null;
  inferredRunBy: Person;
  inferredRequestedBy: Person;
};

const STATUS_STYLES: Record<string, string> = {
  DONE: "bg-emerald-200 text-emerald-900 dark:bg-emerald-300/10 dark:text-emerald-200",
  FAILED: "bg-red-100 text-red-900 dark:bg-red-300/10 dark:text-red-200",
  RUNNING: "bg-amber-200 text-amber-900 dark:bg-amber-300/10 dark:text-amber-200",
};

function personLabel(person: Person): string {
  if (!person) return "Deleted account";
  return person.name ? `${person.name} (${person.email ?? "no email"})` : person.email ?? "Unnamed account";
}

export default function GenerationHistoryPage() {
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [sourceSummary, setSourceSummary] = useState<SourceSummary[]>([]);
  const [inferredLessons, setInferredLessons] = useState<InferredLesson[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/admin/generation-history", { cache: "no-store" })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Could not load generation history");
        setHistory(data.history ?? []);
        setSourceSummary(data.sourceSummary ?? []);
        setInferredLessons(data.inferredLessons ?? []);
      })
      .catch((loadError) => setError(loadError instanceof Error ? loadError.message : "Could not load generation history"))
      .finally(() => setLoading(false));
  }, []);

  return (
    <main className="min-h-screen bg-[#f5f7f2] dark:bg-[#101a1a]">
      <header className="sticky top-0 z-20 border-b border-gray-200 bg-white/85 backdrop-blur-xl dark:border-white/10 dark:bg-[#172625]/90"><div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6"><Link href="/admin/generation" className="inline-flex items-center gap-2 text-sm font-semibold text-gray-600 hover:text-teal-700 dark:text-slate-300 dark:hover:text-teal-300"><ArrowLeft className="h-4 w-4" /> Content Generation</Link><span className="font-bold text-gray-900 dark:text-white">Generation History</span><ThemeToggle /></div></header>

      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
        <div className="mb-8"><p className="text-sm font-extrabold uppercase tracking-[.16em] text-violet-700 dark:text-violet-300">Content</p><h1 className="mt-1 text-3xl font-black tracking-tight text-gray-900 dark:text-white">Generation History</h1><p className="mt-2 text-base text-gray-600 dark:text-slate-300">Every course generation run, newest first. Learner course requests are credited to the learner; admin runs are credited to the admin who ran them. The lesson count updates as lessons are approved.</p></div>

        <div className="mb-4 flex items-center gap-2"><History className="h-5 w-5 text-violet-700 dark:text-violet-300" /><h2 className="text-xl font-black text-gray-900 dark:text-white">Sources processed</h2><span className="rounded-full bg-gray-200 px-2.5 py-0.5 text-sm font-bold text-gray-700 dark:bg-white/10 dark:text-slate-200">{sourceSummary.length}</span></div>
        <p className="mb-3 text-sm text-gray-700 dark:text-slate-400">Each source from completed and draft runs. Failed runs are not counted, so those sources can be generated again. Generating a source listed here will ask for confirmation.</p>
        {!loading && sourceSummary.length > 0 && <div className="mb-10 overflow-x-auto rounded-2xl border border-violet-400 bg-violet-200 dark:border-white/10 dark:bg-slate-800">
          <table className="w-full text-left text-sm text-gray-900 dark:text-slate-300">
            <thead className="border-b border-violet-400 text-xs font-bold uppercase tracking-wide dark:border-white/10"><tr><th className="px-4 py-2">Source</th><th className="px-4 py-2">Times processed</th><th className="px-4 py-2">First processed</th><th className="px-4 py-2">Last processed</th><th className="px-4 py-2">Last status</th><th className="px-4 py-2">Last run by</th><th className="px-4 py-2">Last requested by</th></tr></thead>
            <tbody>{sourceSummary.map((source) => <tr key={source.label} className="border-b border-violet-300 last:border-0 dark:border-white/10"><td className="px-4 py-2 font-semibold">{sourceDisplayName(source.label)}</td><td className="px-4 py-2">{source.timesProcessed}</td><td className="px-4 py-2 whitespace-nowrap">{new Date(source.firstProcessedAt).toLocaleString()}</td><td className="px-4 py-2 whitespace-nowrap">{new Date(source.lastProcessedAt).toLocaleString()}</td><td className="px-4 py-2">{source.lastStatus}</td><td className="px-4 py-2">{personLabel(source.lastRunBy)}</td><td className="px-4 py-2">{source.lastRequestedBy ? personLabel(source.lastRequestedBy) : "Admin-initiated"}</td></tr>)}</tbody>
          </table>
        </div>}

        <div className="mb-4 flex items-center gap-2"><History className="h-5 w-5 text-violet-700 dark:text-violet-300" /><h2 className="text-xl font-black text-gray-900 dark:text-white">Lessons from before tracking</h2><span className="rounded-full bg-gray-200 px-2.5 py-0.5 text-sm font-bold text-gray-700 dark:bg-white/10 dark:text-slate-200">{inferredLessons.length}</span></div>
        <p className="mb-3 text-sm text-gray-700 dark:text-slate-400">These lessons were saved before generation tracking existed. Their run is inferred from the matching source label and the time they were saved, so treat the &quot;Inferred&quot; values as estimates.</p>
        {!loading && inferredLessons.length > 0 && <div className="mb-10 overflow-x-auto rounded-2xl border border-violet-400 bg-violet-200 dark:border-white/10 dark:bg-slate-800">
          <table className="w-full text-left text-sm text-gray-900 dark:text-slate-300">
            <thead className="border-b border-violet-400 text-xs font-bold uppercase tracking-wide dark:border-white/10"><tr><th className="px-4 py-2">Lesson</th><th className="px-4 py-2">Saved</th><th className="px-4 py-2">Sources</th><th className="px-4 py-2">Inferred run by</th><th className="px-4 py-2">Inferred requested by</th></tr></thead>
            <tbody>{inferredLessons.map((lesson) => <tr key={lesson.lessonId} className="border-b border-violet-300 last:border-0 dark:border-white/10"><td className="px-4 py-2 font-semibold">{lesson.title}</td><td className="px-4 py-2 whitespace-nowrap">{new Date(lesson.createdAt).toLocaleString()}</td><td className="px-4 py-2">{sourceDisplayName(lesson.sources)}</td><td className="px-4 py-2">{lesson.inferredRunId ? `Inferred: ${personLabel(lesson.inferredRunBy)}` : "Unknown"}</td><td className="px-4 py-2">{lesson.inferredRunId ? (lesson.inferredRequestedBy ? `Inferred: ${personLabel(lesson.inferredRequestedBy)}` : "Inferred: admin-initiated") : "Unknown"}</td></tr>)}</tbody>
          </table>
        </div>}

        <div className="mb-4 flex items-center gap-2"><History className="h-5 w-5 text-violet-700 dark:text-violet-300" /><h2 className="text-xl font-black text-gray-900 dark:text-white">Runs</h2><span className="rounded-full bg-gray-200 px-2.5 py-0.5 text-sm font-bold text-gray-700 dark:bg-white/10 dark:text-slate-200">{history.length}</span></div>

        {error && <p className="mb-4 rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-700 dark:bg-red-300/10 dark:text-red-200" role="status">{error}</p>}

        {loading ? <p className="rounded-2xl bg-sky-200 p-8 text-center text-gray-700 dark:bg-slate-800 dark:text-slate-400">Loading history…</p> : history.length === 0 ? <p className="rounded-2xl bg-sky-200 p-8 text-center text-gray-700 dark:bg-slate-800 dark:text-slate-400">No courses have been generated yet.</p> : <div className="space-y-2">{history.map((entry) => <article key={entry.id} className="rounded-2xl border border-violet-400 bg-violet-200 p-4 shadow-sm dark:border-white/10 dark:bg-slate-800">
          <div className="flex flex-wrap items-center gap-3">
            <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${STATUS_STYLES[entry.status] ?? "bg-gray-200 text-gray-800 dark:bg-white/10 dark:text-slate-200"}`}>{entry.status}</span>
            <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${entry.requestedBy ? "bg-sky-300 text-sky-950 dark:bg-sky-300/10 dark:text-sky-200" : "bg-gray-200 text-gray-800 dark:bg-white/10 dark:text-slate-200"}`}>{entry.requestedBy ? "Learner request (course review)" : "Admin generated"}</span>
            <span className="text-base font-bold text-gray-900 dark:text-white">{entry.courseTitle ?? "Untitled course"}</span>
            <span className="ml-auto text-sm text-gray-700 dark:text-slate-400">{new Date(entry.createdAt).toLocaleString()}</span>
          </div>
          <dl className="mt-3 grid gap-x-6 gap-y-1 text-sm text-gray-900 dark:text-slate-300 sm:grid-cols-2">
            <div><dt className="inline font-semibold">Run by: </dt><dd className="inline break-all">{personLabel(entry.generatedBy)}</dd></div>
            <div><dt className="inline font-semibold">Requested by learner: </dt><dd className="inline break-all">{entry.requestedBy ? personLabel(entry.requestedBy) : "No, admin-initiated"}</dd></div>
            <div><dt className="inline font-semibold">Lessons saved: </dt><dd className="inline">{entry.lessonsSaved}{entry.lessonCountRequested ? ` of ${entry.lessonCountRequested} requested` : ""}</dd></div>
            <div><dt className="inline font-semibold">Sources: </dt><dd className="inline">{entry.sources.join("; ") || "None recorded"}</dd></div>
            {entry.error && <div className="sm:col-span-2"><dt className="inline font-semibold text-red-900 dark:text-red-300">Error: </dt><dd className="inline">{entry.error}</dd></div>}
          </dl>
        </article>)}</div>}
      </div>
    </main>
  );
}
