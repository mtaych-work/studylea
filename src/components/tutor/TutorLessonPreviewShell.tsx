"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, MoveHorizontal, Pencil, Printer } from "lucide-react";
import ThemeToggle from "@/components/ThemeToggle";
import LessonReader, { type ReaderLesson } from "@/components/LessonReader";

type Props = {
  lesson: ReaderLesson;
  backLabel: string;
  backHref?: string;
  onBack?: () => void;
  editHref?: string;
};

/**
 * Full-page Student View Preview shell for tutors, with header/footer navigation back to the caller page.
 */
export default function TutorLessonPreviewShell({
  lesson,
  backLabel,
  backHref,
  onBack,
  editHref,
}: Props) {
  const [wideWidth, setWideWidth] = useState(false);

  const backControl = onBack ? (
    <button
      type="button"
      onClick={onBack}
      className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 transition hover:border-teal-400 hover:text-teal-700 dark:border-white/10 dark:bg-slate-800 dark:text-slate-200 dark:hover:text-teal-300"
    >
      <ArrowLeft className="h-4 w-4" /> {backLabel}
    </button>
  ) : (
    <Link
      href={backHref ?? "/tutor/lessons/management"}
      className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 transition hover:border-teal-400 hover:text-teal-700 dark:border-white/10 dark:bg-slate-800 dark:text-slate-200 dark:hover:text-teal-300"
    >
      <ArrowLeft className="h-4 w-4" /> {backLabel}
    </Link>
  );

  return (
    <main className="min-h-screen bg-[#f5f7f2] dark:bg-[#101a1a]">
      <header className="sticky top-0 z-20 border-b border-gray-200 bg-white/85 backdrop-blur-xl dark:border-white/10 dark:bg-[#172625]/90 print:hidden">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            {backControl}
            <span className="hidden rounded-full bg-teal-100 px-3 py-1 text-xs font-extrabold uppercase tracking-wider text-teal-800 sm:inline-block dark:bg-teal-300/15 dark:text-teal-200">
              Student View Preview
            </span>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              title="Print or save this lesson as a PDF"
              className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-white/15 dark:bg-slate-800 dark:text-slate-200"
            >
              <Printer className="h-4 w-4" />
              <span className="hidden sm:inline">Export PDF</span>
            </button>
            <button
              type="button"
              onClick={() => setWideWidth((v) => !v)}
              className={`inline-flex h-10 items-center gap-1.5 rounded-xl border px-3 text-xs font-bold transition ${
                wideWidth
                  ? "border-teal-700 bg-teal-700 text-white"
                  : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50 dark:border-white/15 dark:bg-slate-800 dark:text-slate-200"
              }`}
            >
              <MoveHorizontal className="h-4 w-4" />
              <span className="hidden sm:inline">{wideWidth ? "Standard Width" : "Fit Screen Width"}</span>
            </button>
            {editHref && (
              <Link
                href={editHref}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-teal-300 bg-teal-50 px-3.5 text-xs font-bold text-teal-800 hover:bg-teal-100 dark:border-teal-300/30 dark:bg-teal-300/10 dark:text-teal-200"
              >
                <Pencil className="h-3.5 w-3.5" /> Edit Lesson
              </Link>
            )}
            <ThemeToggle />
          </div>
        </div>
      </header>

      <div className={`mx-auto px-4 py-8 sm:px-6 lg:px-8 transition-all ${wideWidth ? "w-full max-w-none" : "max-w-5xl"}`}>
        <LessonReader lesson={lesson} />

        <div className="mt-8 flex justify-start border-t border-slate-200 pt-6 dark:border-white/10 print:hidden">
          {backControl}
        </div>
      </div>
    </main>
  );
}
