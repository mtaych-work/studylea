// Change history
// - 2026-12-23: Restricted student lesson-progress updates to lessons visible to the signed-in role.
// - 2026-12-21: Awarded tutor-configured Lesson Completion Coins once per lesson per classroom.
// - 2026-12-15: Added student lesson-progress updates.

import { getActiveSession } from "@/lib/account-access";
import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { visibleLessonsWhereForSession } from "@/lib/tutor-classrooms";
import { awardLessonCompletionCoins } from "@/lib/lesson-coins";

export async function POST(request: Request, { params }: { params: { id: string } }) {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Login required." }, { status: 401 });
  let body: { completed?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }
  const completed = body.completed === true;
  const lesson = await prisma.lesson.findFirst({
    where: { id: params.id, ...visibleLessonsWhereForSession(session) },
    select: { id: true },
  });
  if (!lesson) return NextResponse.json({ error: "Lesson not found." }, { status: 404 });

  await prisma.progress.upsert({
    where: { userId_lessonId: { lessonId: params.id, userId: session.user.id } },
    update: { completed, completedAt: completed ? new Date() : null },
    create: { lessonId: params.id, userId: session.user.id, completed, completedAt: completed ? new Date() : null },
  });

  const coinsEarned = completed ? await awardLessonCompletionCoins(session.user.id, params.id) : 0;

  return NextResponse.json({ ok: true, coinsEarned });
}
