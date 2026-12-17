/*
 * Change history
 * - 2026-12-14: New admin route. Moves the lessons of a source group to the trash (recoverable) and removes
 *   each source record that no longer has any lessons, so a deleted source does not reappear through its header.
 */

import { NextResponse } from "next/server";
import { getActiveSession } from "@/lib/account-access";
import prisma from "@/lib/prisma";
import { moveLessonToTrash } from "@/lib/lesson-trash";

/**
 * Trashes the given lessons (published ones included, as the lesson delete does) and then deletes the
 * source records they belonged to, once no lesson still points at them.
 */
export async function POST(req: Request) {
  const session = await getActiveSession();
  if (!session || session.user.role !== "ADMIN") return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const body = await req.json().catch(() => null);
    const lessonIds: string[] = Array.isArray(body?.lessonIds)
      ? Array.from(new Set(body.lessonIds.filter((id: unknown): id is string => typeof id === "string" && id.length > 0)))
      : [];
    if (lessonIds.length === 0) return NextResponse.json({ error: "Choose a source to delete." }, { status: 400 });

    const lessons = await prisma.lesson.findMany({ where: { id: { in: lessonIds } }, select: { id: true, sourceId: true } });
    const sourceIds = Array.from(new Set(lessons.map((lesson) => lesson.sourceId).filter((id): id is string => Boolean(id))));

    let trashed = 0;
    for (const lesson of lessons) {
      if (await moveLessonToTrash(lesson.id, session.user.id, { includePublished: true })) trashed += 1;
    }

    let removedSources = 0;
    for (const sourceId of sourceIds) {
      const remaining = await prisma.lesson.count({ where: { sourceId } });
      if (remaining === 0) {
        await prisma.source.delete({ where: { id: sourceId } });
        removedSources += 1;
      }
    }

    return NextResponse.json({ success: true, trashed, removedSources });
  } catch (error) {
    console.error("Source delete failed:", error);
    return NextResponse.json({ error: "Could not delete the source." }, { status: 500 });
  }
}
