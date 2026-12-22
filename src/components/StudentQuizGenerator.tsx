"use client";

import { useState } from "react";
import { Sparkles } from "lucide-react";
import ClassroomQuizPlayer from "@/components/ClassroomQuizPlayer";
import AIGenerationProgress, { useAIGenerationProgress } from "@/components/AIGenerationProgress";
import { QUESTION_FORMATS, QUESTION_FORMAT_LABELS, type QuestionFormat, type QuizQuestion } from "@/lib/quiz-types";

type Props = {
  suggestedTopics?: string[];
};

export default function StudentQuizGenerator({ suggestedTopics = [] }: Props) {
  const [topic, setTopic] = useState(suggestedTopics[0] ?? "");
  const [questionCount, setQuestionCount] = useState(5);
  const [formats, setFormats] = useState<QuestionFormat[]>(["MCQ_SINGLE", "MCQ_MULTI", "FILL_BLANK"]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [generatedQuiz, setGeneratedQuiz] = useState<{ title: string; questions: QuizQuestion[] } | null>(null);
  const genProgress = useAIGenerationProgress(busy);

  function toggleFormat(fmt: QuestionFormat) {
    setFormats((curr) =>
      curr.includes(fmt) ? (curr.length > 1 ? curr.filter((item) => item !== fmt) : curr) : [...curr, fmt],
    );
  }

  async function handleGenerate(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/student/quizzes/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ topic, questionCount, formats }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not generate practice quiz.");
      setGeneratedQuiz({
        title: data.quiz.title,
        questions: data.quiz.questions,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not generate practice quiz.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <form onSubmit={handleGenerate} className="rounded-2xl border border-teal-200 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-slate-800">
        <div className="flex items-center gap-2 text-sm font-black text-navy dark:text-white">
          <Sparkles className="h-4 w-4 text-teal-700 dark:text-teal-300" />
          Generate a practice quiz
        </div>
        <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
          Pick a topic you want to practice and generate a custom quiz.
        </p>

        {suggestedTopics.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {suggestedTopics.map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTopic(t)}
                className={`rounded-full px-3 py-1 text-xs font-bold transition ${
                  topic.toLowerCase() === t.toLowerCase()
                    ? "bg-teal-700 text-white"
                    : "bg-slate-100 text-slate-700 hover:bg-teal-50 dark:bg-white/10 dark:text-slate-200"
                }`}
              >
                {t}
              </button>
            ))}
          </div>
        )}

        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          <label className="block text-xs font-bold text-slate-600 sm:col-span-2 dark:text-slate-300">
            Topic
            <input
              required
              maxLength={100}
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="e.g. Recursion, Data Structures"
              className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-normal text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white"
            />
          </label>
          <label className="block text-xs font-bold text-slate-600 dark:text-slate-300">
            Questions
            <input
              type="number"
              min={1}
              max={20}
              value={questionCount}
              onChange={(e) => setQuestionCount(Math.max(1, Math.min(20, Number(e.target.value) || 5)))}
              className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-normal text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white"
            />
          </label>
        </div>

        <div className="mt-3 flex flex-wrap gap-1.5">
          {QUESTION_FORMATS.map((fmt) => {
            const active = formats.includes(fmt);
            return (
              <button
                key={fmt}
                type="button"
                onClick={() => toggleFormat(fmt)}
                className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold transition ${
                  active
                    ? "border-teal-600 bg-teal-50 text-teal-800 dark:border-teal-300/40 dark:bg-teal-300/15 dark:text-teal-200"
                    : "border-slate-200 text-slate-600 dark:border-white/10 dark:text-slate-400"
                }`}
              >
                {QUESTION_FORMAT_LABELS[fmt]}
              </button>
            );
          })}
        </div>

        {busy && (
          <div className="mt-4">
            <AIGenerationProgress
              title="Generating Practice Quiz…"
              progressPercent={genProgress.progressPercent}
              elapsedSeconds={genProgress.elapsedSeconds}
              progressMessage={genProgress.progressMessage}
            />
          </div>
        )}

        {error && <p className="mt-3 text-xs font-semibold text-red-700 dark:text-red-300">{error}</p>}

        <div className="mt-4 flex justify-end">
          <button
            type="submit"
            disabled={busy || !topic.trim()}
            className="inline-flex items-center gap-2 rounded-xl bg-teal-700 px-4 py-2 text-sm font-bold text-white hover:bg-teal-800 disabled:opacity-50"
          >
            <Sparkles className="h-4 w-4" /> {busy ? "Generating…" : "Generate practice quiz"}
          </button>
        </div>
      </form>

      {generatedQuiz && (
        <ClassroomQuizPlayer
          quizId={`practice-${Date.now()}`}
          title={generatedQuiz.title}
          questions={generatedQuiz.questions}
          practiceMode
          initialOpen
          onClose={() => setGeneratedQuiz(null)}
        />
      )}
    </div>
  );
}
