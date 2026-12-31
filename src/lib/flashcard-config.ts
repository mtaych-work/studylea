// Change history
// - 2026-12-23: Added shared flash card run configuration helpers for cards-per-run and 1-60 minute run time limits.

import { parseBankQuestions, type StoredQuestionRow } from "@/lib/quiz-serialization";
import type { QuizQuestion } from "@/lib/quiz-types";

export const FLASH_CARD_TIME_LIMIT_MIN_MINUTES = 1;
export const FLASH_CARD_TIME_LIMIT_MAX_MINUTES = 60;
export const FLASH_CARD_TIME_LIMIT_DEFAULT_MINUTES = 15;

type StoredQuestionBank = {
  id: string;
  status?: string | null;
  questions?: unknown;
  questionItems?: StoredQuestionRow[] | null;
};

/** Counts unique active cards from selected banks, honoring optional allowed topics. */
export function countSelectedFlashCardQuestions(
  banks: Array<{ id: string; questions: QuizQuestion[] }>,
  selectedBankIds: string[],
  topics: string[],
): number {
  const selectedSet = new Set(selectedBankIds);
  const topicSet = new Set(topics.map((topic) => topic.trim().toLowerCase()).filter(Boolean));
  const seen = new Set<string>();
  let count = 0;

  for (const bank of banks) {
    if (!selectedSet.has(bank.id)) continue;
    for (const question of bank.questions) {
      if (question.isActive === false) continue;
      if (seen.has(question.id)) continue;
      const topic = (question.topic.trim() || "General").toLowerCase();
      if (topicSet.size > 0 && !topicSet.has(topic)) continue;
      seen.add(question.id);
      count += 1;
    }
  }

  return count;
}

/** Server-side variant that parses raw Published QuestionBank rows before counting. */
export function countAvailableFlashCardQuestions(
  banks: StoredQuestionBank[],
  selectedBankIds: string[],
  topics: string[],
): number {
  return countSelectedFlashCardQuestions(
    banks
      .filter((bank) => bank.status !== "DRAFT")
      .map((bank) => ({
        id: bank.id,
        questions: parseBankQuestions(bank),
      })),
    selectedBankIds,
    topics,
  );
}

/** Returns the number of cards a run will use, clamped to the available matching cards. */
export function getFlashCardRunCardCount(
  cardsPerRun: number | null | undefined,
  availableCount: number,
): number {
  if (availableCount <= 0) return 0;
  if (typeof cardsPerRun === "number" && Number.isFinite(cardsPerRun) && cardsPerRun > 0) {
    return Math.max(1, Math.min(Math.floor(cardsPerRun), availableCount));
  }
  return availableCount;
}

export function normalizeFlashCardTimeLimitMinutes(
  value: number | null | undefined,
): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return FLASH_CARD_TIME_LIMIT_DEFAULT_MINUTES;
  }
  return Math.max(
    FLASH_CARD_TIME_LIMIT_MIN_MINUTES,
    Math.min(FLASH_CARD_TIME_LIMIT_MAX_MINUTES, Math.floor(value)),
  );
}
