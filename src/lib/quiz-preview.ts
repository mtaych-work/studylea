// Change history
// - 2026-12-23: Added shared draft handoff helpers for full-page tutor previews of quizzes and question banks.

import type { QuizQuestion } from "@/lib/quiz-types";

export type QuizPreviewDraft = {
  title: string;
  description?: string | null;
  questions: QuizQuestion[];
  durationMinutes?: number | null;
  questionCount?: number | null;
  topicCounts?: Record<string, number> | null;
};

export type QuizPreviewKind = "quiz" | "bank";

export function getQuizPreviewStorageKey(kind: QuizPreviewKind, id: string): string {
  return `studylea:tutor-preview:${kind}:${id}`;
}

export function saveQuizPreviewDraft(
  kind: QuizPreviewKind,
  id: string,
  draft: QuizPreviewDraft,
): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(getQuizPreviewStorageKey(kind, id), JSON.stringify(draft));
  } catch {
    // Ignore storage failures (private mode, quota, etc.) and preview saved data instead.
  }
}

function parseTopicCounts(value: unknown): Record<string, number> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const counts: Record<string, number> = {};
  for (const [topic, rawCount] of Object.entries(value as Record<string, unknown>)) {
    if (typeof rawCount !== "number" || !Number.isFinite(rawCount) || rawCount <= 0) continue;
    counts[topic] = Math.floor(rawCount);
  }
  return Object.keys(counts).length > 0 ? counts : null;
}

export function readQuizPreviewDraft(kind: QuizPreviewKind, id: string): QuizPreviewDraft | null {
  if (typeof window === "undefined") return null;
  const params = new URLSearchParams(window.location.search);
  if (params.get("draft") !== "1") return null;
  try {
    const raw = window.sessionStorage.getItem(getQuizPreviewStorageKey(kind, id));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<QuizPreviewDraft>;
    if (!parsed || typeof parsed.title !== "string" || !Array.isArray(parsed.questions)) {
      return null;
    }
    return {
      title: parsed.title,
      description: typeof parsed.description === "string" ? parsed.description : null,
      questions: parsed.questions as QuizQuestion[],
      durationMinutes:
        typeof parsed.durationMinutes === "number" && Number.isFinite(parsed.durationMinutes)
          ? parsed.durationMinutes
          : null,
      questionCount:
        typeof parsed.questionCount === "number" && Number.isFinite(parsed.questionCount)
          ? parsed.questionCount
          : null,
      topicCounts: parseTopicCounts(parsed.topicCounts),
    };
  } catch {
    return null;
  }
}
