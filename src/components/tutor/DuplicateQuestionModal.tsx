"use client";

import { useEffect } from "react";
import { AlertTriangle, Check, X } from "lucide-react";
import QuestionPromptText from "@/components/QuestionPromptText";
import QuestionCodeBlock from "@/components/QuestionCodeBlock";
import { extractQuestionCodeParts } from "@/lib/code-display";
import { QUESTION_FORMAT_LABELS, type QuizQuestion } from "@/lib/quiz-types";

type Props = {
  existingQuestion: QuizQuestion;
  newQuestion: QuizQuestion;
  matchType: "exact" | "similar";
  score: number;
  busy?: boolean;
  onReplace: () => void;
  onKeepExisting: () => void;
};

function QuestionComparisonCard({
  label,
  tone,
  question,
}: {
  label: string;
  tone: "existing" | "new";
  question: QuizQuestion;
}) {
  const parts = extractQuestionCodeParts(question.prompt, question.code, question.language);
  const headerClass =
    tone === "existing"
      ? "border-amber-700/30 bg-gradient-to-r from-amber-600 to-orange-600 text-white"
      : "border-teal-800/30 bg-gradient-to-r from-teal-700 to-cyan-700 text-white";

  return (
    <div className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-white/15 dark:bg-slate-900">
      <div className={`flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2.5 ${headerClass}`}>
        <span className="text-xs font-black uppercase tracking-wide">{label}</span>
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="rounded-full bg-white/20 px-2 py-0.5 text-[11px] font-bold">
            {QUESTION_FORMAT_LABELS[question.type] || question.type}
          </span>
          {question.topic && (
            <span className="rounded-full bg-slate-950/25 px-2 py-0.5 text-[11px] font-bold">
              {question.topic}
            </span>
          )}
        </div>
      </div>

      <div className="flex-1 space-y-3 p-4 text-sm text-slate-800 dark:text-slate-100">
        <div className="font-semibold">
          <QuestionPromptText text={parts.before} />
        </div>
        {parts.code && <QuestionCodeBlock code={parts.code} language={parts.language} />}
        {parts.after && <QuestionPromptText text={parts.after} />}

        {question.options && question.options.length > 0 && (
          <ul className="space-y-1.5 pt-1">
            {question.options.map((opt, idx) => {
              const isCorrect =
                question.type === "MCQ_MULTI"
                  ? Array.isArray(question.correctAnswers) && question.correctAnswers.includes(idx)
                  : question.correctAnswer === idx;
              return (
                <li
                  key={idx}
                  className={`flex items-start gap-2 rounded-lg border px-2.5 py-1.5 text-xs ${
                    isCorrect
                      ? "border-emerald-300 bg-emerald-50 font-semibold text-emerald-900 dark:border-emerald-400/30 dark:bg-emerald-500/15 dark:text-emerald-200"
                      : "border-slate-200 bg-slate-50 text-slate-700 dark:border-white/10 dark:bg-white/[0.03] dark:text-slate-300"
                  }`}
                >
                  <span className="mt-0.5 shrink-0 font-bold">{isCorrect ? "✓" : "•"}</span>
                  <span className="break-words">{opt}</span>
                </li>
              );
            })}
          </ul>
        )}

        {question.type === "FILL_BLANK" && question.blanks && question.blanks.length > 0 && (
          <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-xs text-emerald-900 dark:border-emerald-400/25 dark:bg-emerald-500/10 dark:text-emerald-200">
            <span className="font-bold">Blanks:</span> {question.blanks.join(" | ")}
          </div>
        )}

        {question.type === "MATCHING" && question.pairs && question.pairs.length > 0 && (
          <ul className="space-y-1 text-xs">
            {question.pairs.map((pair, idx) => (
              <li
                key={idx}
                className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-slate-700 dark:border-white/10 dark:bg-white/[0.03] dark:text-slate-300"
              >
                <span className="font-semibold">{pair.left}</span> → {pair.right}
              </li>
            ))}
          </ul>
        )}

        {question.expectedAnswer && (
          <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-xs text-emerald-900 dark:border-emerald-400/25 dark:bg-emerald-500/10 dark:text-emerald-200">
            <span className="font-bold">Expected answer:</span> {question.expectedAnswer}
          </div>
        )}

        {question.explanation && (
          <p className="border-t border-slate-100 pt-2 text-xs text-slate-500 dark:border-white/10 dark:text-slate-400">
            <span className="font-bold">Explanation:</span> {question.explanation}
          </p>
        )}
      </div>
    </div>
  );
}

export default function DuplicateQuestionModal({
  existingQuestion,
  newQuestion,
  matchType,
  score,
  busy = false,
  onReplace,
  onKeepExisting,
}: Props) {
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape" && !busy) onKeepExisting();
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [busy, onKeepExisting]);

  const pct = Math.round(score * 100);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Duplicate or similar question found"
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) onKeepExisting();
      }}
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/65 p-4"
    >
      <div className="flex max-h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-3xl bg-[#f5f7f2] shadow-2xl dark:bg-slate-950">
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-200 bg-white px-6 py-4 dark:border-white/10 dark:bg-slate-900">
          <div className="flex flex-wrap items-center gap-2.5">
            <AlertTriangle className="h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400" />
            <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
              {matchType === "exact" ? "Existing question found" : "Similar question found"}
            </h2>
            <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-bold text-amber-900 dark:bg-amber-400/20 dark:text-amber-200">
              {matchType === "exact" ? "Exact match" : `${pct}% similar`}
            </span>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={onKeepExisting}
            aria-label="Close and keep existing question"
            className="rounded-lg border border-slate-200 bg-slate-100 p-1.5 text-slate-600 hover:bg-slate-200 disabled:opacity-50 dark:border-white/10 dark:bg-white/10 dark:text-slate-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="overflow-y-auto p-6">
          <p className="mb-4 text-sm text-slate-700 dark:text-slate-300">
            This question already exists or looks very similar to one in the question bank. Compare both below and choose whether to{" "}
            <strong className="text-slate-900 dark:text-white">replace it with the new question</strong> or{" "}
            <strong className="text-slate-900 dark:text-white">keep the existing question</strong>.
          </p>

          <div className="grid gap-4 md:grid-cols-2">
            <QuestionComparisonCard label="Existing question" tone="existing" question={existingQuestion} />
            <QuestionComparisonCard label="New question" tone="new" question={newQuestion} />
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap items-center justify-end gap-3 border-t border-slate-200 bg-white px-6 py-4 dark:border-white/10 dark:bg-slate-900">
          <button
            type="button"
            disabled={busy}
            onClick={onKeepExisting}
            className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-50 dark:border-white/15 dark:bg-white/10 dark:text-slate-100 dark:hover:bg-white/20"
          >
            Keep existing question
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onReplace}
            className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2 text-sm font-bold text-white hover:bg-teal-800 disabled:opacity-50"
          >
            <Check className="h-4 w-4" /> {busy ? "Replacing…" : "Replace with new question"}
          </button>
        </div>
      </div>
    </div>
  );
}
