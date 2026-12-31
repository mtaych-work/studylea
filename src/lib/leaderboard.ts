import prisma from "@/lib/prisma";

export type LeaderboardTimeframe = "week" | "month" | "all";

export type LeaderboardSettings = {
  flashCardCoins: number; // X coins
  flashCardBatch: number; // per Y unique correct flash cards per day
  diyQuizCoins: number;   // Z coins per completed DIY quiz
  lessonCoins: number;    // coins per completed lesson
  practicalExercisesCoins: number; // coins per practical Exercises.zip download
  practicalSolutionsCoins: number; // coins per practical Solutions.zip download
};

export type IndividualLeaderboardEntry = {
  rank: number;
  userId: string;
  studentId: string;
  name: string;
  coins: number;
  flashCardCoins: number;
  diyQuizCoins: number;
  lessonCoins: number;
  practicalCoins: number;
  quizBestScore: number;
  correctFlashCards: number;
  totalScore: number;
  groupId: string | null;
  groupName: string | null;
};

export type GroupLeaderboardMember = {
  userId: string;
  studentId: string;
  name: string;
  role: string;
  totalScore: number;
  coins: number;
  quizBestScore: number;
};

export type GroupLeaderboardEntry = {
  rank: number;
  id: string;
  name: string;
  description: string;
  createdById: string;
  memberCount: number;
  totalScore: number;
  avgScore: number;
  members: GroupLeaderboardMember[];
};

export type ClassroomLeaderboardData = {
  classroomId: string;
  classroomName: string;
  subject: string;
  timeframe: LeaderboardTimeframe;
  settings: LeaderboardSettings;
  totalActiveStudents: number;
  maxGroups: number;
  maxGroupSize: number;
  individualTop5: IndividualLeaderboardEntry[];
  individualAll: IndividualLeaderboardEntry[];
  groupsTop5: GroupLeaderboardEntry[];
  groupsAll: GroupLeaderboardEntry[];
};

export const MAX_STUDY_GROUPS_PER_CLASSROOM = 5;

export function parseTimeframe(raw: string | null | undefined): LeaderboardTimeframe {
  if (raw === "week" || raw === "month") return raw;
  return "all";
}

export function getUtcDayKey(date = new Date()): string {
  return date.toISOString().slice(0, 10);
}

export function getTimeframeStart(timeframe: LeaderboardTimeframe): Date | null {
  if (timeframe === "all") return null;
  const now = new Date();
  if (timeframe === "week") {
    const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
    const day = start.getUTCDay(); // 0=Sun..6=Sat
    const diff = day === 0 ? 6 : day - 1; // start Monday
    start.setUTCDate(start.getUTCDate() - diff);
    return start;
  }
  // month
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
}

export function computeMaxGroupSize(totalActiveStudents: number): number {
  return Math.max(1, Math.ceil(Math.max(0, totalActiveStudents) / MAX_STUDY_GROUPS_PER_CLASSROOM));
}

export function formatStudentDisplayId(studentId: string | null | undefined, userId: string): string {
  if (studentId && studentId.trim()) return studentId.trim();
  return `Student-${userId.slice(-4).toUpperCase()}`;
}

export async function canViewClassroomLeaderboard(
  classroomId: string,
  userId: string,
  role: string | undefined,
): Promise<{ allowed: boolean; isTutor: boolean; isAdmin: boolean; isStudent: boolean }> {
  const upperRole = role?.toUpperCase() ?? "";
  if (upperRole === "ADMIN") {
    return { allowed: true, isTutor: false, isAdmin: true, isStudent: false };
  }
  if (upperRole === "TUTOR") {
    const owned = await prisma.classroom.findFirst({
      where: { id: classroomId, createdById: userId },
      select: { id: true },
    });
    return { allowed: Boolean(owned), isTutor: Boolean(owned), isAdmin: false, isStudent: false };
  }
  const member = await prisma.classroomMember.findFirst({
    where: { classroomId, userId, status: "ACTIVE" },
    select: { id: true },
  });
  return { allowed: Boolean(member), isTutor: false, isAdmin: false, isStudent: Boolean(member) };
}

export async function computeClassroomLeaderboard(
  classroomId: string,
  timeframe: LeaderboardTimeframe = "all",
): Promise<ClassroomLeaderboardData | null> {
  const classroom = await prisma.classroom.findUnique({
    where: { id: classroomId },
    select: {
      id: true,
      name: true,
      subject: true,
      leaderboardFlashCardCoins: true,
      leaderboardFlashCardBatch: true,
      leaderboardDiyQuizCoins: true,
      leaderboardLessonCoins: true,
      leaderboardPracticalExercisesCoins: true,
      leaderboardPracticalSolutionsCoins: true,
      members: {
        where: { status: "ACTIVE" },
        select: {
          userId: true,
          user: {
            select: {
              id: true,
              studentId: true,
              name: true,
              role: true,
            },
          },
        },
      },
      quizzes: {
        where: { isActive: true, quiz: { status: "PUBLISHED" } },
        select: { quizId: true },
      },
      lessons: {
        where: { lesson: { isPublished: true } },
        select: { lessonId: true },
      },
      flashCards: {
        where: { isActive: true, flashCardDeck: { status: "PUBLISHED" } },
        select: { flashCardDeckId: true },
      },
      studyGroups: {
        include: {
          members: {
            include: {
              user: {
                select: { id: true, studentId: true, name: true },
              },
            },
            orderBy: { joinedAt: "asc" },
          },
        },
        orderBy: { createdAt: "asc" },
      },
    },
  });

  if (!classroom) return null;

  const since = getTimeframeStart(timeframe);
  const studentMembers = classroom.members.filter(
    (m) => m.user.role.toUpperCase() === "STUDENT",
  );
  const studentIds = studentMembers.map((m) => m.userId);
  const quizIds = Array.from(new Set(classroom.quizzes.map((q) => q.quizId)));
  const publishedLessonNoteKeys = new Set(classroom.lessons.map((l) => `lesson:${l.lessonId}`));
  const publishedFlashCardDeckIds = classroom.flashCards.map((f) => f.flashCardDeckId);

  const [coinRows, correctFlashCardRows, quizAttemptRows] = await Promise.all([
    studentIds.length > 0
      ? prisma.coinTransaction.findMany({
          where: {
            classroomId,
            userId: { in: studentIds },
            ...(since ? { createdAt: { gte: since } } : {}),
          },
          select: { userId: true, source: true, coins: true, note: true },
        })
      : Promise.resolve([]),
    studentIds.length > 0 && publishedFlashCardDeckIds.length > 0
      ? prisma.flashCardAttempt.findMany({
          where: {
            classroomId,
            userId: { in: studentIds },
            flashCardDeckId: { in: publishedFlashCardDeckIds },
            isCorrect: true,
            ...(since ? { createdAt: { gte: since } } : {}),
          },
          select: {
            userId: true,
            flashCardDeckId: true,
            questionId: true,
            dayKey: true,
          },
        })
      : Promise.resolve([]),
    studentIds.length > 0 && quizIds.length > 0
      ? prisma.classroomQuizAttempt.findMany({
          where: {
            quizId: { in: quizIds },
            userId: { in: studentIds },
            ...(since ? { completedAt: { gte: since } } : {}),
          },
          select: { userId: true, quizId: true, score: true },
        })
      : Promise.resolve([]),
  ]);

  // Aggregate coins per student
  const flashCardCoinsMap = new Map<string, number>();
  const diyQuizCoinsMap = new Map<string, number>();
  const lessonCoinsMap = new Map<string, number>();
  const practicalCoinsMap = new Map<string, number>();
  for (const row of coinRows) {
    if (row.source === "FLASHCARD") {
      flashCardCoinsMap.set(row.userId, (flashCardCoinsMap.get(row.userId) ?? 0) + row.coins);
    } else if (row.source === "DIY_QUIZ") {
      diyQuizCoinsMap.set(row.userId, (diyQuizCoinsMap.get(row.userId) ?? 0) + row.coins);
    } else if (row.source === "LESSON") {
      if (row.note && !publishedLessonNoteKeys.has(row.note)) continue;
      lessonCoinsMap.set(row.userId, (lessonCoinsMap.get(row.userId) ?? 0) + row.coins);
    } else if (row.source === "PRACTICAL") {
      practicalCoinsMap.set(row.userId, (practicalCoinsMap.get(row.userId) ?? 0) + row.coins);
    }
  }

  // Unique correct flash cards per day per student
  const uniqueCorrectByStudent = new Map<string, Set<string>>();
  for (const row of correctFlashCardRows) {
    let set = uniqueCorrectByStudent.get(row.userId);
    if (!set) {
      set = new Set<string>();
      uniqueCorrectByStudent.set(row.userId, set);
    }
    set.add(`${row.dayKey}::${row.flashCardDeckId}::${row.questionId}`);
  }

  // Best score per (student, tutor-assigned quiz)
  const bestQuizScoreMap = new Map<string, Map<string, number>>();
  for (const row of quizAttemptRows) {
    let quizMap = bestQuizScoreMap.get(row.userId);
    if (!quizMap) {
      quizMap = new Map<string, number>();
      bestQuizScoreMap.set(row.userId, quizMap);
    }
    const prev = quizMap.get(row.quizId) ?? 0;
    if (row.score > prev) quizMap.set(row.quizId, row.score);
  }

  // Map userId -> group info
  const userGroupMap = new Map<string, { id: string; name: string }>();
  for (const group of classroom.studyGroups) {
    for (const member of group.members) {
      userGroupMap.set(member.userId, { id: group.id, name: group.name });
    }
  }

  const individualAll: IndividualLeaderboardEntry[] = studentMembers.map((m) => {
    const fcCoins = flashCardCoinsMap.get(m.userId) ?? 0;
    const diyCoins = diyQuizCoinsMap.get(m.userId) ?? 0;
    const lessonCoins = lessonCoinsMap.get(m.userId) ?? 0;
    const practicalCoins = practicalCoinsMap.get(m.userId) ?? 0;
    const coins = fcCoins + diyCoins + lessonCoins + practicalCoins;
    const correctFlashCards = uniqueCorrectByStudent.get(m.userId)?.size ?? 0;
    const quizMap = bestQuizScoreMap.get(m.userId);
    let quizBestScore = 0;
    if (quizMap) {
      quizMap.forEach((s) => { quizBestScore += s; });
    }
    const totalScore = coins + quizBestScore;
    const grp = userGroupMap.get(m.userId) ?? null;

    const displayStudentId = formatStudentDisplayId(m.user.studentId, m.userId);
    return {
      rank: 0,
      userId: m.userId,
      studentId: displayStudentId,
      name: m.user.name?.trim() || displayStudentId,
      coins,
      flashCardCoins: fcCoins,
      diyQuizCoins: diyCoins,
      lessonCoins,
      practicalCoins,
      quizBestScore,
      correctFlashCards,
      totalScore,
      groupId: grp?.id ?? null,
      groupName: grp?.name ?? null,
    };
  });

  individualAll.sort((a, b) => {
    if (b.totalScore !== a.totalScore) return b.totalScore - a.totalScore;
    return a.studentId.localeCompare(b.studentId, undefined, { numeric: true, sensitivity: "base" });
  });

  individualAll.forEach((entry, idx) => {
    entry.rank = idx + 1;
  });

  const entryByUserId = new Map(individualAll.map((e) => [e.userId, e]));

  const groupsAll: GroupLeaderboardEntry[] = classroom.studyGroups.map((group) => {
    const members: GroupLeaderboardMember[] = group.members.map((m) => {
      const stats = entryByUserId.get(m.userId);
      return {
        userId: m.userId,
        studentId: formatStudentDisplayId(m.user.studentId, m.userId),
        name: m.user.name || formatStudentDisplayId(m.user.studentId, m.userId),
        role: m.role,
        totalScore: stats?.totalScore ?? 0,
        coins: stats?.coins ?? 0,
        quizBestScore: stats?.quizBestScore ?? 0,
      };
    });
    const memberCount = members.length;
    const totalScore = members.reduce((sum, m) => sum + m.totalScore, 0);
    const avgScore = memberCount > 0 ? Math.round((totalScore / memberCount) * 10) / 10 : 0;

    return {
      rank: 0,
      id: group.id,
      name: group.name,
      description: group.description ?? "",
      createdById: group.createdById,
      memberCount,
      totalScore,
      avgScore,
      members,
    };
  });

  groupsAll.sort((a, b) => {
    if (b.avgScore !== a.avgScore) return b.avgScore - a.avgScore;
    return a.name.localeCompare(b.name, undefined, { sensitivity: "base" });
  });

  groupsAll.forEach((g, idx) => {
    g.rank = idx + 1;
  });

  const totalActiveStudents = studentMembers.length;

  return {
    classroomId: classroom.id,
    classroomName: classroom.name,
    subject: classroom.subject,
    timeframe,
    settings: {
      flashCardCoins: classroom.leaderboardFlashCardCoins,
      flashCardBatch: Math.max(1, classroom.leaderboardFlashCardBatch),
      diyQuizCoins: classroom.leaderboardDiyQuizCoins,
      lessonCoins: classroom.leaderboardLessonCoins,
      practicalExercisesCoins: classroom.leaderboardPracticalExercisesCoins,
      practicalSolutionsCoins: classroom.leaderboardPracticalSolutionsCoins,
    },
    totalActiveStudents,
    maxGroups: MAX_STUDY_GROUPS_PER_CLASSROOM,
    maxGroupSize: computeMaxGroupSize(totalActiveStudents),
    individualTop5: individualAll.slice(0, 5),
    individualAll,
    groupsTop5: groupsAll.slice(0, 5),
    groupsAll,
  };
}
