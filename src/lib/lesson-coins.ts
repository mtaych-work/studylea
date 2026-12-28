import prisma from "@/lib/prisma";

/**
 * Awards tutor-configured Lesson Completion Coins once per (userId, classroomId, lessonId)
 * for every active classroom the student belongs to that contains this lesson.
 * Returns the total number of coins newly awarded.
 */
export async function awardLessonCompletionCoins(userId: string, lessonId: string): Promise<number> {
  // Only award coins for published lessons.
  const lesson = await prisma.lesson.findFirst({
    where: { id: lessonId, isPublished: true },
    select: { id: true },
  });
  if (!lesson) return 0;

  const memberships = await prisma.classroomMember.findMany({
    where: {
      userId,
      status: "ACTIVE",
      classroom: {
        lessons: { some: { lessonId, lesson: { isPublished: true } } },
      },
    },
    select: {
      classroom: {
        select: { id: true, leaderboardLessonCoins: true },
      },
    },
  });

  const noteKey = `lesson:${lessonId}`;
  let coinsEarned = 0;

  for (const { classroom } of memberships) {
    if (classroom.leaderboardLessonCoins <= 0) continue;
    const existing = await prisma.coinTransaction.findFirst({
      where: {
        userId,
        classroomId: classroom.id,
        source: "LESSON",
        note: noteKey,
      },
      select: { id: true },
    });
    if (existing) continue;
    await prisma.coinTransaction.create({
      data: {
        userId,
        classroomId: classroom.id,
        source: "LESSON",
        coins: classroom.leaderboardLessonCoins,
        note: noteKey,
      },
    });
    coinsEarned += classroom.leaderboardLessonCoins;
  }

  return coinsEarned;
}
