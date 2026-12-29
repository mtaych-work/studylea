"use client";

import { useState } from "react";
import { ArrowLeft, ArrowRight, CheckCircle2, Layers, RotateCcw, Send, XCircle } from "lucide-react";
import LessonRichText from "@/components/LessonRichText";

export type InlineFlashCard = {
  front: string;
  back: string;
};

export type InlineQuizQuestion = {
  prompt: string;
  options: { text: string; isCorrect: boolean }[];
  explanation?: string;
};

export function parseFlashCardsFromMarkdown(
  caption: string,
  content: string,
): InlineFlashCard[] | null {
  if (!/flash\s*cards?/i.test(caption)) return null;
  const blocks = content.split(/\n-{3,}\n/).map((b) => b.trim()).filter(Boolean);
  const cards: InlineFlashCard[] = [];
  for (const block of blocks) {
    const frontMatch = block.match(/\*\*Card\s*\d+:?\*\*\s*([\s\S]*?)(?:\n\s*[-*]\s*\*\*Answer:\*\*|\n\s*\*\*Answer:\*\*|$)/i);
    const backMatch = block.match(/\*\*Answer:\*\*\s*([\s\S]*)$/i);
    const front = frontMatch ? frontMatch[1].replace(/<br\s*\/?>/gi, "\n").trim() : "";
    const back = backMatch ? backMatch[1].replace(/<br\s*\/?>/gi, "\n").trim() : "";
    if (front && back) cards.push({ front, back });
  }
  return cards.length > 0 ? cards : null;
}

export function parseQuickQuizFromMarkdown(
  caption: string,
  content: string,
): InlineQuizQuestion[] | null {
  if (!/quiz/i.test(caption)) return null;
  const blocks = content.split(/\n-{3,}\n/).map((b) => b.trim()).filter(Boolean);
  const questions: InlineQuizQuestion[] = [];
  for (const block of blocks) {
    const lines = block.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    if (lines.length < 2) continue;
    const promptLine = lines[0].replace(/^\*\*Q\d+\.\s*/i, "").replace(/\*\*$/, "").trim();
    const options: { text: string; isCorrect: boolean }[] = [];
    let explanation: string | undefined;
    for (let i = 1; i < lines.length; i++) {
      const line = lines[i];
      if (line.startsWith("- ")) {
        const rawOpt = line.slice(2).trim();
        const isCorrect = /\(Correct\)/i.test(rawOpt);
        const text = rawOpt
          .replace(/^\*\*/, "")
          .replace(/\*\*$/, "")
          .replace(/\s*\(Correct\)\s*/i, "")
          .trim();
        if (text) options.push({ text, isCorrect });
      } else if (/^\*?Explanation:?\*?\s*/i.test(line)) {
        explanation = line.replace(/^\*?Explanation:?\*?\s*/i, "").replace(/\*$/, "").trim();
      }
    }
    if (promptLine && options.length >= 2) {
      questions.push({ prompt: promptLine, options, explanation });
    }
  }
  return questions.length > 0 ? questions : null;
}

export function InteractiveFlashCardsWidget({ cards }: { cards: InlineFlashCard[] }) {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);

  const safeIndex = Math.min(currentIndex, Math.max(0, cards.length - 1));
  const card = cards[safeIndex];
  if (!card) return null;

  function goTo(nextIdx: number) {
    setCurrentIndex(Math.max(0, Math.min(cards.length - 1, nextIdx)));
    setIsFlipped(false);
  }

  return (
    <div className="mx-auto max-w-xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="inline-flex items-center gap-1.5 font-bold text-slate-600 dark:text-slate-300">
          <Layers className="h-3.5 w-3.5 text-teal-600 dark:text-teal-300" />
          Card {safeIndex + 1} of {cards.length}
        </span>
        <span className="text-slate-500 dark:text-slate-400">
          Tap the card to flip
        </span>
      </div>

      <div
        role="button"
        tabIndex={0}
        onClick={(e) => {
          if ((e.target as HTMLElement).closest("button, a")) return;
          setIsFlipped((v) => !v);
        }}
        onKeyDown={(e) => {
          if (e.target !== e.currentTarget) return;
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            setIsFlipped((v) => !v);
          }
        }}
        className={`flex min-h-[180px] w-full cursor-pointer flex-col justify-between rounded-3xl border-2 p-6 text-left shadow-sm transition hover:shadow-md sm:p-8 ${
          isFlipped
            ? "border-teal-500 bg-teal-50 dark:border-teal-400/60 dark:bg-teal-950/40"
            : "border-slate-200 bg-white dark:border-white/15 dark:bg-slate-900"
        }`}
      >
        <div className="min-w-0">
          <p className="text-[11px] font-extrabold uppercase tracking-wider text-teal-700 dark:text-teal-300">
            {isFlipped ? "Answer" : "Question"}
          </p>
          <div className="mt-3 min-w-0 break-words">
            <LessonRichText content={isFlipped ? card.back : card.front} />
          </div>
        </div>
        <p className="mt-5 text-xs font-bold text-slate-400">
          {isFlipped ? "Click to see question" : "Click to reveal answer"}
        </p>
      </div>

      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          disabled={safeIndex === 0}
          onClick={() => goTo(safeIndex - 1)}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-white/15 dark:bg-slate-900 dark:text-slate-200"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Previous
        </button>

        <button
          type="button"
          onClick={() => setIsFlipped((v) => !v)}
          className="rounded-xl border border-teal-300 bg-teal-50 px-3.5 py-2 text-xs font-bold text-teal-800 hover:bg-teal-100 dark:border-teal-400/30 dark:bg-teal-400/10 dark:text-teal-200"
        >
          {isFlipped ? "Show Question" : "Show Answer"}
        </button>

        <button
          type="button"
          disabled={safeIndex >= cards.length - 1}
          onClick={() => goTo(safeIndex + 1)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2 text-xs font-bold text-white hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-40 dark:bg-teal-300 dark:text-slate-950"
        >
          Next <ArrowRight className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}

export function InteractiveQuickQuizWidget({ questions }: { questions: InlineQuizQuestion[] }) {
  const [selected, setSelected] = useState<Record<number, number>>({});
  const [submitted, setSubmitted] = useState(false);

  const answeredCount = Object.keys(selected).length;
  const correctCount = questions.reduce((sum, q, idx) => {
    const pick = selected[idx];
    return sum + (pick !== undefined && q.options[pick]?.isCorrect ? 1 : 0);
  }, 0);

  function handleReset() {
    setSelected({});
    setSubmitted(false);
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="font-bold text-slate-600 dark:text-slate-300">
          {submitted
            ? `Result: ${correctCount} / ${questions.length} correct (${Math.round((correctCount / questions.length) * 100)}%)`
            : `${answeredCount} / ${questions.length} answered — click Submit when ready`}
        </span>
        {submitted && (
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 font-bold text-slate-700 hover:bg-slate-50 dark:border-white/15 dark:bg-slate-900 dark:text-slate-200"
          >
            <RotateCcw className="h-3 w-3" /> Try Again
          </button>
        )}
      </div>

      {questions.map((q, qIdx) => {
        const pick = selected[qIdx];
        const hasAnswered = pick !== undefined;
        const isCorrect = hasAnswered && q.options[pick]?.isCorrect;
        return (
          <div
            key={qIdx}
            className="space-y-2.5 rounded-2xl border border-slate-200 bg-white p-4 dark:border-white/10 dark:bg-slate-900"
          >
            <p className="break-words text-sm font-bold text-slate-900 dark:text-white">
              Q{qIdx + 1}. {q.prompt}
            </p>
            <div className="space-y-1.5">
              {q.options.map((opt, oIdx) => {
                const isPicked = pick === oIdx;
                let style =
                  "border-slate-200 bg-slate-50 text-slate-800 hover:border-teal-400 dark:border-white/10 dark:bg-slate-800 dark:text-slate-100";
                if (!submitted && isPicked) {
                  style =
                    "border-teal-600 bg-teal-50 font-semibold text-teal-950 ring-1 ring-teal-500/40 dark:border-teal-400 dark:bg-teal-400/15 dark:text-teal-100";
                } else if (submitted) {
                  if (opt.isCorrect) {
                    style =
                      "border-emerald-500 bg-emerald-50 font-semibold text-emerald-900 dark:border-emerald-400/60 dark:bg-emerald-950/40 dark:text-emerald-100";
                  } else if (isPicked) {
                    style =
                      "border-rose-400 bg-rose-50 text-rose-900 dark:border-rose-400/50 dark:bg-rose-950/40 dark:text-rose-100";
                  } else {
                    style =
                      "border-slate-200 bg-slate-50/50 text-slate-500 opacity-70 dark:border-white/5 dark:bg-slate-800/50 dark:text-slate-400";
                  }
                }
                return (
                  <button
                    key={oIdx}
                    type="button"
                    disabled={submitted}
                    onClick={() => setSelected((curr) => ({ ...curr, [qIdx]: oIdx }))}
                    className={`flex w-full items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left text-xs transition disabled:cursor-default ${style}`}
                  >
                    <span className="break-words">{opt.text}</span>
                    {submitted && opt.isCorrect && (
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-300" />
                    )}
                    {submitted && isPicked && !opt.isCorrect && (
                      <XCircle className="h-4 w-4 shrink-0 text-rose-600 dark:text-rose-300" />
                    )}
                  </button>
                );
              })}
            </div>
            {submitted && q.explanation && (
              <p className={`rounded-xl px-3 py-2 text-xs ${
                isCorrect
                  ? "bg-emerald-50 text-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-100"
                  : "bg-sky-50 text-sky-900 dark:bg-sky-950/30 dark:text-sky-100"
              }`}>
                <strong>{isCorrect ? "Correct!" : "Explanation:"}</strong> {q.explanation}
              </p>
            )}
          </div>
        );
      })}

      <div className="flex flex-wrap justify-end gap-2 pt-1">
        {submitted ? (
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-white/15 dark:bg-slate-900 dark:text-slate-200"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Reset Quiz
          </button>
        ) : (
          <button
            type="button"
            disabled={answeredCount === 0}
            onClick={() => setSubmitted(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-5 py-2.5 text-xs font-bold text-white hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Send className="h-3.5 w-3.5" /> Submit Quiz ({answeredCount}/{questions.length})
          </button>
        )}
      </div>
    </div>
  );
}
