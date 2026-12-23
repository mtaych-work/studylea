// Change history
// - 2026-12-23: Added a full-page student preview shell for flash card decks instead of modal previews.

"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Clock, Eye, Layers, Pencil } from "lucide-react";
import ThemeToggle from "@/components/ThemeToggle";
import FlashCardPlayer, { type FlashCardDeckOption } from "@/components/FlashCardPlayer";
import {
  readFlashCardPreviewDraft,
  type FlashCardPreviewDraft,
} from "@/lib/flashcard-preview";

type Props = {
  previewId: string;
  fallback: FlashCardPreviewDraft;
  backHref: string;
  backLabel: string;
  editHref?: string;
  editLabel?: string;
};

export default function TutorFlashCardPreviewShell({
  previewId,
  fallback,
  backHref,
  backLabel,
  editHref,
  editLabel = "Edit Flash Cards",
}: Props) {
  const [draft, setDraft] = useState<FlashCardPreviewDraft | null | undefined>(undefined);

  useEffect(() => {
    setDraft(readFlashCardPreviewDraft(previewId));
  }, [previewId]);

  const preview = draft ?? fallback;
  const decks = useMemo<FlashCardDeckOption[]>(
    () => [
      {
        id: `preview-${previewId}`,
        title: preview.title,
        description: preview.description ?? undefined,
        allowedTopics: preview.allowedTopics,
        timeLimitMinutes: preview.timeLimitMinutes,
        questions: preview.questions,
      },
    ],
    [previewId, preview],
  );

  return (
    <main className="min-h-screen bg-[#f5f7f2] dark:bg-[#101a1a]">
      <header className="sticky top-0 z-20 border-b border-gray-200 bg-white/85 backdrop-blur-xl dark:border-white/10 dark:bg-[#172625]/90">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <Link
              href={backHref}
              className="inline-flex shrink-0 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 transition hover:border-teal-400 hover:text-teal-700 dark:border-white/10 dark:bg-slate-800 dark:text-slate-200 dark:hover:text-teal-300"
            >
              <ArrowLeft className="h-4 w-4" /> <span className="hidden sm:inline">{backLabel}</span>
            </Link>
            <span className="hidden items-center gap-1.5 rounded-full bg-teal-100 px-3 py-1 text-xs font-extrabold uppercase tracking-wider text-teal-800 sm:inline-flex dark:bg-teal-300/15 dark:text-teal-200">
              <Eye className="h-3.5 w-3.5" /> Student Preview
            </span>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {editHref && (
              <Link
                href={editHref}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-teal-300 bg-teal-50 px-3.5 text-xs font-bold text-teal-800 hover:bg-teal-100 dark:border-teal-300/30 dark:bg-teal-300/10 dark:text-teal-200"
              >
                <Pencil className="h-3.5 w-3.5" /> {editLabel}
              </Link>
            )}
            <ThemeToggle />
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-700 px-3 py-1 text-xs font-extrabold uppercase tracking-wider text-white dark:bg-teal-300 dark:text-slate-950">
            <Eye className="h-3.5 w-3.5" /> Student Preview
          </span>
          <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
            This preview is not recorded against student progress.
          </span>
        </div>

        {draft === undefined ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm font-semibold text-slate-500 dark:border-white/10 dark:bg-slate-800 dark:text-slate-400">
            Preparing preview…
          </div>
        ) : (
          <>
            <section className="mb-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-slate-800">
              <h1 className="text-2xl font-black tracking-tight text-navy dark:text-white">
                {preview.title}
              </h1>
              {preview.description && (
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                  {preview.description}
                </p>
              )}
              <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-semibold text-slate-500 dark:text-slate-400">
                <span className="inline-flex items-center gap-1">
                  <Layers className="h-3.5 w-3.5" /> {preview.questions.length}{" "}
                  {preview.questions.length === 1 ? "card" : "cards"} · all assigned cards picked randomly each run
                </span>
                <span className="inline-flex items-center gap-1">
                  <Clock className="h-3.5 w-3.5" /> {preview.timeLimitMinutes} min run limit
                </span>
              </p>
            </section>

            <FlashCardPlayer
              decks={decks}
              previewMode
              initialOpen
              backHref={backHref}
              backLabel={backLabel}
            />
          </>
        )}
      </div>
    </main>
  );
}
