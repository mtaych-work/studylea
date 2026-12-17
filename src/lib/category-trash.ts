import prisma from "@/lib/prisma";

type CategorySnapshot = {
  category: {
    name: string;
    slug: string;
    description: string | null;
    color: string;
    icon: string;
    order: number;
  };
  // Older trash rows may still include challenges. New rows never do, because only categories with zero challenges are trashed.
  brainBreaks?: {
    question: string;
    options: string;
    correctAnswer: number;
    source: string;
  }[];
};

export type TrashedCategoryItem = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  brainBreakCount: number;
  deletedAt: Date;
};

// Moves categories with no live lessons and no trashed lessons into the trash. Nothing is hard-deleted.
// Returns the number of categories trashed.
export async function trashEmptyCategories(deletedById: string): Promise<number> {
  return prisma.$transaction(async (tx) => {
    const [candidates, referencedByTrashedLessons] = await Promise.all([
      tx.category.findMany({ where: { lessons: { none: {} }, brainBreaks: { none: {} } } }),
      tx.trashedLesson.findMany({ distinct: ["categoryId"], select: { categoryId: true } }),
    ]);
    const protectedIds = new Set(referencedByTrashedLessons.map((item) => item.categoryId));

    let trashed = 0;
    for (const category of candidates) {
      if (protectedIds.has(category.id)) continue;

      const snapshot: CategorySnapshot = {
        category: {
          name: category.name,
          slug: category.slug,
          description: category.description,
          color: category.color,
          icon: category.icon,
          order: category.order,
        },
      };

      // Overlapping trash requests can both see the same candidate. deleteMany returns 0 instead of throwing when it is already gone.
      const removed = await tx.category.deleteMany({ where: { id: category.id } });
      if (removed.count === 0) continue;

      await tx.trashedCategory.create({
        data: {
          categoryId: category.id,
          name: category.name,
          snapshot: JSON.stringify(snapshot),
          deletedById,
        },
      });
      trashed += 1;
    }
    return trashed;
  });
}

export async function listTrashedCategories(): Promise<TrashedCategoryItem[]> {
  const rows = await prisma.trashedCategory.findMany({ orderBy: { deletedAt: "desc" } });
  return rows.map((row) => {
    const snapshot = JSON.parse(row.snapshot) as CategorySnapshot;
    return {
      id: row.id,
      name: snapshot.category.name,
      slug: snapshot.category.slug,
      description: snapshot.category.description,
      brainBreakCount: snapshot.brainBreaks?.length ?? 0,
      deletedAt: row.deletedAt,
    };
  });
}

export async function restoreTrashedCategory(trashId: string): Promise<"restored" | "not_found"> {
  return prisma.$transaction(async (tx) => {
    const item = await tx.trashedCategory.findUnique({ where: { id: trashId } });
    if (!item) return "not_found";

    const snapshot = JSON.parse(item.snapshot) as CategorySnapshot;
    // Reuse the original id unless another category has taken it since the trash.
    const idTaken = await tx.category.findUnique({ where: { id: item.categoryId }, select: { id: true } });
    await tx.category.create({
      data: {
        ...(idTaken ? {} : { id: item.categoryId }),
        ...snapshot.category,
        brainBreaks: { create: snapshot.brainBreaks ?? [] },
      },
    });
    await tx.trashedCategory.delete({ where: { id: trashId } });
    return "restored";
  });
}

export async function restoreTrashedCategories(ids: string[]): Promise<{ restored: number; failed: string[] }> {
  let restored = 0;
  const failed: string[] = [];
  for (const id of ids) {
    if ((await restoreTrashedCategory(id)) === "restored") restored += 1;
    else failed.push(id);
  }
  return { restored, failed };
}

export async function permanentlyDeleteTrashedCategories(ids: string[]): Promise<number> {
  const result = await prisma.trashedCategory.deleteMany({ where: { id: { in: ids } } });
  return result.count;
}
