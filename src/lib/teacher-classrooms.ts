// Change history
// - 2026-12-17: Added shared helpers for teacher classroom, student, lesson, and quiz management APIs.

import { getActiveSession } from "@/lib/account-access";
import prisma from "@/lib/prisma";

export const DEFAULT_STUDENT_PASSWORD = "0123";

export type QuizQuestion = {
  prompt: string;
  options: string[];
  correctAnswer: number;
};

/** Only active teachers/admins can manage classrooms. Returns null for guests, students, or expired trials. */
export async function getTeacherSession() {
  const session = await getActiveSession();
  if (!session) return null;
  if (session.user.role !== "TEACHER" && session.user.role !== "ADMIN") return null;
  return session;
}

export function isValidEmail(value: string): boolean {
  return /^\S+@\S+\.\S+$/.test(value);
}

/** Trim and de-duplicate a list of classroom ids sent from the client. */
export function normalizeClassroomIds(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const ids = value.filter((item): item is string => typeof item === "string").map((item) => item.trim()).filter(Boolean);
  return Array.from(new Set(ids)).slice(0, 50);
}

/** Returns only the ids from `ids` that are classrooms owned by the teacher. */
export async function ownedClassroomIds(teacherId: string, ids: string[]): Promise<string[]> {
  if (ids.length === 0) return [];
  const rows = await prisma.classroom.findMany({
    where: { id: { in: ids }, createdById: teacherId },
    select: { id: true },
  });
  return rows.map((row) => row.id);
}

/**
 * Prisma filter for published lessons a student may see: public lessons without a
 * classroom assignment, plus lessons assigned to a classroom the student actively belongs to.
 */
export function visibleLessonsWhere(userId: string) {
  return {
    isPublished: true,
    OR: [
      { classrooms: { none: {} } },
      { classrooms: { some: { classroom: { members: { some: { userId, status: "ACTIVE" } } } } } },
    ],
  };
}

/** Validates and cleans one quiz question; returns null when invalid. */
export function normalizeQuizQuestion(raw: unknown): QuizQuestion | null {
  if (!raw || typeof raw !== "object") return null;
  const item = raw as Record<string, unknown>;
  const prompt = typeof item.prompt === "string" ? item.prompt.trim() : "";
  const rawOptions = Array.isArray(item.options) ? item.options : [];
  const options = rawOptions
    .filter((option): option is string => typeof option === "string")
    .map((option) => option.trim())
    .filter(Boolean);
  const correctAnswer = item.correctAnswer;
  if (!prompt || prompt.length > 1000) return null;
  if (options.length < 2 || options.length > 6 || options.some((option) => option.length > 300)) return null;
  if (typeof correctAnswer !== "number" || !Number.isInteger(correctAnswer) || correctAnswer < 0 || correctAnswer >= options.length) return null;
  return { prompt, options, correctAnswer };
}

/** Validates and cleans quiz questions before storing them as JSON. */
export function normalizeQuizQuestions(value: unknown): QuizQuestion[] | null {
  if (!Array.isArray(value) || value.length === 0 || value.length > 50) return null;
  const cleaned: QuizQuestion[] = [];
  for (const raw of value) {
    const question = normalizeQuizQuestion(raw);
    if (!question) return null;
    cleaned.push(question);
  }
  return cleaned;
}

/** Splits a lesson textarea into paragraph rows for LessonReader. */
export function lessonParagraphs(content: string): string[] {
  return content
    .split(/\n\s*\n/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean)
    .slice(0, 50);
}

/** Finds or creates a category for a teacher lesson's subject. */
export async function ensureLessonCategory(name: string) {
  const cleanName = name.trim().slice(0, 100) || "General";
  const existing = await prisma.category.findFirst({ where: { name: { equals: cleanName, mode: "insensitive" } } });
  if (existing) return existing;
  const slug = cleanName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "general";
  return prisma.category.create({ data: { name: cleanName, slug } });
}
