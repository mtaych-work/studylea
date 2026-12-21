"use client";

import { useState } from "react";
import Link from "next/link";
import { CheckCircle2, Clock, RotateCcw, XCircle } from "lucide-react";
import { QUESTION_FORMAT_LABELS, type QuizAttemptDetails } from "@/lib/quiz-types";
import QuestionDiagramBlock from "@/components/QuestionDiagramBlock";
import QuestionImageBlock from "@/components/QuestionImageBlock";
import QuestionPromptText from "@/components/QuestionPromptText";

type Props = {
  classroomId: string;
  quizId?: string;
  quizTitle: string;
  score: number;
  totalQuestions: number;
  completedAt?: string | Date | null;
  details?: QuizAttemptDetails | null;
  onRetake?: () => void;
};

function formatElapsed(seconds: number) {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return mins > 0 ? `${mins}m ${secs}s` : `${secs}s`;
}

export default function QuizResultReport({
  classroomId,
  quizId,
  quizTitle,
  score,
  totalQuestions,
  completedAt,
  details,
  onRetake,
}: Props) {
  const [filter, setFilter] = useState<"ALL" | "CORRECT" | "WRONG">("ALL");
  const results = details?.questionResults ?? [];
  const correctCount = results.length > 0 ? results.filter((r) => r.isCorrect).length : score;
  const wrongCount = results.length > 0 ? results.length - correctCount : Math.max(0, totalQuestions - score);
  const percent = totalQuestions > 0 ? Math.round((score / totalQuestions) * 100) : 0;

  const filtered = results.filter((item) => {
    if (filter === "CORRECT") return item.isCorrect;
    if (filter === "WRONG") return !item.isCorrect;
    return true;
  });

  return (
    <div className="space-y-6">
      <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm dark:border-white/10 dark:bg-slate-800 sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs font-extrabold uppercase tracking-[.16em] text-teal-700 dark:text-teal-300">
              Quiz Result Report
            </p>
            <h1 className="mt-1 text-2xl font-black text-navy dark:text-white sm:text-3xl">{quizTitle}</h1>
            <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
              {completedAt && (
                <span>
                  Submitted {new Date(completedAt).toLocaleString()}
                </span>
              )}
              {typeof details?.elapsedSeconds === "number" && (
                <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 font-bold text-slate-700 dark:bg-white/10 dark:text-slate-200">
                  <Clock className="h-3 w-3" /> Time taken: {formatElapsed(details.elapsedSeconds)}
                  {details.durationMinutes ? ` / ${details.durationMinutes}m` : ""}
                </span>
              )}
              {details?.timedOut && (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 font-bold text-amber-800 dark:bg-amber-400/20 dark:text-amber-200">
                  <Clock className="h-3 w-3" /> Time&apos;s up — auto-submitted
                </span>
              )}
            </div>
          </div>

          <div className="rounded-2xl border border-teal-200 bg-teal-50 px-5 py-3 text-right dark:border-teal-300/20 dark:bg-teal-400/10">
            <p className="text-xs font-bold uppercase tracking-wider text-teal-800 dark:text-teal-200">Final Score</p>
            <p className="text-3xl font-black text-teal-900 dark:text-white">
              {score} / {totalQuestions} <span className="text-lg font-bold text-teal-700 dark:text-teal-300">({percent}%)</span>
            </p>
          </div>
        </div>

        <div className="mt-6 grid gap-3 sm:grid-cols-3">
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-white/10 dark:bg-white/[0.03]">
            <p className="text-xs font-bold text-slate-500 dark:text-slate-400">Total Questions</p>
            <p className="mt-1 text-2xl font-black text-navy dark:text-white">{totalQuestions}</p>
          </div>
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 dark:border-emerald-400/20 dark:bg-emerald-950/30">
            <p className="text-xs font-bold text-emerald-700 dark:text-emerald-300">Correct</p>
            <p className="mt-1 text-2xl font-black text-emerald-800 dark:text-emerald-200">{correctCount}</p>
          </div>
          <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 dark:border-rose-400/20 dark:bg-rose-950/30">
            <p className="text-xs font-bold text-rose-700 dark:text-rose-300">Wrong / Unanswered</p>
            <p className="mt-1 text-2xl font-black text-rose-800 dark:text-rose-200">{wrongCount}</p>
          </div>
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4 dark:border-white/10">
          <div className="flex flex-wrap gap-2">
            <Link
              href={`/classes/${classroomId}/quizzes`}
              className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-white/15 dark:bg-slate-900 dark:text-slate-200"
            >
              Back to Quizzes
            </Link>
            <Link
              href={`/classes/${classroomId}/activity`}
              className="rounded-xl border border-teal-300 bg-teal-50 px-4 py-2 text-xs font-bold text-teal-800 hover:bg-teal-100 dark:border-teal-300/30 dark:bg-teal-400/10 dark:text-teal-200"
            >
              View in My Activity
            </Link>
          </div>
          <div className="flex flex-wrap gap-2">
            {quizId && (
              <Link
                href={`/classes/${classroomId}/quizzes/${quizId}`}
                className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2 text-xs font-bold text-white hover:bg-teal-800"
              >
                <RotateCcw className="h-3.5 w-3.5" /> Return to Quiz Start
              </Link>
            )}
            {onRetake && (
              <button
                type="button"
                onClick={onRetake}
                className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2 text-xs font-bold text-white hover:bg-teal-800"
              >
                <RotateCcw className="h-3.5 w-3.5" /> Retake Quiz
              </button>
            )}
          </div>
        </div>
      </section>

      {results.length > 0 ? (
        <section className="space-y-4 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm dark:border-white/10 dark:bg-slate-800 sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4 dark:border-white/10">
            <h2 className="text-lg font-black text-navy dark:text-white">Question Breakdown</h2>
            <div className="flex flex-wrap gap-2">
              {([
                { key: "ALL", label: `All (${results.length})` },
                { key: "CORRECT", label: `Correct (${correctCount})` },
                { key: "WRONG", label: `Wrong (${wrongCount})` },
              ] as const).map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setFilter(tab.key)}
                  className={`rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                    filter === tab.key
                      ? "bg-teal-700 text-white"
                      : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-white/10 dark:bg-slate-900 dark:text-slate-300"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {filtered.length === 0 ? (
            <p className="rounded-2xl bg-slate-50 p-6 text-center text-sm text-slate-500 dark:bg-white/[0.03] dark:text-slate-400">
              No questions in this filter.
            </p>
          ) : (
            <div className="space-y-4">
              {filtered.map((item) => {
                const qIndex = results.indexOf(item) + 1;
                return (
                  <div
                    key={`${item.questionId}-${qIndex}`}
                    className={`rounded-2xl border p-4 sm:p-5 ${
                      item.isCorrect
                        ? "border-emerald-200 bg-emerald-50/40 dark:border-emerald-400/30 dark:bg-emerald-950/20"
                        : "border-rose-200 bg-rose-50/40 dark:border-rose-400/30 dark:bg-rose-950/20"
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-black text-navy dark:text-white">Question {qIndex}</span>
                        <span className="rounded-full bg-slate-200/80 px-2.5 py-0.5 text-[11px] font-bold text-slate-700 dark:bg-white/10 dark:text-slate-200">
                          {item.topic} · {QUESTION_FORMAT_LABELS[item.type] ?? item.type}
                        </span>
                      </div>
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-extrabold ${
                          item.isCorrect
                            ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-400/20 dark:text-emerald-200"
                            : "bg-rose-100 text-rose-800 dark:bg-rose-400/20 dark:text-rose-200"
                        }`}
                      >
                        {item.isCorrect ? (
                          <><CheckCircle2 className="h-3.5 w-3.5" /> Correct (1/1)</>
                        ) : (
                          <><XCircle className="h-3.5 w-3.5" /> {item.answered ? "Wrong (0/1)" : "Unanswered (0/1)"}</>
                        )}
                      </span>
                    </div>

                    <QuestionPromptText
                      text={item.prompt}
                      className="mt-3 text-sm font-bold text-slate-900 dark:text-white"
                    />
                    {item.code && (
                      <pre className="mt-2 max-w-full overflow-x-auto rounded-xl bg-slate-950 p-3 text-xs text-slate-100">
                        <code>{item.code}</code>
                      </pre>
                    )}
                    {item.diagramSvg && (
                      <div className="mt-2.5">
                        <QuestionDiagramBlock svg={item.diagramSvg} caption={item.diagramCaption} />
                      </div>
                    )}
                    {item.imageUrl && (
                      <div className="mt-2.5">
                        <QuestionImageBlock src={item.imageUrl} caption={item.imageCaption} />
                      </div>
                    )}

                    <div className="mt-3 grid gap-3 sm:grid-cols-2">
                      <div className="rounded-xl border border-slate-200 bg-white p-3 text-xs dark:border-white/10 dark:bg-slate-900">
                        <p className="font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">Your answer</p>
                        <p className={`mt-1 break-words font-semibold ${item.isCorrect ? "text-emerald-700 dark:text-emerald-300" : "text-rose-700 dark:text-rose-300"}`}>
                          {item.studentAnswer || "No answer provided"}
                        </p>
                        {item.studentAnswerImages && item.studentAnswerImages.length > 0 && (
                          <div className="mt-2 flex flex-wrap gap-2">
                            {item.studentAnswerImages.map((src, i) => (
                              <QuestionImageBlock key={i} src={src} compact caption={`Your answer image ${i + 1}`} />
                            ))}
                          </div>
                        )}
                      </div>
                      <div className="rounded-xl border border-emerald-200 bg-white p-3 text-xs dark:border-emerald-400/20 dark:bg-slate-900">
                        <p className="font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">Correct answer</p>
                        <p className="mt-1 break-words font-semibold text-emerald-800 dark:text-emerald-200">
                          {item.correctAnswer || "—"}
                        </p>
                        {item.correctAnswerImages && item.correctAnswerImages.length > 0 && (
                          <div className="mt-2 flex flex-wrap gap-2">
                            {item.correctAnswerImages.map((src, i) => (
                              <QuestionImageBlock key={i} src={src} compact caption={`Correct answer image ${i + 1}`} />
                            ))}
                          </div>
                        )}
                      </div>
                    </div>

                    {item.explanation && (
                      <div className="mt-3 rounded-xl border border-sky-200 bg-sky-50/70 p-3 text-xs text-sky-950 dark:border-sky-400/20 dark:bg-sky-950/30 dark:text-sky-100">
                        <span className="font-bold">Explanation: </span>
                        {item.explanation}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      ) : (
        <section className="rounded-3xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500 dark:border-white/10 dark:bg-slate-800 dark:text-slate-400">
          Detailed question-by-question breakdown is not available for this legacy attempt.
        </section>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-5 py-4 shadow-sm dark:border-white/10 dark:bg-slate-800">
        <div className="flex flex-wrap gap-2">
          <Link
            href={`/classes/${classroomId}/quizzes`}
            className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-white/15 dark:bg-slate-900 dark:text-slate-200"
          >
            Back to Quizzes
          </Link>
          <Link
            href={`/classes/${classroomId}/activity`}
            className="rounded-xl border border-teal-300 bg-teal-50 px-4 py-2 text-xs font-bold text-teal-800 hover:bg-teal-100 dark:border-teal-300/30 dark:bg-teal-400/10 dark:text-teal-200"
          >
            View in My Activity
          </Link>
        </div>
        {quizId && (
          <Link
            href={`/classes/${classroomId}/quizzes/${quizId}`}
            className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2 text-xs font-bold text-white hover:bg-teal-800"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Return to Quiz Start
          </Link>
        )}
      </div>
    </div>
  );
}
