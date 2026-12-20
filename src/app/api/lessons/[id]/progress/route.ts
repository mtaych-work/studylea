// Change history
// - 2026-12-21: Awarded tutor-configured Lesson Completion Coins once per lesson per classroom.
// - 2026-12-15: Added student lesson-progress updates.

import { getServerSession } from "next-auth";
import { NextResponse } from "next/server";
import { authOptions } from "@/lib/auth";
import prisma from "@/lib/prisma";
import { awardLessonCompletionCoins } from "@/lib/lesson-coins";

export async function POST(request: Request, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "Login required." }, { status: 401 });
  const body = await request.json();
  const completed = body.completed === true;

  await prisma.progress.upsert({
    where: { userId_lessonId: { lessonId: params.id, userId: session.user.id } },
    update: { completed, completedAt: completed ? new Date() : null },
    create: { lessonId: params.id, userId: session.user.id, completed, completedAt: completed ? new Date() : null },
  });

  const coinsEarned = completed ? await awardLessonCompletionCoins(session.user.id, params.id) : 0;

  return NextResponse.json({ ok: true, coinsEarned });
}
