"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, CheckCircle2, Clock, Send } from "lucide-react";
import {
  QUESTION_FORMAT_LABELS,
  type QuestionFormat,
} from "@/lib/quiz-types";
import type { StudentDeliveredQuestion } from "@/components/ClassroomQuizPlayer";
import { extractQuestionCodeParts } from "@/lib/code-display";
import QuestionCodeBlock from "@/components/QuestionCodeBlock";
import QuestionPromptText, { hasInlineTableBlanks } from "@/components/QuestionPromptText";
import QuestionDiagramBlock from "@/components/QuestionDiagramBlock";
import QuestionImageBlock from "@/components/QuestionImageBlock";
import { getMatchPairStyle } from "@/lib/matching-styles";

type Props = {
  classroomId: string;
  classroomName: string;
  quizId: string;
  title: string;
  description?: string | null;
  poolSize: number;
  questionCount?: number | null;
  durationMinutes?: number | null;
  topics: string[];
  formats: QuestionFormat[];
  attemptEndpoint?: string;
  reportPathPrefix?: string;
};

type Stage = "instructions" | "setup" | "active";

function formatTime(seconds: number) {
  const minutes = Math.floor(seconds / 60);
  const remainder = seconds % 60;
  return `${minutes}:${String(remainder).padStart(2, "0")}`;
}

function isDeliveredAnswered(question: StudentDeliveredQuestion, answer: unknown): boolean {
  if (question.type === "MCQ_SINGLE" || (question.type === "CODE_REVIEW" && Array.isArray(question.options))) {
    return typeof answer === "number" && Number.isInteger(answer) && answer >= 0;
  }
  if (question.type === "MCQ_MULTI") {
    return Array.isArray(answer) && answer.length > 0;
  }
  if (question.type === "FILL_BLANK") {
    const count = question.blankCount ?? 1;
    return Array.isArray(answer) && answer.length >= count && answer.slice(0, count).every((v) => typeof v === "string" && v.trim().length > 0);
  }
  if (question.type === "MATCHING") {
    const lefts = question.leftItems ?? [];
    if (!answer || typeof answer !== "object" || Array.isArray(answer) || lefts.length === 0) return false;
    const rec = answer as Record<string, unknown>;
    return lefts.every((left) => typeof rec[left] === "string" && rec[left].trim().length > 0);
  }
  return typeof answer === "string" && answer.trim().length > 0;
}

export default function StudentQuizExperience({
  classroomId,
  classroomName,
  quizId,
  title,
  description,
  poolSize,
  questionCount,
  durationMinutes,
  topics,
  formats,
  attemptEndpoint,
  reportPathPrefix,
}: Props) {
  const router = useRouter();
  const effectiveAttemptEndpoint = attemptEndpoint || `/api/classes/quizzes/${quizId}/attempt`;
  const effectiveReportPrefix = reportPathPrefix || `/classes/${classroomId}/activity/quizzes`;
  const effectiveCount = questionCount && questionCount > 0 ? Math.min(questionCount, poolSize) : poolSize;

  const [stage, setStage] = useState<Stage>("instructions");

  const [questions, setQuestions] = useState<StudentDeliveredQuestion[]>([]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<string, unknown>>({});
  const [selectedLeft, setSelectedLeft] = useState<Record<string, string | null>>({});

  const [deadline, setDeadline] = useState<number | null>(null);
  const [remainingSeconds, setRemainingSeconds] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const answersRef = useRef(answers);
  answersRef.current = answers;
  const questionsRef = useRef(questions);
  questionsRef.current = questions;
  const autoSubmittedRef = useRef(false);
  const quizStartedAtRef = useRef<number | null>(null);

  const submitAttempt = useCallback(async (timedOut = false) => {
    autoSubmittedRef.current = true;
    setDeadline(null);
    setRemainingSeconds(null);
    setBusy(true);
    setError("");
    try {
      const optionOrders: Record<string, string[]> = {};
      for (const q of questionsRef.current) {
        if (q.options) optionOrders[q.id] = q.options;
      }

      const elapsedSeconds = quizStartedAtRef.current
        ? Math.max(0, Math.round((Date.now() - quizStartedAtRef.current) / 1000))
        : undefined;

      const response = await fetch(effectiveAttemptEndpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          answers: answersRef.current,
          questionIds: questionsRef.current.map((q) => q.id),
          optionOrders,
          timedOut,
          ...(elapsedSeconds !== undefined ? { elapsedSeconds } : {}),
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || "Could not submit your quiz.");
      }
      router.push(`${effectiveReportPrefix}/${data.attempt.id}`);
      router.refresh();
    } catch (err) {
      autoSubmittedRef.current = false;
      setError(err instanceof Error ? err.message : "Could not submit your quiz.");
    } finally {
      setBusy(false);
    }
  }, [effectiveAttemptEndpoint, effectiveReportPrefix, router]);

  useEffect(() => {
    if (stage !== "active" || !deadline) return;
    const tick = () => {
      const secondsLeft = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      setRemainingSeconds(secondsLeft);
      if (secondsLeft <= 0 && !autoSubmittedRef.current) {
        autoSubmittedRef.current = true;
        void submitAttempt(true);
      }
    };
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [stage, deadline, submitAttempt]);

  async function startQuiz() {
    setBusy(true);
    setError("");
    try {
      const response = await fetch(effectiveAttemptEndpoint, { cache: "no-store" });
      const data = await response.json();
      if (!response.ok || !data.quiz?.questions?.length) {
        throw new Error(data.error || "Could not load quiz questions.");
      }

      setQuestions(data.quiz.questions);
      setCurrentIdx(0);
      setAnswers({});
      setSelectedLeft({});
      autoSubmittedRef.current = false;
      quizStartedAtRef.current = Date.now();

      const mins = data.quiz.durationMinutes ?? durationMinutes;
      if (mins && mins > 0) {
        setDeadline(Date.now() + mins * 60_000);
        setRemainingSeconds(mins * 60);
      } else {
        setDeadline(null);
        setRemainingSeconds(null);
      }

      setStage("active");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not start quiz.");
    } finally {
      setBusy(false);
    }
  }

  const answeredCount = useMemo(
    () => questions.filter((q) => isDeliveredAnswered(q, answers[q.id])).length,
    [questions, answers],
  );

  const currentQuestion = questions[currentIdx];

  function handleConfirmSubmit() {
    const unanswered = questions.length - answeredCount;
    if (unanswered > 0) {
      const ok = window.confirm(
        `You still have ${unanswered} unanswered ${unanswered === 1 ? "question" : "questions"}. Submit quiz anyway?`,
      );
      if (!ok) return;
    }
    void submitAttempt(false);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href={`/classes/${classroomId}/quizzes`}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 hover:text-teal-700 dark:text-slate-300 dark:hover:text-teal-300"
        >
          <ArrowLeft className="h-4 w-4" /> Back to {classroomName} Quizzes
        </Link>
        <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          {title}
        </span>
      </div>

      {error && (
        <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm font-semibold text-red-700 dark:border-red-400/30 dark:bg-red-950/30 dark:text-red-200">
          {error}
        </div>
      )}

      {/* STAGE 1: INSTRUCTIONS */}
      {stage === "instructions" && (
        <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm dark:border-white/10 dark:bg-slate-800 sm:p-8">
          <h1 className="text-2xl font-black text-navy dark:text-white sm:text-3xl">Instructions</h1>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
            {description ? `${description} ` : ""}
            This quiz covers {topics.length > 0 ? topics.join(", ") : "assigned module topics"}.
            Each attempt presents <strong>{effectiveCount}</strong> {effectiveCount === 1 ? "question" : "questions"}
            {poolSize > effectiveCount ? ` drawn at random from a pool of ${poolSize}` : ""}.
          </p>

          <div className="mt-6 space-y-6 text-sm text-slate-700 dark:text-slate-200">
            <div>
              <h2 className="text-base font-black text-navy dark:text-white">Question types</h2>
              <ul className="mt-2 list-disc space-y-1.5 pl-5">
                <li><strong>Single choice:</strong> select one option (radio button).</li>
                <li><strong>Multiple choice (select all that apply):</strong> select every correct option and nothing else. Partial selections are marked wrong.</li>
                <li><strong>Fill in the blanks:</strong> type the value for each blank.</li>
                <li><strong>Matching (left to right):</strong> pair each item on the left with its matching item on the right.</li>
                <li><strong>Short answer:</strong> type one word, number, or expression in the answer box.</li>
                <li><strong>Code review &amp; tracing:</strong> read the code snippet and select or type the expected output.</li>
              </ul>
            </div>

            <div>
              <h2 className="text-base font-black text-navy dark:text-white">How to type answers</h2>
              <ul className="mt-2 list-disc space-y-1.5 pl-5">
                <li>Case and extra spaces do not matter: <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs dark:bg-slate-900">Yes</code>, <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs dark:bg-slate-900">yes</code>, and <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs dark:bg-slate-900">yes </code> are treated the same.</li>
                <li>Separate list values with commas when asked, for example <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs dark:bg-slate-900">2,5,4,1</code>.</li>
                <li>Write powers as <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs dark:bg-slate-900">n^2</code> (or <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs dark:bg-slate-900">n**2</code>). Write logarithms as <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs dark:bg-slate-900">log n</code> or <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs dark:bg-slate-900">log2 n</code>.</li>
                <li>Negative numbers are written with a minus sign, for example <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs dark:bg-slate-900">-1</code>.</li>
              </ul>
            </div>

            <div>
              <h2 className="text-base font-black text-navy dark:text-white">Timer and navigation</h2>
              <ul className="mt-2 list-disc space-y-1.5 pl-5">
                <li>
                  {durationMinutes
                    ? `A ${durationMinutes}-minute countdown timer runs once you start. The timer turns red during the last minute.`
                    : "This quiz has no time limit."}
                </li>
                {durationMinutes && (
                  <li>When the timer reaches <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs dark:bg-slate-900">00:00</code>, your answers are submitted automatically.</li>
                )}
                <li>Use <strong>Previous</strong> and <strong>Next</strong>, or click any question number in the left sidebar navigator. Answers are kept as you move between questions.</li>
                <li>Squares in the navigator turn blue once a question has an answer.</li>
                <li>Click <strong>Submit Quiz</strong> on the final question (or in the sidebar) to finish and view your report.</li>
              </ul>
            </div>

            <div>
              <h2 className="text-base font-black text-navy dark:text-white">Marking</h2>
              <ul className="mt-2 list-disc space-y-1.5 pl-5">
                <li>Each question is worth 1 mark. There are no negative marks.</li>
                <li>A question is correct only if every part of it is correct. Unanswered questions score 0.</li>
                <li>The result report shows your score, each question&apos;s status, your answer, the correct answer, and an explanation — and is saved to <strong>My Activity</strong>.</li>
              </ul>
            </div>
          </div>

          <div className="mt-8 flex justify-end border-t border-slate-200 pt-5 dark:border-white/10">
            <button
              type="button"
              onClick={() => setStage("setup")}
              className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-blue-700"
            >
              Continue to Setup <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </section>
      )}

      {/* STAGE 2: WELCOME / SETUP */}
      {stage === "setup" && (
        <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm dark:border-white/10 dark:bg-slate-800 sm:p-8">
          <h1 className="text-2xl font-black text-navy dark:text-white sm:text-3xl">Welcome</h1>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
            Each attempt presents <strong>{effectiveCount}</strong> {effectiveCount === 1 ? "question" : "questions"} drawn at random from a pool of <strong>{poolSize}</strong>, in a random order.
            {topics.length > 0 && ` Topics include ${topics.join(", ")}.`}
          </p>

          <ul className="mt-4 list-disc space-y-1.5 pl-5 text-sm text-slate-700 dark:text-slate-200">
            {formats.map((fmt) => (
              <li key={fmt}>
                <strong>{QUESTION_FORMAT_LABELS[fmt]}</strong> — 1 mark.
              </li>
            ))}
          </ul>

          <div className="mt-6">
            <h2 className="text-base font-black text-navy dark:text-white">How to answer fill-in-the-blank questions</h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Type only the part the blank asks for. Case and spaces do not matter. Keyboard forms below are accepted:
            </p>
            <div className="mt-3 overflow-hidden rounded-2xl border border-slate-200 dark:border-white/10">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-700 dark:bg-white/[0.04] dark:text-slate-200">
                  <tr>
                    <th className="px-4 py-2.5 font-bold">What you want to write</th>
                    <th className="px-4 py-2.5 font-bold">Type any of these</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-white/10">
                  <tr>
                    <td className="px-4 py-2.5">n² (n to the power of 2)</td>
                    <td className="px-4 py-2.5 font-mono">n^2, n**2, n²</td>
                  </tr>
                  <tr>
                    <td className="px-4 py-2.5">log₂ n (log base 2 of n)</td>
                    <td className="px-4 py-2.5 font-mono">log2 n, log_2 n, log n</td>
                  </tr>
                  <tr>
                    <td className="px-4 py-2.5">c × n (multiplication)</td>
                    <td className="px-4 py-2.5 font-mono">c*n</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          <div className="mt-5 flex flex-wrap items-center justify-between gap-4 border-t border-slate-200 pt-5 dark:border-white/10">
            <div className="text-sm text-slate-700 dark:text-slate-200">
              <span className="font-bold">Time limit: </span>
              <span className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-1 font-bold dark:border-white/15 dark:bg-slate-900">
                {durationMinutes ? `${durationMinutes} minutes` : "No time limit"}
              </span>
              {durationMinutes && (
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  The quiz is submitted automatically when time runs out.
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setStage("instructions")}
                className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-bold text-slate-700 hover:bg-slate-50 dark:border-white/15 dark:bg-slate-900 dark:text-slate-200"
              >
                ← Instructions
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void startQuiz()}
                className="rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-blue-700 disabled:opacity-50"
              >
                {busy ? "Loading quiz…" : "Start Quiz"}
              </button>
            </div>
          </div>
        </section>
      )}

      {/* STAGE 3: ACTIVE QUIZ (SIDEBAR NAVIGATOR + 1 QUESTION PER PAGE + TIMER) */}
      {stage === "active" && currentQuestion && (
        <div className="space-y-4">
          {/* Top Timer & Progress Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-5 py-3.5 shadow-sm dark:border-white/10 dark:bg-slate-800">
            <div>
              <h1 className="text-lg font-black text-navy dark:text-white">{title}</h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Question {currentIdx + 1} of {questions.length} · {answeredCount} answered
              </p>
            </div>
            {remainingSeconds !== null && (
              <div
                className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-black ${
                  remainingSeconds <= 60
                    ? "bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-200"
                    : "bg-amber-100 text-amber-900 dark:bg-amber-400/15 dark:text-amber-200"
                }`}
              >
                <Clock className="h-4 w-4" /> {formatTime(remainingSeconds)}
              </div>
            )}
          </div>

          <div className="grid gap-6 lg:grid-cols-[240px_1fr]">
            {/* Left Sidebar Question Navigator */}
            <aside className="order-2 h-fit min-w-0 space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-white/10 dark:bg-slate-800 lg:order-1">
              <div>
                <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Question Navigator
                </h2>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  {answeredCount} / {questions.length} answered
                </p>
              </div>

              <div className="grid grid-cols-5 gap-2">
                {questions.map((q, idx) => {
                  const isCurrent = idx === currentIdx;
                  const isAnswered = isDeliveredAnswered(q, answers[q.id]);
                  return (
                    <button
                      key={q.id}
                      type="button"
                      onClick={() => setCurrentIdx(idx)}
                      className={`h-9 rounded-lg text-xs font-bold transition ${
                        isAnswered
                          ? "bg-blue-600 text-white hover:bg-blue-700"
                          : "border border-slate-300 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-white/15 dark:bg-slate-900 dark:text-slate-200"
                      } ${isCurrent ? "ring-2 ring-teal-500 ring-offset-2 dark:ring-offset-slate-800" : ""}`}
                    >
                      {idx + 1}
                    </button>
                  );
                })}
              </div>

              <div className="space-y-1.5 border-t border-slate-200 pt-3 text-[11px] text-slate-500 dark:border-white/10 dark:text-slate-400">
                <div className="flex items-center gap-2">
                  <span className="h-3 w-3 rounded bg-blue-600" /> Answered
                </div>
                <div className="flex items-center gap-2">
                  <span className="h-3 w-3 rounded border border-slate-300 bg-slate-50 dark:border-white/20 dark:bg-slate-900" /> Unanswered
                </div>
              </div>

              <button
                type="button"
                disabled={busy}
                onClick={handleConfirmSubmit}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-teal-700 px-3 py-2.5 text-xs font-bold text-white hover:bg-teal-800 disabled:opacity-50"
              >
                <Send className="h-3.5 w-3.5" /> {busy ? "Submitting…" : "Submit Quiz"}
              </button>
            </aside>

            {/* Right Main Single-Question Card */}
            <section className="order-1 flex min-w-0 flex-col justify-between overflow-hidden rounded-3xl border border-slate-200 bg-white p-4 shadow-sm dark:border-white/10 dark:bg-slate-800 sm:p-8 lg:order-2">
              <div className="min-w-0 space-y-5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-black text-navy dark:text-white">
                    Question {currentIdx + 1}
                  </span>
                  <span className="rounded-full bg-teal-100 px-2.5 py-0.5 text-[11px] font-bold text-teal-800 dark:bg-teal-300/15 dark:text-teal-200">
                    {currentQuestion.topic} · {QUESTION_FORMAT_LABELS[currentQuestion.type]}
                  </span>
                </div>

                {(() => {
                  const parts = extractQuestionCodeParts(currentQuestion.prompt, currentQuestion.code, currentQuestion.language);
                  const inlineTable = currentQuestion.type === "FILL_BLANK" && hasInlineTableBlanks(parts.before);
                  return (
                    <>
                      <QuestionPromptText
                        text={parts.before}
                        className="text-base font-bold leading-relaxed text-slate-900 dark:text-white"
                        renderBlank={
                          inlineTable
                            ? (bIdx) => {
                                const currentArr = Array.isArray(answers[currentQuestion.id])
                                  ? (answers[currentQuestion.id] as string[])
                                  : [];
                                return (
                                  <input
                                    type="text"
                                    value={currentArr[bIdx] ?? ""}
                                    onChange={(e) => {
                                      const next = [...currentArr];
                                      next[bIdx] = e.target.value;
                                      setAnswers((curr) => ({ ...curr, [currentQuestion.id]: next }));
                                    }}
                                    placeholder={`Blank ${bIdx + 1}`}
                                    aria-label={`Blank ${bIdx + 1}`}
                                    className="w-full min-w-[84px] rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-normal text-slate-900 focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500/20 dark:border-white/15 dark:bg-slate-800 dark:text-white sm:text-sm"
                                  />
                                );
                              }
                            : undefined
                        }
                      />
                      {parts.code && (
                        <QuestionCodeBlock code={parts.code} language={parts.language} />
                      )}
                      {currentQuestion.diagramSvg && (
                        <QuestionDiagramBlock svg={currentQuestion.diagramSvg} caption={currentQuestion.diagramCaption} />
                      )}
                      {currentQuestion.imageUrl && (
                        <QuestionImageBlock src={currentQuestion.imageUrl} caption={currentQuestion.imageCaption} />
                      )}
                      {parts.after && (
                        <QuestionPromptText
                          text={parts.after}
                          className="text-sm font-semibold leading-relaxed text-slate-800 dark:text-slate-200"
                        />
                      )}
                    </>
                  );
                })()}

                {/* MCQ_SINGLE or option-based CODE_REVIEW */}
                {(currentQuestion.type === "MCQ_SINGLE" || (currentQuestion.type === "CODE_REVIEW" && currentQuestion.options)) && (
                  <div className="space-y-2.5">
                    {(currentQuestion.options ?? []).map((option, optIdx) => {
                      const selected = answers[currentQuestion.id] === optIdx;
                      const optImg = currentQuestion.optionImages?.[optIdx] ?? null;
                      return (
                        <label
                          key={optIdx}
                          className={`flex cursor-pointer items-start gap-3 rounded-xl border px-4 py-3 text-sm transition ${
                            selected
                              ? "border-blue-600 bg-blue-50 font-semibold text-blue-950 dark:border-blue-400 dark:bg-blue-950/30 dark:text-blue-100"
                              : "border-slate-200 hover:bg-slate-50 dark:border-white/10 dark:hover:bg-white/[0.03]"
                          }`}
                        >
                          <input
                            type="radio"
                            name={`q-${currentQuestion.id}`}
                            checked={selected}
                            onChange={() => setAnswers((curr) => ({ ...curr, [currentQuestion.id]: optIdx }))}
                            className="mt-0.5 shrink-0"
                          />
                          <span className="min-w-0 flex-1">
                            <span className="block break-words">{option}</span>
                            {optImg && <QuestionImageBlock src={optImg} caption={option} compact />}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                )}

                {/* MCQ_MULTI */}
                {currentQuestion.type === "MCQ_MULTI" && (
                  <div className="space-y-2.5">
                    <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">Select all that apply:</p>
                    {(currentQuestion.options ?? []).map((option, optIdx) => {
                      const currentArr = Array.isArray(answers[currentQuestion.id])
                        ? (answers[currentQuestion.id] as number[])
                        : [];
                      const checked = currentArr.includes(optIdx);
                      const optImg = currentQuestion.optionImages?.[optIdx] ?? null;
                      return (
                        <label
                          key={optIdx}
                          className={`flex cursor-pointer items-start gap-3 rounded-xl border px-4 py-3 text-sm transition ${
                            checked
                              ? "border-blue-600 bg-blue-50 font-semibold text-blue-950 dark:border-blue-400 dark:bg-blue-950/30 dark:text-blue-100"
                              : "border-slate-200 hover:bg-slate-50 dark:border-white/10 dark:hover:bg-white/[0.03]"
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => {
                              const next = checked
                                ? currentArr.filter((i) => i !== optIdx)
                                : [...currentArr, optIdx];
                              setAnswers((curr) => ({ ...curr, [currentQuestion.id]: next }));
                            }}
                            className="mt-0.5 shrink-0"
                          />
                          <span className="min-w-0 flex-1">
                            <span className="block break-words">{option}</span>
                            {optImg && <QuestionImageBlock src={optImg} caption={option} compact />}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                )}

                {/* FILL_BLANK */}
                {currentQuestion.type === "FILL_BLANK" &&
                  !hasInlineTableBlanks(
                    extractQuestionCodeParts(currentQuestion.prompt, currentQuestion.code, currentQuestion.language).before,
                  ) && (
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    {Array.from({ length: currentQuestion.blankCount ?? 1 }).map((_, bIdx) => {
                      const currentArr = Array.isArray(answers[currentQuestion.id])
                        ? (answers[currentQuestion.id] as string[])
                        : [];
                      return (
                        <label key={bIdx} className="block text-xs font-bold text-slate-600 dark:text-slate-300">
                          Blank #{bIdx + 1}
                          <input
                            value={currentArr[bIdx] ?? ""}
                            onChange={(e) => {
                              const next = [...currentArr];
                              next[bIdx] = e.target.value;
                              setAnswers((curr) => ({ ...curr, [currentQuestion.id]: next }));
                            }}
                            placeholder={`Type answer for blank ${bIdx + 1}`}
                            className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 dark:border-white/15 dark:bg-slate-900 dark:text-white"
                          />
                        </label>
                      );
                    })}
                  </div>
                )}

                {/* MATCHING */}
                {currentQuestion.type === "MATCHING" && (() => {
                  const pairsMap = (
                    answers[currentQuestion.id] && typeof answers[currentQuestion.id] === "object"
                      ? answers[currentQuestion.id]
                      : {}
                  ) as Record<string, string>;
                  const leftItems = currentQuestion.leftItems ?? [];
                  const leftIndexByItem = new Map(leftItems.map((item, idx) => [item, idx]));
                  const pairedLeftForRight = new Map<string, string>();
                  for (const [leftKey, rightVal] of Object.entries(pairsMap)) {
                    if (rightVal) pairedLeftForRight.set(rightVal, leftKey);
                  }
                  const activeLeft = selectedLeft[currentQuestion.id] ?? null;
                  return (
                    <div className="space-y-3">
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Click a left item, then click its matching item on the right.
                      </p>
                      <div className="grid gap-3 sm:grid-cols-2">
                        <div className="space-y-2">
                          {leftItems.map((left, lIdx) => {
                            const matchedRight = pairsMap[left];
                            const isSelected = activeLeft === left;
                            const pairStyle = matchedRight ? getMatchPairStyle(lIdx) : null;
                            return (
                              <button
                                key={left}
                                type="button"
                                onClick={() => setSelectedLeft((curr) => ({ ...curr, [currentQuestion.id]: isSelected ? null : left }))}
                                className={`flex w-full min-w-0 flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-left text-xs font-bold transition ${
                                  isSelected
                                    ? "border-blue-600 bg-blue-50 text-blue-900 ring-2 ring-blue-500/40 dark:border-blue-400 dark:bg-blue-950/30 dark:text-blue-100"
                                    : pairStyle
                                      ? pairStyle.card
                                      : "border-slate-200 bg-white dark:border-white/10 dark:bg-slate-900"
                                }`}
                              >
                                <span className="flex min-w-0 items-center gap-2">
                                  {pairStyle && (
                                    <span className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-black ${pairStyle.badge}`}>
                                      {lIdx + 1}
                                    </span>
                                  )}
                                  <span className="break-words">{left}</span>
                                </span>
                                {matchedRight && pairStyle && (
                                  <span className={`max-w-full break-words rounded-lg px-2 py-0.5 text-[11px] font-bold ${pairStyle.badge}`}>
                                    → {matchedRight}
                                  </span>
                                )}
                              </button>
                            );
                          })}
                        </div>
                        <div className="space-y-2">
                          {(currentQuestion.rightOptions ?? []).map((right) => {
                            const matchedLeft = pairedLeftForRight.get(right);
                            const matchedLeftIdx = matchedLeft !== undefined ? leftIndexByItem.get(matchedLeft) : undefined;
                            const pairStyle = matchedLeftIdx !== undefined ? getMatchPairStyle(matchedLeftIdx) : null;
                            return (
                              <button
                                key={right}
                                type="button"
                                onClick={() => {
                                  const targetLeft = activeLeft ?? leftItems.find((l) => !pairsMap[l]);
                                  if (!targetLeft) return;
                                  const next = { ...pairsMap, [targetLeft]: right };
                                  setAnswers((curr) => ({ ...curr, [currentQuestion.id]: next }));
                                  setSelectedLeft((curr) => ({ ...curr, [currentQuestion.id]: null }));
                                }}
                                className={`flex w-full min-w-0 items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-left text-xs font-semibold transition ${
                                  pairStyle
                                    ? pairStyle.card
                                    : "border-slate-200 bg-white hover:bg-slate-50 dark:border-white/10 dark:bg-slate-900"
                                }`}
                              >
                                <span className="min-w-0 break-words">{right}</span>
                                {pairStyle && matchedLeftIdx !== undefined && (
                                  <span className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-black ${pairStyle.badge}`}>
                                    {matchedLeftIdx + 1}
                                  </span>
                                )}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  );
                })()}

                {/* SHORT_ANSWER or text-based CODE_REVIEW */}
                {(currentQuestion.type === "SHORT_ANSWER" || (currentQuestion.type === "CODE_REVIEW" && !currentQuestion.options)) && (
                  <textarea
                    rows={3}
                    value={typeof answers[currentQuestion.id] === "string" ? (answers[currentQuestion.id] as string) : ""}
                    onChange={(e) => setAnswers((curr) => ({ ...curr, [currentQuestion.id]: e.target.value }))}
                    placeholder="Type your answer here…"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 dark:border-white/15 dark:bg-slate-900 dark:text-white"
                  />
                )}
              </div>

              {/* Previous / Next / Submit Footer */}
              <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-5 dark:border-white/10">
                <button
                  type="button"
                  disabled={currentIdx === 0}
                  onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-40 dark:border-white/15 dark:bg-slate-900 dark:text-slate-200"
                >
                  <ArrowLeft className="h-4 w-4" /> Previous
                </button>

                {currentIdx < questions.length - 1 ? (
                  <button
                    type="button"
                    onClick={() => setCurrentIdx((i) => Math.min(questions.length - 1, i + 1))}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-5 py-2 text-sm font-bold text-white hover:bg-blue-700"
                  >
                    Next <ArrowRight className="h-4 w-4" />
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleConfirmSubmit}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-5 py-2 text-sm font-bold text-white hover:bg-emerald-800 disabled:opacity-50"
                  >
                    <CheckCircle2 className="h-4 w-4" /> {busy ? "Submitting…" : "Submit Quiz"}
                  </button>
                )}
              </div>
            </section>
          </div>
        </div>
      )}

    </div>
  );
}
