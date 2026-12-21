"use client";

// Change history
// - 2026-12-17: Added optional moduleId, title, and subtitle props so the saved-lessons shelf can be reused inside a module with module-scoped lesson links.

import { useEffect, useMemo, useState } from "react";
import { Bookmark, BookmarkCheck } from "lucide-react";
import LessonCard, { type LessonCardData } from "@/components/LessonCard";
import { loadSavedLessonIds, savedIdsByUser, savedLessonsEvent } from "@/components/SaveLessonButton";

/**
 * Shows the learner's saved lessons from the provided card list.
 * Module pages pass a module-scoped list and moduleId so links stay inside that module.
 */
export default function SavedLessons({
  userId,
  lessons,
  moduleId,
  title = "Saved for later",
  subtitle,
}: {
  userId: string;
  lessons: LessonCardData[];
  moduleId?: string;
  title?: string;
  subtitle?: string;
}) {
  const [savedIds, setSavedIds] = useState<string[]>([]);

  useEffect(() => {
    let active = true;
    const onChange = (event: Event) => {
      if ((event as CustomEvent<{ userId: string }>).detail?.userId !== userId) return;
      setSavedIds(Array.from(savedIdsByUser.get(userId) ?? []));
    };
    window.addEventListener(savedLessonsEvent, onChange);
    loadSavedLessonIds(userId)
      .then((ids) => {
        if (active) setSavedIds(Array.from(ids));
      })
      .catch(() => {});
    return () => {
      active = false;
      window.removeEventListener(savedLessonsEvent, onChange);
    };
  }, [userId]);

  const savedLessons = useMemo(() => {
    const saved = new Set(savedIds);
    return lessons.filter((lesson) => saved.has(lesson.id));
  }, [lessons, savedIds]);

  return (
    <section id="saved-lessons" className="mb-8 scroll-mt-24 rounded-3xl border border-emerald-400 bg-emerald-200 p-6 shadow-sm dark:border-white/10 dark:bg-slate-800 sm:p-8">
      <div className="mb-5 flex items-center gap-3">
        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-200 text-amber-700 dark:bg-amber-300/15 dark:text-amber-200"><Bookmark className="h-5 w-5" /></span>
        <div><h2 className="text-xl font-black text-gray-900 dark:text-white">{title}</h2><p className="text-sm text-gray-700 dark:text-slate-400">{subtitle ?? `Your personal shelf · ${savedLessons.length} saved`}</p></div>
      </div>
      {savedLessons.length ? (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {savedLessons.map((lesson) => <LessonCard key={lesson.id} {...lesson} userId={userId} moduleId={moduleId} />)}
        </div>
      ) : (
        <div className="rounded-2xl border border-dashed border-gray-300 bg-gray-50/70 px-5 py-7 text-center dark:border-white/15 dark:bg-white/[0.03]">
          <BookmarkCheck className="mx-auto h-6 w-6 text-amber-600 dark:text-amber-300" />
          <p className="mt-2 font-semibold text-gray-800 dark:text-slate-100">Keep your favourite lessons close</p>
          <p className="mt-1 text-base text-gray-700 dark:text-slate-400">Use the Save button on any lesson card to add it to this shelf. Saved lessons sync to your account across devices.</p>
        </div>
      )}
    </section>
  );
}
