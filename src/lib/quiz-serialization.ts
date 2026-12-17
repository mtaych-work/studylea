// Change history
// - 2026-12-17: Added shared quiz serialization for teacher and admin quiz APIs including duration and source lessons.

import type { QuizQuestion } from "@/lib/teacher-classrooms";

export function parseStoredQuestions(value: unknown): QuizQuestion[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    if (!item || typeof item !== "object") return [];
    const raw = item as Record<string, unknown>;
    if (typeof raw.prompt !== "string" || !Array.isArray(raw.options) || typeof raw.correctAnswer !== "number") return [];
    return [{
      prompt: raw.prompt,
      options: raw.options.filter((option): option is string => typeof option === "string"),
      correctAnswer: raw.correctAnswer,
    }];
  });
}

export type SerializableQuiz = {
  id: string;
  title: string;
  description: string | null;
  questions: unknown;
  durationMinutes: number | null;
  status: string;
  classrooms?: { classroom: { id: string; name: string } }[];
  sourceLessons?: { lesson: { id: string; title: string } }[];
  createdBy?: { id: string; name: string | null; email: string };
  _count?: { classrooms?: number; attempts?: number };
  createdAt: Date;
  updatedAt: Date;
};

export function serializeQuiz(quiz: SerializableQuiz) {
  return {
    id: quiz.id,
    title: quiz.title,
    description: quiz.description ?? "",
    questions: parseStoredQuestions(quiz.questions),
    durationMinutes: quiz.durationMinutes,
    status: quiz.status,
    classrooms: (quiz.classrooms ?? []).map((item) => item.classroom),
    sourceLessons: (quiz.sourceLessons ?? []).map((item) => item.lesson),
    createdBy: quiz.createdBy ?? null,
    attemptCount: quiz._count?.attempts ?? 0,
    createdAt: quiz.createdAt,
    updatedAt: quiz.updatedAt,
  };
}
