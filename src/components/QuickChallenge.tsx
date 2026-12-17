"use client";

/*
 * Change history
 * - 2026-12-13: Links use lessonUrlKey (not lessonId) so lesson IDs are not shown in the address bar.
 */

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, CheckCircle2, Lightbulb, RotateCw, Sparkles, XCircle } from "lucide-react";

export type QuickChallengeItem = {
  id: string;
  lessonUrlKey: string;
  lessonTitle: string;
  categoryName: string;
  question: string;
  options: string[];
  correctAnswer: number;
};

export default function QuickChallenge({ challenges, onContinue, onDisable, onAnswer }: { challenges: QuickChallengeItem[]; onContinue?: () => void; onDisable?: () => void; onAnswer?: (challenge: QuickChallengeItem, selectedIndex: number) => void }) {
  const [index, setIndex] = useState(0);
  const [answer, setAnswer] = useState<number | null>(null);
  const [checked, setChecked] = useState(false);

  if (!challenges.length) return null;
  const challenge = challenges[index % challenges.length];
  const correct = answer === challenge.correctAnswer;

  function tryAnother() {
    setIndex((current) => (current + 1) % challenges.length);
    setAnswer(null);
    setChecked(false);
  }

  return (
    <section className="mb-8 overflow-hidden rounded-3xl border border-violet-400 bg-gradient-to-br from-violet-100 via-white to-amber-100 shadow-sm dark:border-violet-300/15 dark:from-violet-300/[0.09] dark:via-slate-800 dark:to-amber-300/[0.06]">
      <div className="grid gap-6 p-6 sm:p-8 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center">
        <div>
          <p className="inline-flex items-center gap-2 text-sm font-extrabold uppercase tracking-[.16em] text-violet-900 dark:text-violet-300"><Sparkles className="h-4 w-4" /> Quick brain break · {challenge.categoryName}</p>
          <h2 className="mt-2 text-xl font-black text-gray-900 dark:text-white">{challenge.question}</h2>
          <div className="mt-4 grid gap-2 sm:grid-cols-2">
            {challenge.options.map((option, optionIndex) => {
              const isAnswer = checked && optionIndex === challenge.correctAnswer;
              const isWrong = checked && answer === optionIndex && !correct;
              return (
                <button
                  key={`${challenge.id}-${optionIndex}`}
                  type="button"
                  disabled={checked}
                  onClick={() => setAnswer(optionIndex)}
                  className={`flex min-h-12 items-center gap-3 rounded-xl border px-3 py-2.5 text-left text-sm font-semibold transition disabled:cursor-default ${isAnswer ? "border-emerald-500 bg-emerald-200 text-emerald-900 dark:border-emerald-300/40 dark:bg-emerald-300/10 dark:text-emerald-100" : isWrong ? "border-rose-500 bg-rose-200 text-rose-900 dark:border-rose-300/40 dark:bg-rose-300/10 dark:text-rose-100" : answer === optionIndex ? "border-violet-500 bg-violet-200 text-violet-950 ring-2 ring-violet-500/20 dark:border-violet-300 dark:bg-violet-300/15 dark:text-violet-100" : "border-gray-200 bg-white/80 text-gray-700 hover:border-violet-300 hover:bg-white dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-200 dark:hover:border-violet-300/40"}`}
                >
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-gray-100 text-sm font-extrabold text-gray-600 dark:bg-white/10 dark:text-slate-300">{String.fromCharCode(65 + optionIndex)}</span>
                  <span className="flex-1">{option}</span>
                  {isAnswer && <CheckCircle2 className="h-4 w-4 shrink-0" />}
                  {isWrong && <XCircle className="h-4 w-4 shrink-0" />}
                </button>
              );
            })}
          </div>
          {checked && <p className={`mt-3 text-sm font-semibold ${correct ? "text-emerald-900 dark:text-emerald-300" : "text-rose-900 dark:text-rose-300"}`} role="status">{correct ? "Exactly right!" : "Not quite—here’s the idea to revisit."} From <Link className="underline underline-offset-2" href={`/lessons/${challenge.lessonUrlKey}`}>{challenge.lessonTitle}</Link>.</p>}
        </div>
        <div className="flex flex-wrap items-center gap-2 lg:flex-col lg:items-stretch">
          {!checked ? (
            <button type="button" disabled={answer === null} onClick={() => { setChecked(true); if (answer !== null) onAnswer?.(challenge, answer); }} className="inline-flex items-center justify-center gap-2 rounded-xl bg-violet-700 px-5 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-violet-800 disabled:cursor-not-allowed disabled:opacity-40 dark:bg-violet-300 dark:text-slate-950 dark:hover:bg-violet-200">Check answer<ArrowRight className="h-4 w-4" /></button>
          ) : (
            <Link href={`/lessons/${challenge.lessonUrlKey}`} className="inline-flex items-center justify-center gap-2 rounded-xl bg-violet-700 px-5 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-violet-800 dark:bg-violet-300 dark:text-slate-950 dark:hover:bg-violet-200">Explore the lesson<ArrowRight className="h-4 w-4" /></Link>
          )}
          {onContinue && <button type="button" onClick={onContinue} className="inline-flex items-center justify-center gap-2 rounded-xl border border-gray-200 bg-white/80 px-4 py-3 text-sm font-bold text-gray-700 transition hover:bg-white dark:border-white/10 dark:bg-white/5 dark:text-slate-200 dark:hover:bg-white/10">Continue to the next idea<ArrowRight className="h-4 w-4" /></button>}
          {onDisable && <button type="button" onClick={onDisable} className="rounded-xl px-3 py-2 text-sm font-semibold text-gray-700 dark:text-slate-400 underline underline-offset-4 transition hover:text-gray-800 dark:text-slate-400 dark:hover:text-white">Turn off brain breaks and continue</button>}
          {challenges.length > 1 && <button type="button" onClick={tryAnother} className="inline-flex items-center justify-center gap-2 rounded-xl border border-gray-200 bg-white/80 px-4 py-3 text-sm font-bold text-gray-700 transition hover:bg-white dark:border-white/10 dark:bg-white/5 dark:text-slate-200 dark:hover:bg-white/10"><RotateCw className="h-4 w-4" />Another challenge</button>}
        </div>
      </div>
      <div className="flex items-center gap-2 border-t border-violet-300/70 bg-white/50 px-6 py-3 text-sm text-gray-700 dark:border-white/10 dark:bg-black/10 dark:text-slate-400 sm:px-8"><Lightbulb className="h-3.5 w-3.5 text-amber-600 dark:text-amber-300" />A quick recall helps make a good idea stick.</div>
    </section>
  );
}
