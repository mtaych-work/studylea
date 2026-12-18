// Change history
// - 2026-12-17: Added shared helpers for tutor classroom, student, lesson, and quiz management APIs.

import { getActiveSession } from "@/lib/account-access";
import prisma from "@/lib/prisma";
export { normalizeQuizQuestion, normalizeQuizQuestions, type QuizQuestion } from "@/lib/quiz-types";

export const DEFAULT_STUDENT_PASSWORD = "00000";

/** Only active tutors/admins can manage classrooms. Returns null for guests, students, or expired trials. */
export async function getTutorSession() {
  const session = await getActiveSession();
  if (!session) return null;
  if (session.user.role?.toUpperCase() !== "TUTOR" && session.user.role?.toUpperCase() !== "ADMIN") return null;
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

/** Returns only the ids from `ids` that are classrooms owned by the tutor. */
export async function ownedClassroomIds(tutorId: string, ids: string[]): Promise<string[]> {
  if (ids.length === 0) return [];
  const rows = await prisma.classroom.findMany({
    where: { id: { in: ids }, createdById: tutorId },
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

/** Splits a lesson textarea into paragraph rows for LessonReader. */
export function lessonParagraphs(content: string): string[] {
  const blocks: string[] = [];
  const regex = /```[\s\S]*?```/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(content)) !== null) {
    if (match.index > lastIndex) {
      const prose = content.slice(lastIndex, match.index);
      for (const p of prose.split(/\n\s*\n/)) {
        const trimmed = p.trim();
        if (trimmed) blocks.push(trimmed);
      }
    }
    const codeBlock = match[0].trim();
    if (codeBlock) blocks.push(codeBlock);
    lastIndex = regex.lastIndex;
  }

  if (lastIndex < content.length) {
    for (const p of content.slice(lastIndex).split(/\n\s*\n/)) {
      const trimmed = p.trim();
      if (trimmed) blocks.push(trimmed);
    }
  }

  return blocks.slice(0, 50);
}

/** Finds or creates a category for a tutor lesson's subject. */
export async function ensureLessonCategory(name: string) {
  const cleanName = name.trim().slice(0, 100) || "General";
  const existing = await prisma.category.findFirst({ where: { name: { equals: cleanName, mode: "insensitive" } } });
  if (existing) return existing;
  const slug = cleanName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "general";
  return prisma.category.create({ data: { name: cleanName, slug } });
}
