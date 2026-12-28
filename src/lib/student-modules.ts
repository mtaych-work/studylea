// Change history
// - 2026-12-17: Created shared helpers for student module spaces, including active membership checks, module lesson filters, and lesson card data.

import prisma from "@/lib/prisma";
import { lessonCardArt } from "@/lib/presentation";
import type { LessonCardData } from "@/components/LessonCard";

/** Minimal classroom details shown in module page headers and navigation. */
export type StudentModule = {
  id: string;
  name: string;
  subject: string;
  description: string | null;
  flashCardsEnabled: boolean;
};

/** Prisma filter for published lessons assigned to one module (classroom). */
export function moduleLessonsWhere(classroomId: string) {
  return {
    isPublished: true,
    classrooms: { some: { classroomId } },
  } as const;
}

/**
 * Returns the minimal module details when the student has an ACTIVE membership.
 * Blocked or removed students receive null so module pages can respond with 404.
 */
export async function getActiveStudentModule(userId: string, classroomId: string): Promise<StudentModule | null> {
  const membership = await prisma.classroomMember.findFirst({
    where: { classroomId, userId, status: "ACTIVE" },
    select: {
      classroom: { select: { id: true, name: true, subject: true, description: true } },
    },
  });
  if (!membership) return null;

  const now = new Date();
  const activeFlashCardCount = await prisma.classroomFlashCard.count({
    where: {
      classroomId,
      isActive: true,
      AND: [
        { OR: [{ availableFrom: null }, { availableFrom: { lte: now } }] },
        { OR: [{ availableUntil: null }, { availableUntil: { gte: now } }] },
      ],
      flashCardDeck: { status: "PUBLISHED" },
    },
  });

  return {
    ...membership.classroom,
    flashCardsEnabled: activeFlashCardCount > 0,
  };
}

/** Lesson card shape with category/order metadata used by module learning paths. */
export type ModuleLessonCard = LessonCardData & {
  categoryId: string;
  order: number;
};

/**
 * Loads published lessons assigned to a module and converts them to the card
 * data expected by LessonCard, LessonExplorer, and SavedLessons.
 */
export async function getModuleLessonCards(classroomId: string): Promise<ModuleLessonCard[]> {
  const lessons = await prisma.lesson.findMany({
    where: moduleLessonsWhere(classroomId),
    orderBy: [{ categoryId: "asc" }, { order: "asc" }, { createdAt: "asc" }],
    select: {
      id: true,
      urlKey: true,
      title: true,
      description: true,
      estimatedMinutes: true,
      order: true,
      categoryId: true,
      coverImageUrl: true,
      category: { select: { name: true, color: true } },
      source: { select: { author: true } },
      contents: {
        where: { type: { in: ["visual", "header", "source"] } },
        select: { type: true, content: true },
        orderBy: { order: "asc" },
        take: 3,
      },
    },
  });

  return lessons.map((lesson) => ({
    id: lesson.id,
    urlKey: lesson.urlKey,
    title: lesson.title,
    description: lesson.description,
    estimatedMinutes: lesson.estimatedMinutes,
    categoryId: lesson.categoryId,
    order: lesson.order,
    categoryName: lesson.category.name,
    categoryColor: lesson.category.color,
    coverImageUrl: lesson.coverImageUrl,
    visualSvg: lessonCardArt(lesson.contents),
    source: lesson.contents.find((item) => item.type === "source")?.content ?? null,
    sourceAuthor: lesson.source?.author ?? null,
  }));
}
