/*
 * Change history
 * - 2026-12-16: Draft parsing normalizes application and use-case lists before admin preview and editing.
 * - 2026-12-13: DraftLesson gets an optional confidence rating (high, medium, low) from the generator, so the admin draft review can show it.
 */

import { isSafeSvg } from "@/lib/presentation";

export type DraftLesson = {
  title: string;
  description?: string;
  source: string;
  estimatedMinutes?: number;
  paragraphs: string[];
  application?: string[];
  useCases?: string[];
  quiz: { question: string; options: string[]; correctAnswer: number }[];
  keyTakeaways: string[];
  svg: string | null;
  /** Drafted prompts saved with the course so the admin can edit them on the lesson page before drawing. */
  visualStatement?: string | null;
  sourceBasis?: "supplied" | "general" | null;
  /** How well the model knows this lesson's content. Absent on drafts made before ratings existed. */
  confidence?: "high" | "medium" | "low" | null;
};
export type CourseDraft = { category: { name: string; slug?: string }; lessons: DraftLesson[]; headerSvg?: string | null; headerStatement?: string | null };

export function parseDraft(raw: string): CourseDraft | null {
  try {
    const value = JSON.parse(raw) as CourseDraft;
    if (!value.category || typeof value.category.name !== "string" || !Array.isArray(value.lessons) || !value.lessons.length) return null;
    for (const lesson of value.lessons) {
      if (!lesson || typeof lesson.title !== "string" || !lesson.title.trim() || !Array.isArray(lesson.paragraphs) || lesson.paragraphs.length < 1 || !lesson.paragraphs.every((paragraph) => typeof paragraph === "string")) return null;
      if (!Array.isArray(lesson.keyTakeaways) || lesson.keyTakeaways.length < 3 || !lesson.keyTakeaways.every((item) => typeof item === "string")) return null;
      if (!Array.isArray(lesson.quiz) || !lesson.quiz.length || !lesson.quiz.every((quiz) => quiz && typeof quiz.question === "string" && Array.isArray(quiz.options) && quiz.options.length >= 2 && quiz.options.every((option) => typeof option === "string") && Number.isInteger(quiz.correctAnswer) && quiz.correctAnswer >= 0 && quiz.correctAnswer < quiz.options.length)) return null;
    }
    return {
      ...value,
      lessons: value.lessons.map((lesson) => ({
        ...lesson,
        application: cleanDraftStrings(lesson.application, 3),
        useCases: cleanDraftStrings(lesson.useCases, 3),
        svg: lesson.svg && isSafeSvg(lesson.svg) && !/<image\b|<use\b|\bhref\s*=|url\s*\(/i.test(lesson.svg) ? lesson.svg : null,
      })),
    };
  } catch { return null; }
}

/** Keeps optional draft list fields bounded and safe for admin controls. */
function cleanDraftStrings(value: unknown, max: number): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string" && item.trim().length > 0).map((item) => item.trim()).slice(0, max) : [];
}
