"use client";

// Change history
// - 2026-12-17: Added optional moduleId to keep module-scoped explorer filters separate and pass module context into lesson links.

import { useEffect, useMemo, useState } from "react";
import { Search, SlidersHorizontal, X } from "lucide-react";
import LessonCard, { type LessonCardData } from "@/components/LessonCard";

type DurationFilter = "all" | "quick" | "medium" | "long";
type SortOrder = "recommended" | "title" | "shortest";
type SavedFilters = { query: string; topic: string; duration: DurationFilter; sort: SortOrder };

/** Lesson explorer with search/filter controls; moduleId scopes saved filters and lesson links to one module. */
export default function LessonExplorer({ lessons, hrefPrefix = "/lessons", moduleId, userId }: { lessons: LessonCardData[]; hrefPrefix?: string; moduleId?: string; userId?: string }) {
  const storageKey = `mindvault-explorer-filters:${hrefPrefix}${moduleId ? `:${moduleId}` : ""}`;
  const [query, setQuery] = useState("");
  const [topic, setTopic] = useState("all");
  const [duration, setDuration] = useState<DurationFilter>("all");
  const [sort, setSort] = useState<SortOrder>("recommended");
  const [restored, setRestored] = useState(false);
  const topics = useMemo(() => Array.from(new Set(lessons.map((lesson) => lesson.categoryName))).sort((a, b) => a.localeCompare(b)), [lessons]);

  useEffect(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem(storageKey) ?? "null") as Partial<SavedFilters> | null;
      if (saved) {
        setQuery(saved.query ?? "");
        setTopic(saved.topic ?? "all");
        setDuration(saved.duration ?? "all");
        setSort(saved.sort ?? "recommended");
      }
    } catch {
      // Ignore unreadable saved filters and start from defaults.
    }
    setRestored(true);
  }, [storageKey]);

  useEffect(() => {
    if (!restored) return;
    const saved: SavedFilters = { query, topic, duration, sort };
    sessionStorage.setItem(storageKey, JSON.stringify(saved));
  }, [duration, query, restored, sort, storageKey, topic]);

  const filtered = useMemo(() => {
    const search = query.trim().toLowerCase();
    const results = lessons.filter((lesson) => {
      const matchesText = !search || [lesson.title, lesson.description ?? "", lesson.categoryName, lesson.source ?? ""].some((value) => value.toLowerCase().includes(search));
      const matchesTopic = topic === "all" || lesson.categoryName === topic;
      const minutes = lesson.estimatedMinutes ?? 3;
      const matchesDuration = duration === "all" || (duration === "quick" ? minutes <= 5 : duration === "medium" ? minutes > 5 && minutes <= 10 : minutes > 10);
      return matchesText && matchesTopic && matchesDuration;
    });
    if (sort === "title") results.sort((a, b) => a.title.localeCompare(b.title));
    if (sort === "shortest") results.sort((a, b) => (a.estimatedMinutes ?? 3) - (b.estimatedMinutes ?? 3));
    return results;
  }, [duration, lessons, query, sort, topic]);

  const hasFilters = Boolean(query || topic !== "all" || duration !== "all" || sort !== "recommended");
  function clearFilters() {
    setQuery("");
    setTopic("all");
    setDuration("all");
    setSort("recommended");
  }

  const selectClass = "w-full rounded-xl border border-gray-200 bg-white px-3 py-2.5 text-sm font-medium text-gray-800 outline-none transition focus:border-teal-500 focus:ring-2 focus:ring-teal-500/15 dark:border-white/10 dark:bg-slate-800 dark:text-slate-100";

  return (
    <section>
      <div className="mb-5"><p className="text-sm font-extrabold uppercase tracking-[.16em] text-teal-700 dark:text-teal-300">Find your next idea</p><h2 className="mt-1 text-2xl font-black text-gray-900 dark:text-white">Browse all lessons</h2><p className="mt-1 text-sm text-gray-700 dark:text-slate-400">Search the library, then narrow it by topic or reading time.</p></div>
      <div className="mb-6 rounded-2xl border border-teal-400 bg-teal-200 p-4 shadow-sm dark:border-white/10 dark:bg-slate-800 sm:p-5">
        <label htmlFor="lesson-search" className="sr-only">Search lessons</label>
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-600 dark:text-slate-500" />
          <input id="lesson-search" type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search titles, ideas, or sources…" className="w-full rounded-xl border border-gray-200 bg-gray-50 py-3 pl-10 pr-4 text-sm text-gray-900 outline-none transition placeholder:text-gray-600 focus:border-teal-500 focus:bg-white focus:ring-2 focus:ring-teal-500/15 dark:border-white/10 dark:bg-white/[0.04] dark:text-white dark:placeholder:text-slate-500 dark:focus:bg-white/[0.07]" />
        </div>
        <div className="mt-3 grid gap-3 sm:grid-cols-[1fr_1fr_1fr_auto] sm:items-end">
          <label className="text-sm font-bold text-gray-700 dark:text-slate-400"><span className="mb-1.5 inline-flex items-center gap-1"><SlidersHorizontal className="h-3.5 w-3.5" />Topic</span><select value={topic} onChange={(event) => setTopic(event.target.value)} className={selectClass}><option value="all">All topics</option>{topics.map((item) => <option key={item} value={item}>{item}</option>)}</select></label>
          <label className="text-sm font-bold text-gray-700 dark:text-slate-400"><span className="mb-1.5 block">Reading time</span><select value={duration} onChange={(event) => setDuration(event.target.value as DurationFilter)} className={selectClass}><option value="all">Any length</option><option value="quick">5 min or less</option><option value="medium">6–10 min</option><option value="long">Over 10 min</option></select></label>
          <label className="text-sm font-bold text-gray-700 dark:text-slate-400"><span className="mb-1.5 block">Sort by</span><select value={sort} onChange={(event) => setSort(event.target.value as SortOrder)} className={selectClass}><option value="recommended">Recommended order</option><option value="title">Title A–Z</option><option value="shortest">Shortest first</option></select></label>
          {hasFilters && <button type="button" onClick={clearFilters} className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl px-3 text-sm font-semibold text-gray-600 transition hover:bg-gray-100 hover:text-gray-900 dark:text-slate-300 dark:hover:bg-white/10 dark:hover:text-white"><X className="h-4 w-4" />Clear</button>}
        </div>
        <p className="mt-3 text-sm font-semibold text-gray-700 dark:text-slate-400" aria-live="polite">Showing {filtered.length} of {lessons.length} lessons</p>
      </div>

      {filtered.length ? <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">{filtered.map((lesson) => <LessonCard key={lesson.id} {...lesson} hrefPrefix={hrefPrefix} moduleId={moduleId} userId={userId} />)}</div> : <div className="rounded-2xl border border-dashed border-gray-300 bg-teal-200 p-10 text-center dark:border-white/15 dark:bg-slate-800"><Search className="mx-auto h-7 w-7 text-gray-600 dark:text-slate-500" /><h3 className="mt-3 font-bold text-gray-900 dark:text-white">No lessons match those filters</h3><p className="mt-1 text-sm text-gray-700 dark:text-slate-400">Try a different search or clear the filters.</p><button type="button" onClick={clearFilters} className="mt-4 rounded-xl bg-teal-700 px-4 py-2 text-sm font-bold text-white hover:bg-teal-800 dark:bg-teal-300 dark:text-slate-950">Clear filters</button></div>}
    </section>
  );
}
