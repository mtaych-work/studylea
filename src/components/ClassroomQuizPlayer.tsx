// Change history
// - 2026-12-23: Added full-page student preview support with randomized question count/topic selection and no close action when embedded on a preview page.
// - 2026-12-18: Upgraded quiz player to support all 6 question formats, randomized server delivery on start, tutor student-view preview, and student practice mode.
// - 2026-12-17: Added countdown timer and auto-submit when a quiz has an admin-configured time limit.
// - 2026-12-17: Added interactive quiz player for classroom-assigned quizzes.

"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { QUESTION_FORMAT_LABELS, gradeQuizQuestion, isQuestionAnswered, pickAndShuffleQuizQuestions, type QuestionFormat, type QuizQuestion } from "@/lib/quiz-types";
import { extractQuestionCodeParts } from "@/lib/code-display";
import QuestionCodeBlock from "@/components/QuestionCodeBlock";
import QuestionPromptText, { hasInlineTableBlanks } from "@/components/QuestionPromptText";
import QuestionDiagramBlock from "@/components/QuestionDiagramBlock";
import QuestionImageBlock from "@/components/QuestionImageBlock";
import { getMatchPairStyle } from "@/lib/matching-styles";

export type StudentDeliveredQuestion = {
  id: string;
  type: QuestionFormat;
  topic: string;
  prompt: string;
  options?: string[];
  optionImages?: (string | null)[];
  blankCount?: number;
  leftItems?: string[];
  rightOptions?: string[];
  code?: string;
  language?: string;
  diagramSvg?: string;
  diagramCaption?: string;
  imageUrl?: string;
  imageCaption?: string;
  // Optional fields present in previewMode / practiceMode:
  correctAnswer?: number;
  correctAnswers?: number[];
  blanks?: string[];
  pairs?: { left: string; right: string }[];
  expectedAnswer?: string;
  acceptedKeywords?: string[];
  explanation?: string;
};

// Keep backward-compatible export name
export type ClassroomQuizQuestion = StudentDeliveredQuestion | QuizQuestion;

type Props = {
  quizId: string;
  title: string;
  description?: string | null;
  questions: ClassroomQuizQuestion[];
  durationMinutes?: number | null;
  questionCount?: number | null;
  topicCounts?: Record<string, number> | null;
  previewMode?: boolean;
  practiceMode?: boolean;
  initialOpen?: boolean;
  startHref?: string;
  onClose?: () => void;
};

function formatTime(seconds: number) {
  const minutes = Math.floor(seconds / 60);
  const remainder = seconds % 60;
  return `${minutes}:${String(remainder).padStart(2, "0")}`;
}

function normalizeToDelivered(q: ClassroomQuizQuestion, idx: number): StudentDeliveredQuestion {
  const rec = q as QuizQuestion;
  return {
    id: rec.id || `q_${idx}`,
    type: rec.type || "MCQ_SINGLE",
    topic: rec.topic || "General",
    prompt: rec.prompt,
    options: rec.options,
    blankCount: rec.blanks?.length ?? (rec as StudentDeliveredQuestion).blankCount,
    leftItems: rec.pairs?.map((p) => p.left) ?? (rec as StudentDeliveredQuestion).leftItems,
    rightOptions: rec.rightOptions ?? rec.pairs?.map((p) => p.right) ?? (rec as StudentDeliveredQuestion).rightOptions,
    code: rec.code,
    language: rec.language,
    diagramSvg: rec.diagramSvg,
    diagramCaption: rec.diagramCaption,
    imageUrl: rec.imageUrl,
    imageCaption: rec.imageCaption,
    optionImages: rec.optionImages,
    correctAnswer: rec.correctAnswer,
    correctAnswers: rec.correctAnswers,
    blanks: rec.blanks,
    pairs: rec.pairs,
    expectedAnswer: rec.expectedAnswer,
    acceptedKeywords: rec.acceptedKeywords,
    explanation: rec.explanation,
  };
}

export default function ClassroomQuizPlayer({
  quizId,
  title,
  description,
  questions,
  durationMinutes,
  questionCount,
  topicCounts,
  previewMode = false,
  practiceMode = false,
  initialOpen = false,
  startHref,
  onClose,
}: Props) {
  const [open, setOpen] = useState(initialOpen);
  const [loadingQuestions, setLoadingQuestions] = useState(false);
  const [activeQuestions, setActiveQuestions] = useState<StudentDeliveredQuestion[]>(() =>
    questions.map(normalizeToDelivered),
  );
  const [answers, setAnswers] = useState<Record<string, unknown>>({});
  const [selectedLeft, setSelectedLeft] = useState<Record<string, string | null>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<{ score: number; totalQuestions: number } | null>(null);
  const [deadline, setDeadline] = useState<number | null>(null);
  const [remainingSeconds, setRemainingSeconds] = useState<number | null>(null);
  const answersRef = useRef(answers);
  const activeQuestionsRef = useRef(activeQuestions);
  const submittingRef = useRef(false);

  const hasTimeLimit = typeof durationMinutes === "number" && durationMinutes > 0;
  const displayCount = typeof questionCount === "number" && questionCount > 0
    ? Math.min(questionCount, questions.length)
    : questions.length;

  useEffect(() => {
    answersRef.current = answers;
  }, [answers]);

  useEffect(() => {
    activeQuestionsRef.current = activeQuestions;
  }, [activeQuestions]);

  useEffect(() => {
    if (!previewMode && !practiceMode) return;
    if (initialOpen) {
      const randomized = pickAndShuffleQuizQuestions(
        questions as QuizQuestion[],
        questionCount,
        topicCounts,
      );
      setActiveQuestions((randomized.length > 0 ? randomized : questions).map(normalizeToDelivered));
      return;
    }
    setActiveQuestions(questions.map(normalizeToDelivered));
  }, [questions, previewMode, practiceMode, initialOpen, questionCount, topicCounts]);

  useEffect(() => {
    if (!open || previewMode || deadline === null || result) return;
    const tick = () => {
      const remaining = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      setRemainingSeconds(remaining);
      if (remaining <= 0 && !submittingRef.current) {
        void submitPayload(answersRef.current, true);
      }
    };
    tick();
    const interval = setInterval(tick, 500);
    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, previewMode, deadline, result]);

  function startTimer() {
    if (hasTimeLimit && !previewMode) {
      const seconds = (durationMinutes as number) * 60;
      setDeadline(Date.now() + seconds * 1000);
      setRemainingSeconds(seconds);
    } else {
      setDeadline(null);
      setRemainingSeconds(null);
    }
  }

  async function loadRandomizedQuestions() {
    if (previewMode || practiceMode) {
      const randomized = pickAndShuffleQuizQuestions(questions as QuizQuestion[], questionCount, topicCounts);
      setActiveQuestions((randomized.length > 0 ? randomized : questions).map(normalizeToDelivered));
      return true;
    }
    setLoadingQuestions(true);
    setError("");
    try {
      const response = await fetch(`/api/classes/quizzes/${quizId}/attempt`, { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not load quiz questions.");
      const loaded = Array.isArray(data.quiz?.questions) ? data.quiz.questions : [];
      if (loaded.length === 0) throw new Error("This quiz has no active questions.");
      setActiveQuestions(loaded.map(normalizeToDelivered));
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load quiz questions.");
      return false;
    } finally {
      setLoadingQuestions(false);
    }
  }

  function allAnswered(currentQuestions: StudentDeliveredQuestion[], answerMap: Record<string, unknown>) {
    return currentQuestions.every((q) => isQuestionAnswered(q as QuizQuestion, answerMap[q.id]));
  }

  async function submitPayload(answersToSubmit: Record<string, unknown>, timedOut: boolean) {
    const currentQuestions = activeQuestionsRef.current;
    if (submittingRef.current) return;
    if (!timedOut && !allAnswered(currentQuestions, answersToSubmit)) {
      setError("Answer every question before submitting.");
      return;
    }

    if (previewMode || practiceMode) {
      const score = currentQuestions.reduce(
        (total, q) => total + (gradeQuizQuestion(q as QuizQuestion, answersToSubmit[q.id]) ? 1 : 0),
        0,
      );
      setResult({ score, totalQuestions: currentQuestions.length });
      setDeadline(null);
      return;
    }

    submittingRef.current = true;
    setBusy(true);
    setError("");
    try {
      const optionOrders: Record<string, string[]> = {};
      for (const q of currentQuestions) {
        if (q.options) optionOrders[q.id] = q.options;
      }

      const response = await fetch(`/api/classes/quizzes/${quizId}/attempt`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          answers: answersToSubmit,
          questionIds: currentQuestions.map((q) => q.id),
          optionOrders,
          timedOut,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not submit quiz.");
      setResult(data.attempt);
      setDeadline(null);
      if (timedOut && !allAnswered(currentQuestions, answersToSubmit)) {
        setError("Time is up. Unanswered questions were marked as incorrect.");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not submit quiz.");
    } finally {
      submittingRef.current = false;
      setBusy(false);
    }
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    await submitPayload(answers, false);
  }

  async function openQuiz() {
    setOpen(true);
    setError("");
    setAnswers({});
    setSelectedLeft({});
    setResult(null);
    const ok = await loadRandomizedQuestions();
    if (ok) startTimer();
  }

  async function retry() {
    setAnswers({});
    setSelectedLeft({});
    setResult(null);
    setError("");
    submittingRef.current = false;
    const ok = await loadRandomizedQuestions();
    if (ok) startTimer();
  }

  function closeQuiz() {
    setOpen(false);
    setResult(null);
    setAnswers({});
    setSelectedLeft({});
    setDeadline(null);
    setRemainingSeconds(null);
    setError("");
    onClose?.();
  }

  function toggleMultiOption(questionId: string, optionIndex: number) {
    const current = Array.isArray(answers[questionId]) ? (answers[questionId] as number[]) : [];
    const next = current.includes(optionIndex)
      ? current.filter((idx) => idx !== optionIndex)
      : [...current, optionIndex].sort((a, b) => a - b);
    setAnswers({ ...answers, [questionId]: next });
  }

  function updateBlank(questionId: string, blankIdx: number, blankCount: number, value: string) {
    const current = Array.isArray(answers[questionId])
      ? [...(answers[questionId] as string[])]
      : Array.from({ length: blankCount }, () => "");
    while (current.length < blankCount) current.push("");
    current[blankIdx] = value;
    setAnswers({ ...answers, [questionId]: current });
  }

  function pairLeftToRight(questionId: string, leftItem: string, rightItem: string) {
    const current = (answers[questionId] && typeof answers[questionId] === "object" && !Array.isArray(answers[questionId]))
      ? { ...(answers[questionId] as Record<string, string>) }
      : {};
    current[leftItem] = rightItem;
    setAnswers({ ...answers, [questionId]: current });
    setSelectedLeft({ ...selectedLeft, [questionId]: null });
  }

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-slate-800">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-base font-extrabold text-navy dark:text-white">{title}</h3>
          {description && <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{description}</p>}
          <p className="mt-2 text-xs font-semibold text-slate-500 dark:text-slate-400">
            {displayCount} {displayCount === 1 ? "question" : "questions"}
            {hasTimeLimit ? ` · ${durationMinutes} min limit` : ""}
            {previewMode ? " · Student Preview" : practiceMode ? " · Practice Quiz" : ""}
          </p>
        </div>
        {!open ? (
          startHref && !previewMode && !practiceMode ? (
            <Link href={startHref} className="rounded-xl bg-teal-700 px-4 py-2 text-sm font-bold text-white hover:bg-teal-800">
              Start Quiz
            </Link>
          ) : (
            <button type="button" onClick={() => void openQuiz()} className="rounded-xl bg-teal-700 px-4 py-2 text-sm font-bold text-white hover:bg-teal-800">
              {previewMode ? "Preview quiz" : "Start quiz"}
            </button>
          )
        ) : previewMode && !onClose ? null : (
          <button type="button" onClick={closeQuiz} className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50 dark:border-white/10 dark:text-slate-300 dark:hover:bg-white/5">
            Close
          </button>
        )}
      </div>

      {open && (
        <div className="mt-5 border-t border-slate-100 pt-5 dark:border-white/10">
          {loadingQuestions ? (
            <p className="py-6 text-center text-sm font-semibold text-slate-500 dark:text-slate-300">Preparing randomized questions…</p>
          ) : result ? (
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-5 dark:border-emerald-300/20 dark:bg-emerald-300/10">
              <p className="text-lg font-black text-emerald-900 dark:text-emerald-200">
                Score: {result.score} / {result.totalQuestions}
              </p>
              <p className="mt-1 text-sm text-emerald-800 dark:text-emerald-300">
                {previewMode
                  ? "Preview score calculated (not saved to student records)."
                  : practiceMode
                    ? "Practice quiz completed!"
                    : "Your progress has been recorded."}
              </p>
              {error && <p className="mt-2 text-sm font-semibold text-amber-800 dark:text-amber-200">{error}</p>}
              <div className="mt-4 flex gap-3">
                <button type="button" onClick={() => void retry()} className="rounded-xl bg-teal-700 px-4 py-2 text-sm font-bold text-white hover:bg-teal-800">Try again</button>
                <button type="button" onClick={closeQuiz} className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-bold text-slate-700 dark:border-white/10 dark:text-slate-200">Done</button>
              </div>
            </div>
          ) : (
            <form onSubmit={submit} className="space-y-5">
              {hasTimeLimit && !previewMode && remainingSeconds !== null && (
                <div className={`flex items-center justify-between rounded-xl px-4 py-2.5 text-sm font-bold ${remainingSeconds <= 60 ? "border border-red-200 bg-red-50 text-red-700 dark:border-red-300/20 dark:bg-red-950/40 dark:text-red-200" : "border border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-300/20 dark:bg-amber-300/10 dark:text-amber-200"}`}>
                  <span>Time remaining</span>
                  <span className="font-mono text-base">{formatTime(remainingSeconds)}</span>
                </div>
              )}

              {activeQuestions.map((question, qIndex) => {
                const formatLabel = QUESTION_FORMAT_LABELS[question.type] || question.type;
                return (
                  <fieldset key={question.id} className="overflow-hidden rounded-2xl border border-slate-300 bg-slate-50/70 shadow-sm dark:border-white/15 dark:bg-white/[0.03]">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-teal-800/40 bg-gradient-to-r from-teal-700 to-cyan-700 px-4 py-3 text-white dark:from-teal-600 dark:to-cyan-700">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center rounded-lg bg-white px-2.5 py-1 text-xs font-black tracking-wide text-slate-900 shadow-sm">
                          Question {qIndex + 1}
                        </span>
                        <span className="rounded-full bg-white/20 px-2.5 py-0.5 text-[11px] font-bold text-white ring-1 ring-white/30">
                          {formatLabel}
                        </span>
                        {question.topic && (
                          <span className="rounded-full bg-slate-950/25 px-2.5 py-0.5 text-[11px] font-bold text-white ring-1 ring-white/25">
                            {question.topic}
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="space-y-3 p-4">
                    {(() => {
                      const parts = extractQuestionCodeParts(question.prompt, question.code, question.language);
                      const inlineTable = question.type === "FILL_BLANK" && hasInlineTableBlanks(parts.before);
                      return (
                        <>
                          <legend className="w-full text-sm font-bold text-slate-900 dark:text-white">
                            <QuestionPromptText
                              text={parts.before}
                              renderBlank={
                                inlineTable
                                  ? (bIdx) => {
                                      const currentVal = Array.isArray(answers[question.id])
                                        ? ((answers[question.id] as string[])[bIdx] ?? "")
                                        : "";
                                      return (
                                        <input
                                          type="text"
                                          value={currentVal}
                                          onChange={(e) => updateBlank(question.id, bIdx, question.blankCount ?? 1, e.target.value)}
                                          placeholder={`Blank ${bIdx + 1}`}
                                          aria-label={`Blank ${bIdx + 1}`}
                                          className="w-full min-w-[84px] rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-normal text-slate-900 focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500/20 dark:border-white/15 dark:bg-slate-800 dark:text-white sm:text-sm"
                                        />
                                      );
                                    }
                                  : undefined
                              }
                            />
                          </legend>
                          {parts.code && (
                            <QuestionCodeBlock code={parts.code} language={parts.language} />
                          )}
                          {question.diagramSvg && (
                            <QuestionDiagramBlock svg={question.diagramSvg} caption={question.diagramCaption} />
                          )}
                          {question.imageUrl && (
                            <QuestionImageBlock src={question.imageUrl} caption={question.imageCaption} />
                          )}
                          {parts.after && (
                            <QuestionPromptText
                              text={parts.after}
                              className="text-sm font-semibold text-slate-800 dark:text-slate-200"
                            />
                          )}
                        </>
                      );
                    })()}

                    {(question.type === "MCQ_SINGLE" || (question.type === "CODE_REVIEW" && question.options)) && question.options && (
                      <div className="space-y-2">
                        {question.options.map((option, oIndex) => {
                          const optImg = question.optionImages?.[oIndex] ?? null;
                          return (
                            <label key={oIndex} className="flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-700 hover:border-teal-400 dark:border-white/10 dark:bg-slate-900 dark:text-slate-200">
                              <input
                                type="radio"
                                name={`quiz-${quizId}-${question.id}`}
                                checked={answers[question.id] === oIndex}
                                onChange={() => setAnswers({ ...answers, [question.id]: oIndex })}
                                className="mt-0.5 h-4 w-4 shrink-0 accent-teal-700"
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

                    {question.type === "MCQ_MULTI" && question.options && (
                      <div className="space-y-2">
                        <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Select all that apply:</p>
                        {question.options.map((option, oIndex) => {
                          const selected = Array.isArray(answers[question.id]) && (answers[question.id] as number[]).includes(oIndex);
                          const optImg = question.optionImages?.[oIndex] ?? null;
                          return (
                            <label key={oIndex} className="flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-700 hover:border-teal-400 dark:border-white/10 dark:bg-slate-900 dark:text-slate-200">
                              <input
                                type="checkbox"
                                checked={selected}
                                onChange={() => toggleMultiOption(question.id, oIndex)}
                                className="mt-0.5 h-4 w-4 shrink-0 rounded accent-teal-700"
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

                    {question.type === "FILL_BLANK" &&
                      !hasInlineTableBlanks(
                        extractQuestionCodeParts(question.prompt, question.code, question.language).before,
                      ) && (
                      <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                        {Array.from({ length: question.blankCount ?? 1 }).map((_, bIdx) => {
                          const currentVal = Array.isArray(answers[question.id]) ? ((answers[question.id] as string[])[bIdx] ?? "") : "";
                          return (
                            <label key={bIdx} className="block text-xs font-bold text-slate-600 dark:text-slate-300">
                              Blank {bIdx + 1}
                              <input
                                type="text"
                                value={currentVal}
                                onChange={(e) => updateBlank(question.id, bIdx, question.blankCount ?? 1, e.target.value)}
                                placeholder={`Answer for blank ${bIdx + 1}`}
                                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-normal text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white"
                              />
                            </label>
                          );
                        })}
                      </div>
                    )}

                    {question.type === "MATCHING" && question.leftItems && question.rightOptions && (() => {
                      const pairsMap = (
                        answers[question.id] && typeof answers[question.id] === "object"
                          ? answers[question.id]
                          : {}
                      ) as Record<string, string>;
                      const leftIndexByItem = new Map(question.leftItems.map((item, idx) => [item, idx]));
                      const pairedLeftForRight = new Map<string, string>();
                      for (const [leftKey, rightVal] of Object.entries(pairsMap)) {
                        if (rightVal) pairedLeftForRight.set(rightVal, leftKey);
                      }
                      const activeLeft = selectedLeft[question.id];
                      return (
                        <div className="space-y-3">
                          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                            Click an item on the left pane, then click its matching item on the right pane:
                          </p>
                          <div className="grid gap-3 md:grid-cols-2">
                            <div className="space-y-2">
                              <p className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">Left Pane</p>
                              {question.leftItems.map((leftItem, lIdx) => {
                                const currentPair = pairsMap[leftItem];
                                const isSelected = activeLeft === leftItem;
                                const pairStyle = currentPair ? getMatchPairStyle(lIdx) : null;
                                return (
                                  <button
                                    key={leftItem}
                                    type="button"
                                    onClick={() => setSelectedLeft({ ...selectedLeft, [question.id]: isSelected ? null : leftItem })}
                                    className={`flex w-full items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left text-sm transition ${
                                      isSelected
                                        ? "border-teal-600 bg-teal-50 font-bold text-teal-900 ring-2 ring-teal-500/40 dark:border-teal-400 dark:bg-teal-400/15 dark:text-teal-100"
                                        : pairStyle
                                          ? `${pairStyle.card} font-semibold`
                                          : "border-slate-200 bg-white text-slate-800 hover:border-teal-400 dark:border-white/10 dark:bg-slate-900 dark:text-slate-200"
                                    }`}
                                  >
                                    <span className="flex min-w-0 items-center gap-2">
                                      {pairStyle && (
                                        <span className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-black ${pairStyle.badge}`}>
                                          {lIdx + 1}
                                        </span>
                                      )}
                                      <span className="truncate">{leftItem}</span>
                                    </span>
                                    {currentPair && pairStyle && (
                                      <span className={`shrink-0 rounded-lg px-2 py-0.5 text-xs font-bold ${pairStyle.badge}`}>
                                        → {currentPair}
                                      </span>
                                    )}
                                  </button>
                                );
                              })}
                            </div>
                            <div className="space-y-2">
                              <p className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">Right Pane</p>
                              {question.rightOptions.map((rightItem) => {
                                const matchedLeft = pairedLeftForRight.get(rightItem);
                                const matchedLeftIdx = matchedLeft !== undefined ? leftIndexByItem.get(matchedLeft) : undefined;
                                const pairStyle = matchedLeftIdx !== undefined ? getMatchPairStyle(matchedLeftIdx) : null;
                                return (
                                  <button
                                    key={rightItem}
                                    type="button"
                                    disabled={!activeLeft}
                                    onClick={() => activeLeft && pairLeftToRight(question.id, activeLeft, rightItem)}
                                    className={`flex w-full items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left text-sm transition ${
                                      pairStyle
                                        ? `${pairStyle.card} font-semibold ${activeLeft ? "hover:brightness-95 dark:hover:brightness-110" : "cursor-default"}`
                                        : activeLeft
                                          ? "border-sky-300 bg-white text-slate-800 hover:border-teal-500 hover:bg-teal-50 dark:border-white/15 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-teal-400/10"
                                          : "cursor-default border-slate-200 bg-slate-100/70 text-slate-600 dark:border-white/10 dark:bg-slate-900/50 dark:text-slate-400"
                                    }`}
                                  >
                                    <span className="truncate">{rightItem}</span>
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

                    {(question.type === "SHORT_ANSWER" || (question.type === "CODE_REVIEW" && !question.options)) && (
                      <textarea
                        rows={2}
                        value={typeof answers[question.id] === "string" ? (answers[question.id] as string) : ""}
                        onChange={(e) => setAnswers({ ...answers, [question.id]: e.target.value })}
                        placeholder="Type your answer…"
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white"
                      />
                    )}
                    </div>
                  </fieldset>
                );
              })}

              {error && <p className="text-sm font-semibold text-red-700 dark:text-red-300">{error}</p>}
              <div className={`flex flex-wrap items-center gap-3 ${previewMode ? "justify-end" : ""}`}>
                {!previewMode && (
                  <button type="submit" disabled={busy} className="rounded-xl bg-navy px-5 py-2.5 text-sm font-bold text-white hover:bg-teal-800 disabled:opacity-50">
                    {busy ? "Submitting…" : "Submit quiz"}
                  </button>
                )}
                {onClose && (
                  <button
                    type="button"
                    onClick={closeQuiz}
                    className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-bold text-slate-700 hover:bg-slate-100 dark:border-white/15 dark:bg-white/10 dark:text-slate-100 dark:hover:bg-white/20"
                  >
                    Close preview
                  </button>
                )}
              </div>
            </form>
          )}
        </div>
      )}
    </div>
  );
}
