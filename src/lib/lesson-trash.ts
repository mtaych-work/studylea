import prisma from "@/lib/prisma";

export const DEFAULT_TRASH_RETENTION_DAYS = 30;

type LessonSnapshot = {
  lesson: {
    title: string;
    slug: string;
    description: string | null;
    content: string;
    summary: string | null;
    categoryId: string;
    difficulty: string;
    estimatedMinutes: number;
    order: number;
    isPublished: boolean;
  };
  contents: { type: string; content: string; order: number }[];
};

export type RestoreResult = "restored" | "not_found" | "category_missing";

// Moves a lesson into the trash. By default only unpublished (pending) lessons qualify.
// Returns false when no matching lesson exists.
export async function moveLessonToTrash(
  lessonId: string,
  deletedById: string,
  { includePublished = false }: { includePublished?: boolean } = {}
): Promise<boolean> {
  return prisma.$transaction(async (tx) => {
    const lesson = await tx.lesson.findFirst({
      where: { id: lessonId, ...(includePublished ? {} : { isPublished: false }) },
      include: { contents: { orderBy: { order: "asc" } } },
    });
    if (!lesson) return false;

    const snapshot: LessonSnapshot = {
      lesson: {
        title: lesson.title,
        slug: lesson.slug,
        description: lesson.description,
        content: lesson.content,
        summary: lesson.summary,
        categoryId: lesson.categoryId,
        difficulty: lesson.difficulty,
        estimatedMinutes: lesson.estimatedMinutes,
        order: lesson.order,
        isPublished: lesson.isPublished,
      },
      contents: lesson.contents.map(({ type, content, order }) => ({ type, content, order })),
    };

    await tx.trashedLesson.create({
      data: {
        lessonId: lesson.id,
        title: lesson.title,
        categoryId: lesson.categoryId,
        snapshot: JSON.stringify(snapshot),
        deletedById,
      },
    });
    await tx.lesson.delete({ where: { id: lesson.id } });
    return true;
  });
}

export async function restoreTrashedLesson(trashId: string): Promise<RestoreResult> {
  return prisma.$transaction(async (tx) => {
    const item = await tx.trashedLesson.findUnique({ where: { id: trashId } });
    if (!item) return "not_found";

    const category = await tx.category.findUnique({ where: { id: item.categoryId }, select: { id: true } });
    if (!category) return "category_missing";

    const snapshot = JSON.parse(item.snapshot) as LessonSnapshot;
    // Reuse the original id unless another lesson has taken it since the trash.
    const idTaken = await tx.lesson.findUnique({ where: { id: item.lessonId }, select: { id: true } });
    await tx.lesson.create({
      data: {
        ...(idTaken ? {} : { id: item.lessonId }),
        ...snapshot.lesson,
        contents: { create: snapshot.contents },
      },
    });
    await tx.trashedLesson.delete({ where: { id: trashId } });
    return "restored";
  });
}

export async function restoreTrashedLessons(ids: string[]): Promise<{ restored: number; failed: string[] }> {
  let restored = 0;
  const failed: string[] = [];
  for (const id of ids) {
    if ((await restoreTrashedLesson(id)) === "restored") restored += 1;
    else failed.push(id);
  }
  return { restored, failed };
}

export async function permanentlyDeleteTrashedLessons(ids: string[]): Promise<number> {
  const result = await prisma.trashedLesson.deleteMany({ where: { id: { in: ids } } });
  return result.count;
}

export async function getTrashRetentionDays(): Promise<number> {
  const settings = await prisma.appSettings.findUnique({ where: { id: 1 }, select: { trashRetentionDays: true } });
  return settings?.trashRetentionDays ?? DEFAULT_TRASH_RETENTION_DAYS;
}

// Purges trashed lessons older than the configured retention period.
export async function purgeExpiredTrash(): Promise<number> {
  const days = await getTrashRetentionDays();
  const cutoff = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
  const result = await prisma.trashedLesson.deleteMany({ where: { deletedAt: { lt: cutoff } } });
  return result.count;
}
