// Change history
// - 2026-12-17: Added interactive quiz player for classroom-assigned quizzes.

"use client";

import { useState } from "react";

export type ClassroomQuizQuestion = { prompt: string; options: string[]; correctAnswer: number };

type Props = {
  quizId: string;
  title: string;
  description?: string | null;
  questions: ClassroomQuizQuestion[];
};

export default function ClassroomQuizPlayer({ quizId, title, description, questions }: Props) {
  const [open, setOpen] = useState(false);
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<{ score: number; totalQuestions: number } | null>(null);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!questions.every((_, index) => typeof answers[index] === "number")) {
      setError("Answer every question before submitting.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`/api/classes/quizzes/${quizId}/attempt`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ answers }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not submit quiz.");
      setResult(data.attempt);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not submit quiz.");
    } finally {
      setBusy(false);
    }
  }

  function retry() {
    setAnswers({});
    setResult(null);
    setError("");
  }

  return (
    <article className="rounded-2xl border border-slate-200 p-4 dark:border-white/10">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h4 className="font-bold text-navy dark:text-white">{title}</h4>
          {description && <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{description}</p>}
          <p className="mt-1 text-xs font-semibold text-slate-500 dark:text-slate-400">{questions.length} {questions.length === 1 ? "question" : "questions"}</p>
        </div>
        {!open && <button type="button" onClick={() => setOpen(true)} className="rounded-xl bg-teal-700 px-4 py-2 text-sm font-bold text-white hover:bg-teal-800">Start quiz</button>}
      </div>

      {open && (
        <form onSubmit={submit} className="mt-4 border-t border-slate-100 pt-4 dark:border-white/10">
          {questions.length === 0 ? <p className="text-sm text-slate-500">This quiz has no questions yet.</p> : (
            <ol className="space-y-4">
              {questions.map((question, questionIndex) => (
                <li key={questionIndex}>
                  <p className="text-sm font-bold text-slate-900 dark:text-white">{questionIndex + 1}. {question.prompt}</p>
                  <div className="mt-2 space-y-1.5">
                    {question.options.map((option, optionIndex) => (
                      <label key={optionIndex} className="flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 dark:border-white/10 dark:text-slate-200">
                        <input
                          type="radio"
                          name={`${quizId}-q-${questionIndex}`}
                          checked={answers[questionIndex] === optionIndex}
                          onChange={() => setAnswers((current) => ({ ...current, [questionIndex]: optionIndex }))}
                          disabled={Boolean(result)}
                          className="h-4 w-4 text-teal-700"
                        />
                        {option}
                      </label>
                    ))}
                  </div>
                </li>
              ))}
            </ol>
          )}

          {error && <p className="mt-3 rounded-xl bg-red-50 p-3 text-sm font-semibold text-red-700">{error}</p>}
          {result && (
            <div className="mt-4 rounded-xl border border-teal-200 bg-teal-50 p-4">
              <p className="font-bold text-teal-900">Your score: {result.score} / {result.totalQuestions}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button type="button" onClick={retry} className="rounded-lg border border-teal-300 px-3 py-1.5 text-xs font-bold text-teal-900 hover:bg-white">Try again</button>
                <button type="button" onClick={() => { setOpen(false); setResult(null); setAnswers({}); setError(""); }} className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-white">Close</button>
              </div>
            </div>
          )}
          {!result && questions.length > 0 && (
            <div className="mt-4 flex flex-wrap gap-2">
              <button type="submit" disabled={busy} className="rounded-xl bg-navy px-4 py-2 text-sm font-bold text-white disabled:opacity-50">{busy ? "Submitting…" : "Submit answers"}</button>
              <button type="button" onClick={() => setOpen(false)} className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-bold text-slate-700">Cancel</button>
            </div>
          )}
        </form>
      )}
    </article>
  );
}
