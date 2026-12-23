// Change history
// - 2026-12-23: Added shared draft handoff helpers for full-page tutor flash card previews.

import type { QuizQuestion } from "@/lib/quiz-types";
import { normalizeFlashCardTimeLimitMinutes } from "@/lib/flashcard-config";

export type FlashCardPreviewDraft = {
  title: string;
  description?: string | null;
  allowedTopics: string[];
  timeLimitMinutes: number;
  questions: QuizQuestion[];
};

export function getFlashCardPreviewStorageKey(id: string): string {
  return `studylea:tutor-preview:flashcard:${id}`;
}

export function saveFlashCardPreviewDraft(
  id: string,
  draft: FlashCardPreviewDraft,
): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(getFlashCardPreviewStorageKey(id), JSON.stringify(draft));
  } catch {
    // Ignore storage failures (private mode, quota, etc.) and preview saved data instead.
  }
}

function parseAllowedTopics(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((topic): topic is string => typeof topic === "string")
    .map((topic) => topic.trim())
    .filter(Boolean);
}

export function readFlashCardPreviewDraft(id: string): FlashCardPreviewDraft | null {
  if (typeof window === "undefined") return null;
  const params = new URLSearchParams(window.location.search);
  if (params.get("draft") !== "1") return null;
  try {
    const raw = window.sessionStorage.getItem(getFlashCardPreviewStorageKey(id));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<FlashCardPreviewDraft>;
    if (!parsed || typeof parsed.title !== "string" || !Array.isArray(parsed.questions)) {
      return null;
    }
    return {
      title: parsed.title,
      description: typeof parsed.description === "string" ? parsed.description : null,
      allowedTopics: parseAllowedTopics(parsed.allowedTopics),
      timeLimitMinutes: normalizeFlashCardTimeLimitMinutes(
        typeof parsed.timeLimitMinutes === "number" ? parsed.timeLimitMinutes : undefined,
      ),
      questions: parsed.questions as QuizQuestion[],
    };
  } catch {
    return null;
  }
}
