// Change history
// - 2026-12-23: Added full-page tutor preview mode that starts immediately, uses all cards randomly, and skips attempt/coin recording and time-limit expiry.
// - 2026-12-23: Applied tutor-configured cards per run and added a countdown time limit that auto-ends the entire flash card run when time expires.
// - 2026-12-23: Removed student topic/shuffle controls so every run randomly picks cards from the tutor-assigned topics and question banks, including on restart.
// - 2026-12-23: Removed the cards-per-run setting from student play; every run uses all assigned cards in random order within the tutor's time limit.
"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock,
  Coins,
  Layers,
  Play,
  RotateCcw,
  SkipForward,
  Square,
  XCircle,
} from "lucide-react";
import {
  QUESTION_FORMAT_LABELS,
  formatQuizQuestionResult,
  gradeQuizQuestion,
  isQuestionAnswered,
  shuffleQuestionOptions,
  type QuizQuestion,
  type StudentQuizAnswer,
} from "@/lib/quiz-types";
import { extractQuestionCodeParts } from "@/lib/code-display";
import QuestionCodeBlock from "@/components/QuestionCodeBlock";
import QuestionPromptText from "@/components/QuestionPromptText";
import QuestionDiagramBlock from "@/components/QuestionDiagramBlock";
import QuestionImageBlock from "@/components/QuestionImageBlock";
import { getMatchPairStyle } from "@/lib/matching-styles";
import { normalizeFlashCardTimeLimitMinutes } from "@/lib/flashcard-config";

export type FlashCardDeckOption = {
  id: string;
  title: string;
  description?: string;
  allowedTopics?: string[];
  cardsPerRun?: number | null;
  timeLimitMinutes?: number;
  questions: QuizQuestion[];
};

type Props = {
  decks: FlashCardDeckOption[];
  classroomId?: string;
  previewMode?: boolean;
  initialOpen?: boolean;
  backHref?: string;
  backLabel?: string;
};

type SessionPhase = "setup" | "active" | "summary";

type FlipFeedback = {
  isCorrect: boolean;
  studentAnswer: string;
  correctAnswer: string;
  explanation?: string;
};

function shuffleCards<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function formatCountdown(totalSeconds: number): string {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

export default function FlashCardPlayer({
  decks,
  classroomId,
  previewMode = false,
  initialOpen = false,
  backHref,
  backLabel,
}: Props) {
  const [phase, setPhase] = useState<SessionPhase>("setup");
  const previewStartedRef = useRef(false);
  const [selectedDeckId, setSelectedDeckId] = useState<string>(decks[0]?.id ?? "");
  const [sessionDeadline, setSessionDeadline] = useState<number | null>(null);
  const [timeRemainingSeconds, setTimeRemainingSeconds] = useState<number | null>(null);
  const [timedOut, setTimedOut] = useState(false);

  const [deck, setDeck] = useState<QuizQuestion[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);
  const [answer, setAnswer] = useState<StudentQuizAnswer | undefined>(undefined);
  const [selectedLeft, setSelectedLeft] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<FlipFeedback | null>(null);
  const [inputError, setInputError] = useState("");

  const [stats, setStats] = useState({ correct: 0, incorrect: 0, skipped: 0 });
  const [sessionCoins, setSessionCoins] = useState(0);
  const [coinFeedback, setCoinFeedback] = useState<{
    coinsEarned: number;
    progressInBatch: number;
    batchSize: number;
    rewardCoins: number;
    alreadyRewardedToday: boolean;
  } | null>(null);

  const selectedDeck = useMemo(
    () => decks.find((d) => d.id === selectedDeckId) ?? decks[0] ?? null,
    [decks, selectedDeckId],
  );

  const deckTimeLimitMinutes = normalizeFlashCardTimeLimitMinutes(
    selectedDeck?.timeLimitMinutes,
  );

  const poolForSelectedDeck = useMemo(() => {
    if (!selectedDeck) return [];
    const allowed = selectedDeck.allowedTopics ?? [];
    if (allowed.length === 0) return selectedDeck.questions;
    const allowedLower = new Set(allowed.map((t) => t.trim().toLowerCase()));
    return selectedDeck.questions.filter((q) =>
      allowedLower.has((q.topic.trim() || "General").toLowerCase()),
    );
  }, [selectedDeck]);

  const availableTopics = useMemo(() => {
    const topics = new Set(poolForSelectedDeck.map((q) => q.topic.trim() || "General"));
    return Array.from(topics).sort((a, b) => a.localeCompare(b));
  }, [poolForSelectedDeck]);

  const resetCardState = useCallback(() => {
    setIsFlipped(false);
    setAnswer(undefined);
    setSelectedLeft(null);
    setFeedback(null);
    setInputError("");
    setCoinFeedback(null);
  }, []);

  useEffect(() => {
    if (phase !== "active" || sessionDeadline === null) return;
    const tick = () => {
      const remaining = Math.max(
        0,
        Math.ceil((sessionDeadline - Date.now()) / 1000),
      );
      setTimeRemainingSeconds(remaining);
      if (remaining <= 0) {
        setPhase("summary");
        setSessionDeadline(null);
        setTimedOut(true);
        resetCardState();
      }
    };
    tick();
    const interval = window.setInterval(tick, 250);
    return () => window.clearInterval(interval);
  }, [phase, sessionDeadline, resetCardState]);

  function startSession() {
    const randomPool = poolForSelectedDeck.map((q) => shuffleQuestionOptions(q));
    const cards = shuffleCards(randomPool);
    if (cards.length === 0) return;
    const limitSeconds = deckTimeLimitMinutes * 60;
    setDeck(cards);
    setCurrentIndex(0);
    setStats({ correct: 0, incorrect: 0, skipped: 0 });
    setSessionCoins(0);
    setTimedOut(false);
    if (previewMode) {
      setSessionDeadline(null);
      setTimeRemainingSeconds(null);
    } else {
      setSessionDeadline(Date.now() + limitSeconds * 1000);
      setTimeRemainingSeconds(limitSeconds);
    }
    resetCardState();
    setPhase("active");
  }

  useEffect(() => {
    if (!previewMode || !initialOpen || previewStartedRef.current) return;
    if (poolForSelectedDeck.length === 0) return;
    previewStartedRef.current = true;
    startSession();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [previewMode, initialOpen, poolForSelectedDeck.length]);

  function endSession(timedOutByLimit = false) {
    setPhase("summary");
    setSessionDeadline(null);
    setTimedOut(timedOutByLimit);
    resetCardState();
  }

  // (s1) End flash cards immediately
  function handleEndSession() {
    endSession(false);
  }

  // (s2) Submit answer and flip card to show correctness + correct answer if wrong
  function handleSubmitAnswer() {
    const current = deck[currentIndex];
    if (!current) return;
    if (!isQuestionAnswered(current, answer)) {
      setInputError("Please enter or select an answer first, or choose Next card to skip.");
      return;
    }
    setInputError("");
    const result = formatQuizQuestionResult(current, answer);
    const isCorrect = gradeQuizQuestion(current, answer);
    setFeedback({
      isCorrect,
      studentAnswer: result.studentAnswer,
      correctAnswer: result.correctAnswer,
      explanation: current.explanation,
    });
    setStats((curr) => ({
      ...curr,
      correct: curr.correct + (isCorrect ? 1 : 0),
      incorrect: curr.incorrect + (isCorrect ? 0 : 1),
    }));
    setIsFlipped(true);

    if (!previewMode && classroomId && selectedDeck?.id) {
      fetch("/api/student/flashcards/attempt", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          classroomId,
          flashCardDeckId: selectedDeck.id,
          questionId: current.id,
          isCorrect,
        }),
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (!data) return;
          const earned = data.coinsEarned ?? 0;
          if (earned > 0) setSessionCoins((c) => c + earned);
          setCoinFeedback({
            coinsEarned: earned,
            progressInBatch: data.progressInBatch ?? 0,
            batchSize: data.batchSize ?? 1,
            rewardCoins: data.rewardCoins ?? 0,
            alreadyRewardedToday: Boolean(data.alreadyRewardedToday),
          });
        })
        .catch(() => {});
    }
  }

  // (s3) Move to next card without showing the answer (if not flipped) or after flipping
  function handleNextCard(countedAsSkip: boolean) {
    if (countedAsSkip) {
      setStats((curr) => ({ ...curr, skipped: curr.skipped + 1 }));
    }
    const nextIdx = currentIndex + 1;
    if (nextIdx >= deck.length) {
      endSession(false);
      return;
    }
    setCurrentIndex(nextIdx);
    resetCardState();
  }

  if (decks.length === 0) {
    return (
      <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-10 text-center shadow-sm dark:border-white/10 dark:bg-slate-800">
        <Layers className="mx-auto mb-3 h-10 w-10 text-slate-400" />
        <h2 className="text-lg font-black text-navy dark:text-white">No flash cards available yet</h2>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Your tutor hasn&apos;t published any active flash cards for this classroom yet.
        </p>
      </div>
    );
  }

  if (phase === "setup") {
    return (
      <section className="mx-auto max-w-2xl space-y-6 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm dark:border-white/10 dark:bg-slate-800 sm:p-8">
        <div>
          <p className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-[.16em] text-teal-700 dark:text-teal-300">
            <Layers className="h-4 w-4" /> Flash Cards
          </p>
          <h2 className="mt-1 text-2xl font-black text-navy dark:text-white">Start a Flash Card Session</h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
            Choose a flash card deck configured by your tutor. Each run randomly picks all cards from the assigned topics and question banks within your tutor&apos;s time limit. You can end the session anytime.
          </p>
        </div>

        <div className="space-y-4">
          <label className="block text-sm font-bold text-slate-700 dark:text-slate-200">
            Flash Card Deck
            <select
              value={selectedDeck?.id ?? ""}
              onChange={(e) => setSelectedDeckId(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-normal text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white"
            >
              {decks.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.title} ({d.questions.length} {d.questions.length === 1 ? "card" : "cards"})
                </option>
              ))}
            </select>
          </label>

          {selectedDeck?.description && (
            <p className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600 dark:border-white/10 dark:bg-slate-900/60 dark:text-slate-300">
              {selectedDeck.description}
            </p>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 dark:border-white/10 dark:bg-slate-900/60">
              <p className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                Run time limit
              </p>
              <p className="mt-1 inline-flex items-center gap-1 text-sm font-bold text-slate-800 dark:text-slate-100">
                <Clock className="h-4 w-4" /> {deckTimeLimitMinutes} {deckTimeLimitMinutes === 1 ? "minute" : "minutes"}
              </p>
              <p className="mt-0.5 text-xs font-semibold text-slate-600 dark:text-slate-300">
                The run ends automatically when time expires.
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 dark:border-white/10 dark:bg-slate-900/60">
              <p className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                Random selection
              </p>
              <p className="mt-1 text-xs font-semibold text-slate-700 dark:text-slate-300">
                Each run randomly picks all {poolForSelectedDeck.length} assigned{" "}
                {poolForSelectedDeck.length === 1 ? "card" : "cards"} across {availableTopics.length}{" "}
                {availableTopics.length === 1 ? "topic" : "topics"}.
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4 dark:border-white/10">
          <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
            {poolForSelectedDeck.length} {poolForSelectedDeck.length === 1 ? "card" : "cards"} assigned
            {" · "}random order each run
          </span>
          <button
            type="button"
            disabled={poolForSelectedDeck.length === 0}
            onClick={() => startSession()}
            className="inline-flex items-center gap-2 rounded-xl bg-teal-700 px-5 py-2.5 text-sm font-bold text-white transition hover:bg-teal-800 disabled:opacity-50 dark:bg-teal-300 dark:text-slate-950"
          >
            <Play className="h-4 w-4" /> Start Flash Cards
          </button>
        </div>
      </section>
    );
  }

  if (phase === "summary") {
    const answered = stats.correct + stats.incorrect;
    const accuracy = answered > 0 ? Math.round((stats.correct / answered) * 100) : null;
    return (
      <section className="mx-auto max-w-xl space-y-6 rounded-3xl border border-teal-300 bg-white p-6 text-center shadow-sm dark:border-teal-400/20 dark:bg-slate-800 sm:p-8">
        <div>
          <p className="text-xs font-extrabold uppercase tracking-[.16em] text-teal-700 dark:text-teal-300">
            {previewMode ? "Preview Complete" : timedOut ? "Time Limit Reached" : "Session Complete"}
          </p>
          <h2 className="mt-1 text-3xl font-black text-navy dark:text-white">
            {selectedDeck?.title || "Flash Cards Ended"}
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
            {previewMode
              ? "Preview complete. Results are not saved to student records."
              : timedOut
                ? `This run ended automatically after the ${deckTimeLimitMinutes}-minute time limit.`
                : "Here is your summary for this session."}
          </p>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          <div className="rounded-2xl bg-emerald-50 p-3 dark:bg-emerald-500/15">
            <p className="text-[11px] font-bold uppercase text-emerald-700 dark:text-emerald-300">Correct</p>
            <p className="mt-1 text-2xl font-black text-emerald-800 dark:text-emerald-100">{stats.correct}</p>
          </div>
          <div className="rounded-2xl bg-rose-50 p-3 dark:bg-rose-500/15">
            <p className="text-[11px] font-bold uppercase text-rose-700 dark:text-rose-300">Incorrect</p>
            <p className="mt-1 text-2xl font-black text-rose-800 dark:text-rose-100">{stats.incorrect}</p>
          </div>
          <div className="rounded-2xl bg-slate-100 p-3 dark:bg-white/10">
            <p className="text-[11px] font-bold uppercase text-slate-600 dark:text-slate-300">Skipped</p>
            <p className="mt-1 text-2xl font-black text-slate-800 dark:text-white">{stats.skipped}</p>
          </div>
          <div className="rounded-2xl bg-sky-50 p-3 dark:bg-sky-500/15">
            <p className="text-[11px] font-bold uppercase text-sky-700 dark:text-sky-300">Accuracy</p>
            <p className="mt-1 text-2xl font-black text-sky-800 dark:text-sky-100">
              {accuracy === null ? "—" : `${accuracy}%`}
            </p>
          </div>
          <div className="col-span-2 rounded-2xl border border-amber-300 bg-amber-50 p-3 dark:border-amber-400/30 dark:bg-amber-400/15 sm:col-span-1">
            <p className="flex items-center justify-center gap-1 text-[11px] font-bold uppercase text-amber-800 dark:text-amber-300">
              <Coins className="h-3.5 w-3.5 text-amber-500 dark:text-amber-300" /> Coins
            </p>
            <p className="mt-1 text-2xl font-black text-amber-900 dark:text-amber-100">+{sessionCoins}</p>
          </div>
        </div>

        <div className="flex flex-wrap justify-center gap-3 pt-2">
          <button
            type="button"
            onClick={() => startSession()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-bold text-slate-700 hover:bg-slate-50 dark:border-white/15 dark:bg-slate-900 dark:text-slate-200"
          >
            <RotateCcw className="h-4 w-4" /> Restart Same Deck
          </button>
          {!previewMode && (
            <button
              type="button"
              onClick={() => setPhase("setup")}
              className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-5 py-2.5 text-sm font-bold text-white hover:bg-teal-800 dark:bg-teal-300 dark:text-slate-950"
            >
              <Layers className="h-4 w-4" /> Choose New Deck
            </button>
          )}
          <Link
            href={previewMode ? (backHref ?? "/tutor/quizzes?section=flashcards") : classroomId ? `/classes/${classroomId}` : "/dashboard"}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-bold text-slate-700 hover:bg-slate-50 dark:border-white/15 dark:bg-slate-900 dark:text-slate-200"
          >
            <ArrowLeft className="h-4 w-4" /> {previewMode ? (backLabel ?? "Back to Flash Cards") : "Return to Dashboard"}
          </Link>
        </div>
      </section>
    );
  }

  const currentCard = deck[currentIndex];
  const parts = extractQuestionCodeParts(
    currentCard.prompt,
    currentCard.code,
    currentCard.language,
  );
  const isLastCard = currentIndex + 1 >= deck.length;

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      {/* Progress & running stats bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-xs font-bold shadow-sm dark:border-white/10 dark:bg-slate-800">
        <div className="flex flex-wrap items-center gap-2">
          {selectedDeck?.title && (
            <span className="rounded-lg bg-teal-100 px-2 py-0.5 text-teal-900 dark:bg-teal-400/20 dark:text-teal-200">
              {selectedDeck.title}
            </span>
          )}
          <span className="text-navy dark:text-white">
            Card {currentIndex + 1} of {deck.length}
          </span>
          {timeRemainingSeconds !== null && (
            <span
              className={`inline-flex items-center gap-1 rounded-lg px-2 py-0.5 ${
                timeRemainingSeconds <= 60
                  ? "bg-red-100 text-red-800 dark:bg-red-400/20 dark:text-red-200"
                  : "bg-amber-100 text-amber-900 dark:bg-amber-400/15 dark:text-amber-100"
              }`}
            >
              <Clock className="h-3.5 w-3.5" /> {formatCountdown(timeRemainingSeconds)} left
            </span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-emerald-700 dark:text-emerald-300">✓ {stats.correct}</span>
          <span className="text-rose-700 dark:text-rose-300">✗ {stats.incorrect}</span>
          <span className="text-slate-500 dark:text-slate-400">↷ {stats.skipped} skipped</span>
        </div>
      </div>

      {/* Flip Card Container */}
      <div className="[perspective:1400px]">
        <div
          className={`relative transition-transform duration-500 [transform-style:preserve-3d] ${
            isFlipped ? "[transform:rotateY(180deg)]" : ""
          }`}
        >
          {/* FRONT FACE */}
          <div
            className={`min-w-0 space-y-4 overflow-hidden rounded-3xl border border-slate-200 bg-white p-4 shadow-md [backface-visibility:hidden] dark:border-white/10 dark:bg-slate-800 sm:p-8 ${
              isFlipped ? "pointer-events-none absolute inset-0 overflow-hidden opacity-0" : ""
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="rounded-full bg-teal-100 px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider text-teal-800 dark:bg-teal-400/15 dark:text-teal-200">
                {currentCard.topic || "General"} · {QUESTION_FORMAT_LABELS[currentCard.type]}
              </span>
              <span className="text-xs font-semibold text-slate-400">Front</span>
            </div>

            <div className="space-y-3">
              <QuestionPromptText
                text={parts.before}
                className="text-lg font-bold leading-relaxed text-slate-900 dark:text-white"
              />
              {parts.code && (
                <QuestionCodeBlock code={parts.code} language={parts.language} />
              )}
              {currentCard.diagramSvg && (
                <QuestionDiagramBlock
                  svg={currentCard.diagramSvg}
                  caption={currentCard.diagramCaption}
                />
              )}
              {currentCard.imageUrl && (
                <QuestionImageBlock
                  src={currentCard.imageUrl}
                  caption={currentCard.imageCaption}
                />
              )}
              {parts.after && (
                <QuestionPromptText
                  text={parts.after}
                  className="text-sm font-semibold leading-relaxed text-slate-800 dark:text-slate-200"
                />
              )}
            </div>

            {/* Answer input by question format */}
            <div className="pt-2">
              {(currentCard.type === "MCQ_SINGLE" ||
                (currentCard.type === "CODE_REVIEW" && currentCard.options)) && (
                <div className="space-y-2">
                  {(currentCard.options ?? []).map((option, oIdx) => {
                    const checked = answer === oIdx;
                    const optImg = currentCard.optionImages?.[oIdx] ?? null;
                    return (
                      <label
                        key={oIdx}
                        className={`flex cursor-pointer items-start gap-3 rounded-xl border px-4 py-2.5 text-sm transition ${
                          checked
                            ? "border-teal-600 bg-teal-50 font-semibold text-teal-950 dark:border-teal-400 dark:bg-teal-400/15 dark:text-teal-100"
                            : "border-slate-200 hover:bg-slate-50 dark:border-white/10 dark:hover:bg-white/[0.03]"
                        }`}
                      >
                        <input
                          type="radio"
                          name={`fc-${currentCard.id}`}
                          checked={checked}
                          onChange={() => {
                            setAnswer(oIdx);
                            setInputError("");
                          }}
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

              {currentCard.type === "MCQ_MULTI" && (
                <div className="space-y-2">
                  <p className="text-xs text-slate-500 dark:text-slate-400">Select all that apply:</p>
                  {(currentCard.options ?? []).map((option, oIdx) => {
                    const arr = Array.isArray(answer) ? (answer as number[]) : [];
                    const checked = arr.includes(oIdx);
                    const optImg = currentCard.optionImages?.[oIdx] ?? null;
                    return (
                      <label
                        key={oIdx}
                        className={`flex cursor-pointer items-start gap-3 rounded-xl border px-4 py-2.5 text-sm transition ${
                          checked
                            ? "border-teal-600 bg-teal-50 font-semibold text-teal-950 dark:border-teal-400 dark:bg-teal-400/15 dark:text-teal-100"
                            : "border-slate-200 hover:bg-slate-50 dark:border-white/10 dark:hover:bg-white/[0.03]"
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => {
                            const next = checked
                              ? arr.filter((i) => i !== oIdx)
                              : [...arr, oIdx].sort((a, b) => a - b);
                            setAnswer(next);
                            setInputError("");
                          }}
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

              {currentCard.type === "FILL_BLANK" && (
                <div className="grid gap-3 sm:grid-cols-2">
                  {(currentCard.blanks ?? [""]).map((_, bIdx) => {
                    const arr = Array.isArray(answer)
                      ? (answer as string[])
                      : Array.from({ length: currentCard.blanks?.length ?? 1 }, () => "");
                    return (
                      <label
                        key={bIdx}
                        className="block text-xs font-bold text-slate-600 dark:text-slate-300"
                      >
                        Blank {bIdx + 1}
                        <input
                          type="text"
                          value={arr[bIdx] ?? ""}
                          onChange={(e) => {
                            const next = [...arr];
                            next[bIdx] = e.target.value;
                            setAnswer(next);
                            setInputError("");
                          }}
                          placeholder={`Answer for blank ${bIdx + 1}`}
                          className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-normal text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white"
                        />
                      </label>
                    );
                  })}
                </div>
              )}

              {currentCard.type === "MATCHING" &&
                (() => {
                  const leftItems = (currentCard.pairs ?? []).map((p) => p.left);
                  const rightOptions =
                    currentCard.rightOptions ?? (currentCard.pairs ?? []).map((p) => p.right);
                  const pairsMap = (
                    answer && typeof answer === "object" && !Array.isArray(answer)
                      ? answer
                      : {}
                  ) as Record<string, string>;
                  const leftIndexByItem = new Map(leftItems.map((item, idx) => [item, idx]));
                  const pairedLeftForRight = new Map<string, string>();
                  for (const [leftKey, rightVal] of Object.entries(pairsMap)) {
                    if (rightVal) pairedLeftForRight.set(rightVal, leftKey);
                  }
                  return (
                    <div className="space-y-2.5">
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Click a left item, then click its matching item on the right.
                      </p>
                      <div className="grid gap-3 sm:grid-cols-2">
                        <div className="space-y-2">
                          {leftItems.map((left, lIdx) => {
                            const matchedRight = pairsMap[left];
                            const isSelected = selectedLeft === left;
                            const pairStyle = matchedRight ? getMatchPairStyle(lIdx) : null;
                            return (
                              <button
                                key={left}
                                type="button"
                                onClick={() => setSelectedLeft(isSelected ? null : left)}
                                className={`flex w-full items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left text-xs font-bold transition ${
                                  isSelected
                                    ? "border-blue-600 bg-blue-50 text-blue-900 ring-2 ring-blue-500/40 dark:border-blue-400 dark:bg-blue-950/30 dark:text-blue-100"
                                    : pairStyle
                                      ? pairStyle.card
                                      : "border-slate-200 bg-white dark:border-white/10 dark:bg-slate-900"
                                }`}
                              >
                                <span className="flex min-w-0 items-center gap-2">
                                  {pairStyle && (
                                    <span
                                      className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-black ${pairStyle.badge}`}
                                    >
                                      {lIdx + 1}
                                    </span>
                                  )}
                                  <span className="break-words">{left}</span>
                                </span>
                                {matchedRight && pairStyle && (
                                  <span
                                    className={`max-w-full break-words rounded-lg px-2 py-0.5 text-[11px] font-bold ${pairStyle.badge}`}
                                  >
                                    → {matchedRight}
                                  </span>
                                )}
                              </button>
                            );
                          })}
                        </div>
                        <div className="space-y-2">
                          {rightOptions.map((right) => {
                            const matchedLeft = pairedLeftForRight.get(right);
                            const matchedLeftIdx =
                              matchedLeft !== undefined
                                ? leftIndexByItem.get(matchedLeft)
                                : undefined;
                            const pairStyle =
                              matchedLeftIdx !== undefined
                                ? getMatchPairStyle(matchedLeftIdx)
                                : null;
                            return (
                              <button
                                key={right}
                                type="button"
                                onClick={() => {
                                  const targetLeft =
                                    selectedLeft ?? leftItems.find((l) => !pairsMap[l]);
                                  if (!targetLeft) return;
                                  setAnswer({ ...pairsMap, [targetLeft]: right });
                                  setSelectedLeft(null);
                                  setInputError("");
                                }}
                                className={`flex w-full min-w-0 items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left text-xs font-semibold transition ${
                                  pairStyle
                                    ? pairStyle.card
                                    : "border-slate-200 bg-white hover:bg-slate-50 dark:border-white/10 dark:bg-slate-900"
                                }`}
                              >
                                <span className="min-w-0 break-words">{right}</span>
                                {pairStyle && matchedLeftIdx !== undefined && (
                                  <span
                                    className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-black ${pairStyle.badge}`}
                                  >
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

              {(currentCard.type === "SHORT_ANSWER" ||
                (currentCard.type === "CODE_REVIEW" && !currentCard.options)) && (
                <textarea
                  rows={3}
                  value={typeof answer === "string" ? answer : ""}
                  onChange={(e) => {
                    setAnswer(e.target.value);
                    setInputError("");
                  }}
                  placeholder="Type your answer here…"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 dark:border-white/15 dark:bg-slate-900 dark:text-white"
                />
              )}
            </div>

            {inputError && (
              <p className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900 dark:border-amber-400/30 dark:bg-amber-400/10 dark:text-amber-100">
                {inputError}
              </p>
            )}

            {/* 3 required actions: (s1) End, (s2) Submit answer to flip, (s3) Next card without showing answer */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-4 dark:border-white/10">
              <button
                type="button"
                onClick={handleEndSession}
                className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 px-3.5 py-2 text-xs font-bold text-red-700 hover:bg-red-50 dark:border-red-400/30 dark:text-red-300 dark:hover:bg-red-400/10"
              >
                <Square className="h-3.5 w-3.5" /> End flash cards
              </button>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleNextCard(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-white/15 dark:bg-slate-900 dark:text-slate-200"
                >
                  <SkipForward className="h-3.5 w-3.5" /> Next card
                </button>
                <button
                  type="button"
                  onClick={handleSubmitAnswer}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2 text-xs font-bold text-white hover:bg-teal-800 dark:bg-teal-300 dark:text-slate-950"
                >
                  Check &amp; flip <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>

          {/* BACK FACE (flipped result) */}
          <div
            className={`space-y-5 rounded-3xl border-2 p-6 shadow-md [backface-visibility:hidden] [transform:rotateY(180deg)] sm:p-8 ${
              feedback?.isCorrect
                ? "border-emerald-400 bg-emerald-50 dark:border-emerald-400/50 dark:bg-emerald-950/40"
                : "border-rose-400 bg-rose-50 dark:border-rose-400/50 dark:bg-rose-950/40"
            } ${!isFlipped ? "pointer-events-none absolute inset-0 overflow-hidden opacity-0" : ""}`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {feedback?.isCorrect ? (
                  <CheckCircle2 className="h-7 w-7 text-emerald-600 dark:text-emerald-300" />
                ) : (
                  <XCircle className="h-7 w-7 text-rose-600 dark:text-rose-300" />
                )}
                <h3
                  className={`text-2xl font-black ${
                    feedback?.isCorrect
                      ? "text-emerald-900 dark:text-emerald-100"
                      : "text-rose-900 dark:text-rose-100"
                  }`}
                >
                  {feedback?.isCorrect ? "Correct!" : "Incorrect"}
                </h3>
              </div>
              <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">Back</span>
            </div>

            <div className="space-y-3 text-sm">
              <div className="rounded-2xl bg-white/80 p-4 dark:bg-slate-900/60">
                <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  Your answer
                </p>
                <p className="mt-1 font-semibold text-slate-900 dark:text-white">
                  {feedback?.studentAnswer || "—"}
                </p>
              </div>

              {!feedback?.isCorrect && (
                <div className="rounded-2xl border border-emerald-300 bg-white p-4 dark:border-emerald-400/30 dark:bg-slate-900/80">
                  <p className="text-[11px] font-bold uppercase tracking-wide text-emerald-700 dark:text-emerald-300">
                    Correct answer
                  </p>
                  <p className="mt-1 font-bold text-slate-900 dark:text-white">
                    {feedback?.correctAnswer || "—"}
                  </p>
                </div>
              )}

              {feedback?.explanation && (
                <div className="rounded-2xl bg-white/70 p-4 text-xs leading-relaxed text-slate-700 dark:bg-slate-900/50 dark:text-slate-300">
                  <p className="mb-1 font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    Explanation
                  </p>
                  <p>{feedback.explanation}</p>
                </div>
              )}

              {coinFeedback && (
                <div className={`rounded-2xl px-4 py-2.5 text-xs font-bold ${
                  coinFeedback.coinsEarned > 0
                    ? "border border-amber-400 bg-amber-100 text-amber-900 dark:border-amber-400/40 dark:bg-amber-400/20 dark:text-amber-100"
                    : "bg-white/70 text-slate-600 dark:bg-slate-900/50 dark:text-slate-300"
                }`}>
                  {coinFeedback.coinsEarned > 0
                    ? `🪙 +${coinFeedback.coinsEarned} coins earned!`
                    : coinFeedback.alreadyRewardedToday
                      ? "Already counted today toward coins."
                      : coinFeedback.rewardCoins > 0
                        ? `Progress today: ${coinFeedback.progressInBatch}/${coinFeedback.batchSize} unique correct cards toward +${coinFeedback.rewardCoins} coins`
                        : "Recorded for your classroom leaderboard."}
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-black/10 pt-4 dark:border-white/10">
              <button
                type="button"
                onClick={handleEndSession}
                className="inline-flex items-center gap-1.5 rounded-xl border border-red-300 bg-white/70 px-3.5 py-2 text-xs font-bold text-red-700 hover:bg-red-50 dark:border-red-400/30 dark:bg-slate-900/60 dark:text-red-300"
              >
                <Square className="h-3.5 w-3.5" /> End flash cards
              </button>
              <button
                type="button"
                onClick={() => handleNextCard(false)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-5 py-2.5 text-xs font-bold text-white hover:bg-teal-800 dark:bg-teal-300 dark:text-slate-950"
              >
                {isLastCard ? "Finish session" : "Next card"} <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
