import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getTutorSession } from "@/lib/tutor-classrooms";

export const dynamic = "force-dynamic";

export async function GET() {
  const session = await getTutorSession();
  if (!session) return NextResponse.json({ error: "Tutor access required." }, { status: 403 });

  const isAdmin = session.user.role === "ADMIN";
  const classrooms = await prisma.classroom.findMany({
    where: isAdmin ? {} : { createdById: session.user.id },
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
      _count: {
        select: {
          members: { where: { status: "ACTIVE", user: { role: "STUDENT" } } },
          studyGroups: true,
        },
      },
    },
    orderBy: { name: "asc" },
  });

  const first = classrooms[0];
  const settings = {
    leaderboardFlashCardCoins: first?.leaderboardFlashCardCoins ?? 10,
    leaderboardFlashCardBatch: first?.leaderboardFlashCardBatch ?? 5,
    leaderboardDiyQuizCoins: first?.leaderboardDiyQuizCoins ?? 5,
    leaderboardLessonCoins: first?.leaderboardLessonCoins ?? 5,
    leaderboardPracticalExercisesCoins: first?.leaderboardPracticalExercisesCoins ?? 5,
    leaderboardPracticalSolutionsCoins: first?.leaderboardPracticalSolutionsCoins ?? 5,
  };

  return NextResponse.json({ settings, classrooms });
}

export async function PUT(request: Request) {
  const session = await getTutorSession();
  if (!session) return NextResponse.json({ error: "Tutor access required." }, { status: 403 });

  try {
    const body = await request.json();
    const isAdmin = session.user.role === "ADMIN";

    const clampInt = (val: unknown, min: number, max: number, fallback: number) => {
      const n = Math.floor(Number(val));
      if (!Number.isFinite(n)) return fallback;
      return Math.max(min, Math.min(max, n));
    };

    const flashCardCoins = clampInt(body.leaderboardFlashCardCoins, 0, 1000, 10);
    const flashCardBatch = clampInt(body.leaderboardFlashCardBatch, 1, 100, 5);
    const diyQuizCoins = clampInt(body.leaderboardDiyQuizCoins, 0, 1000, 5);
    const lessonCoins = clampInt(body.leaderboardLessonCoins, 0, 1000, 5);
    const practicalExercisesCoins = clampInt(body.leaderboardPracticalExercisesCoins, 0, 1000, 5);
    const practicalSolutionsCoins = clampInt(body.leaderboardPracticalSolutionsCoins, 0, 1000, 5);

    const result = await prisma.classroom.updateMany({
      where: isAdmin ? {} : { createdById: session.user.id },
      data: {
        leaderboardFlashCardCoins: flashCardCoins,
        leaderboardFlashCardBatch: flashCardBatch,
        leaderboardDiyQuizCoins: diyQuizCoins,
        leaderboardLessonCoins: lessonCoins,
        leaderboardPracticalExercisesCoins: practicalExercisesCoins,
        leaderboardPracticalSolutionsCoins: practicalSolutionsCoins,
      },
    });

    return NextResponse.json({
      updatedCount: result.count,
      settings: {
        leaderboardFlashCardCoins: flashCardCoins,
        leaderboardFlashCardBatch: flashCardBatch,
        leaderboardDiyQuizCoins: diyQuizCoins,
        leaderboardLessonCoins: lessonCoins,
        leaderboardPracticalExercisesCoins: practicalExercisesCoins,
        leaderboardPracticalSolutionsCoins: practicalSolutionsCoins,
      },
    });
  } catch (err) {
    console.error("Update leaderboard settings error:", err);
    return NextResponse.json({ error: "Could not save leaderboard settings." }, { status: 500 });
  }
}
