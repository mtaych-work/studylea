// Change history
// - 2026-12-23: Restricted lesson progress updates to lessons visible to the signed-in role.
import { getActiveSession } from "@/lib/account-access";
import { visibleLessonsWhereForSession } from "@/lib/tutor-classrooms";
import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { awardLessonCompletionCoins } from "@/lib/lesson-coins";

export async function POST(req: Request) {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const { lessonId } = await req.json();
    if (typeof lessonId !== "string" || !lessonId) {
      return NextResponse.json({ error: "Lesson id is required" }, { status: 400 });
    }
    const lesson = await prisma.lesson.findFirst({
      where: { id: lessonId, ...visibleLessonsWhereForSession(session) },
      select: { id: true },
    });
    if (!lesson) return NextResponse.json({ error: "Lesson not found" }, { status: 404 });

    const progress = await prisma.progress.upsert({
      where: { userId_lessonId: { userId: session.user.id, lessonId } },
      create: { userId: session.user.id, lessonId, completed: true, completedAt: new Date() },
      update: { completed: true, completedAt: new Date() },
    });
    const coinsEarned = await awardLessonCompletionCoins(session.user.id, lessonId);
    return NextResponse.json({ progress, coinsEarned });
  } catch (error) {
    console.error("Save lesson progress error:", error);
    return NextResponse.json({ error: "Could not save lesson progress" }, { status: 500 });
  }
}
