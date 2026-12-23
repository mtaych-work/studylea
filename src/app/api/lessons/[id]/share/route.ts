/**
 * Creates (or returns the existing active) shared link for one lesson, for the signed-in learner.
 * PUT is used because this changes server state. The friend's link itself is a GET page on a random token.
 *
 * Change history:
 * - 2026-12-23: Restricted lesson sharing to lessons visible to the signed-in role.
 * - Created: PUT /api/lessons/[id]/share, enforcing the admin enable switch, link lifetime, and per-user limit.
 * - Changed: disabled links are ignored for reuse and the limit; lifetime counters (Lesson.timesShared, User.sharesCreated) increase with each new link.
 */
import { getActiveSession } from "@/lib/account-access";
import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { createShareToken, deleteExpiredSharedLessons, getLessonShareSettings } from "@/lib/lesson-sharing";
import { visibleLessonsWhereForSession } from "@/lib/tutor-classrooms";

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Returns the active share link for a published lesson, creating one if needed.
 * Reuses an active link for the same lesson, and refuses new links once the learner reaches the limit.
 */
export async function PUT(req: Request, { params }: { params: { id: string } }) {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const settings = await getLessonShareSettings();
    if (!settings.enabled) {
      return NextResponse.json({ error: "Lesson sharing is turned off." }, { status: 403 });
    }

    const lesson = await prisma.lesson.findFirst({
      where: { id: params.id, ...visibleLessonsWhereForSession(session) },
      select: { id: true },
    });
    if (!lesson) return NextResponse.json({ error: "Lesson not found" }, { status: 404 });

    const now = new Date();
    await deleteExpiredSharedLessons(now);
    const origin = new URL(req.url).origin;
    const userId = session.user.id;

    const existing = await prisma.sharedLesson.findFirst({
      where: { userId, lessonId: lesson.id, expiresAt: { gt: now }, disabledAt: null },
      select: { token: true, expiresAt: true },
    });
    if (existing) {
      return NextResponse.json({ url: `${origin}/shared/${existing.token}`, expiresAt: existing.expiresAt });
    }

    const activeCount = await prisma.sharedLesson.count({
      where: { userId, expiresAt: { gt: now }, disabledAt: null },
    });
    if (activeCount >= settings.limitPerUser) {
      return NextResponse.json(
        { error: `You can have up to ${settings.limitPerUser} shared lessons at a time. Wait for one to expire before sharing another.` },
        { status: 409 }
      );
    }

    // The lifetime counters are bumped in the same transaction so they never drop when expired rows are deleted.
    const [share] = await prisma.$transaction([
      prisma.sharedLesson.create({
        data: {
          token: createShareToken(),
          lessonId: lesson.id,
          userId,
          expiresAt: new Date(now.getTime() + settings.days * DAY_MS),
        },
        select: { token: true, expiresAt: true },
      }),
      prisma.lesson.update({ where: { id: lesson.id }, data: { timesShared: { increment: 1 } } }),
      prisma.user.update({ where: { id: userId }, data: { sharesCreated: { increment: 1 } } }),
    ]);
    return NextResponse.json({ url: `${origin}/shared/${share.token}`, expiresAt: share.expiresAt });
  } catch (error) {
    console.error("Create shared lesson error:", error);
    return NextResponse.json({ error: "Could not create the shared link" }, { status: 500 });
  }
}
