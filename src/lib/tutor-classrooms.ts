// Change history
// - 2026-12-17: Added shared helpers for tutor classroom, student, lesson, and quiz management APIs.
// - 2026-12-23: Centralized role-aware visibility rules: students see only lessons in active classrooms, tutors see only content they created/own, and admins retain global access.

import { getActiveSession } from "@/lib/account-access";
import prisma from "@/lib/prisma";
export { normalizeQuizQuestion, normalizeQuizQuestions, type QuizQuestion } from "@/lib/quiz-types";

export const DEFAULT_STUDENT_PASSWORD = "00000";

type SessionUserLike = { id: string; role?: string | null };
type SessionLike = { user: SessionUserLike };

/** Uppercase a possibly-missing role string for consistent role checks. */
export function normalizeRole(role?: string | null): string {
  return (role ?? "").toUpperCase();
}

export function isAdminRole(role?: string | null): boolean {
  return normalizeRole(role) === "ADMIN";
}

/** Prisma ownership filter: admins keep global access, everyone else only sees their own records. */
export function ownerScopedWhere(user: SessionUserLike) {
  return isAdminRole(user.role) ? {} : { createdById: user.id };
}

/** Prisma filter for classrooms visible in tutor management views. */
export function visibleClassroomsWhere(user: SessionUserLike) {
  return ownerScopedWhere(user);
}

/** Prisma filter for an individual classroom the user may view or manage. */
export function accessibleClassroomWhere(user: SessionUserLike, classroomId: string) {
  return isAdminRole(user.role) ? { id: classroomId } : { id: classroomId, createdById: user.id };
}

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

/** Returns only the ids from `ids` that are classrooms owned by the tutor (or every existing classroom for admins). */
export async function ownedClassroomIds(
  tutorId: string,
  ids: string[],
  options?: { isAdmin?: boolean },
): Promise<string[]> {
  if (ids.length === 0) return [];
  const rows = await prisma.classroom.findMany({
    where: {
      id: { in: ids },
      ...(options?.isAdmin ? {} : { createdById: tutorId }),
    },
    select: { id: true },
  });
  return rows.map((row) => row.id);
}

/**
 * Prisma filter for published lessons a student may see: only lessons assigned to a
 * classroom where the student has an ACTIVE membership. Unassigned public lessons are excluded.
 */
export function visibleLessonsWhere(userId: string) {
  return {
    isPublished: true,
    classrooms: {
      some: {
        classroom: {
          members: { some: { userId, status: "ACTIVE" } },
        },
      },
    },
  };
}

/**
 * Published lessons visible to the signed-in role in learner-facing views:
 * students see active-classroom assigned lessons, tutors see their own created lessons,
 * and admins retain global access.
 */
export function visibleLessonsWhereForSession(session: SessionLike) {
  const role = normalizeRole(session.user.role);
  if (role === "ADMIN") return { isPublished: true };
  if (role === "TUTOR") return { isPublished: true, createdById: session.user.id };
  return visibleLessonsWhere(session.user.id);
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
