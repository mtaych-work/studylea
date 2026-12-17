import type { Prisma } from "@prisma/client";

// Call after a lesson has left sourceCategoryId. Challenges stay with the source while it still has lessons.
// Once it has none, all its challenges (lesson-linked and manual) move to the target so the source can be trashed.
export async function moveChallengesIfCategoryEmptied(
  tx: Prisma.TransactionClient,
  sourceCategoryId: string,
  targetCategoryId: string,
) {
  if (sourceCategoryId === targetCategoryId) return;

  const remainingLessons = await tx.lesson.count({ where: { categoryId: sourceCategoryId } });
  if (remainingLessons > 0) return;

  await tx.brainBreak.updateMany({
    where: { categoryId: sourceCategoryId },
    data: { categoryId: targetCategoryId },
  });
}
