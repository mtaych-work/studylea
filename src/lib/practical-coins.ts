import prisma from "@/lib/prisma";

/**
 * Awards tutor-configured Coding Practical download coins once per
 * (userId, classroomId, practicalId, mode) across every active classroom
 * the student belongs to that contains this published practical.
 * Returns the total number of coins newly awarded.
 */
export async function awardPracticalDownloadCoins(
  userId: string,
  practicalId: string,
  mode: "exercises" | "solutions",
): Promise<number> {
  const practical = await prisma.codingPractical.findFirst({
    where: {
      id: practicalId,
      status: "PUBLISHED",
      ...(mode === "solutions" ? { solutionsReleased: true } : {}),
    },
    select: { id: true },
  });
  if (!practical) return 0;

  const memberships = await prisma.classroomMember.findMany({
    where: {
      userId,
      status: "ACTIVE",
      classroom: {
        codingPracticals: {
          some: { practicalId, isActive: true, practical: { status: "PUBLISHED" } },
        },
      },
    },
    select: {
      classroom: {
        select: {
          id: true,
          leaderboardPracticalExercisesCoins: true,
          leaderboardPracticalSolutionsCoins: true,
        },
      },
    },
  });

  const noteKey = `practical:${practicalId}:${mode}`;
  let coinsEarned = 0;

  for (const { classroom } of memberships) {
    const amount =
      mode === "exercises"
        ? classroom.leaderboardPracticalExercisesCoins
        : classroom.leaderboardPracticalSolutionsCoins;
    if (amount <= 0) continue;

    const existing = await prisma.coinTransaction.findFirst({
      where: {
        userId,
        classroomId: classroom.id,
        source: "PRACTICAL",
        note: noteKey,
      },
      select: { id: true },
    });
    if (existing) continue;

    await prisma.coinTransaction.create({
      data: {
        userId,
        classroomId: classroom.id,
        source: "PRACTICAL",
        coins: amount,
        note: noteKey,
      },
    });
    coinsEarned += amount;
  }

  return coinsEarned;
}
