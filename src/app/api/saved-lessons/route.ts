// Change history
// - 2026-12-23: Scoped saved lesson ids and saves to lessons visible to the signed-in role.
import { getActiveSession } from "@/lib/account-access";
import { visibleLessonsWhereForSession } from "@/lib/tutor-classrooms";
import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";

const MAX_IDS_PER_REQUEST = 500;

async function listSavedLessonIds(session: { user: { id: string; role?: string | null } }) {
  const rows = await prisma.savedLesson.findMany({
    where: { userId: session.user.id, lesson: visibleLessonsWhereForSession(session) },
    select: { lessonId: true },
    orderBy: { createdAt: "asc" },
  });
  return rows.map((row) => row.lessonId);
}

export async function GET() {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    return NextResponse.json({ lessonIds: await listSavedLessonIds(session) });
  } catch (error) {
    console.error("List saved lessons error:", error);
    return NextResponse.json({ error: "Could not load saved lessons" }, { status: 500 });
  }
}

export async function POST(req: Request) {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const { lessonIds } = await req.json();
    if (
      !Array.isArray(lessonIds) ||
      lessonIds.length === 0 ||
      lessonIds.length > MAX_IDS_PER_REQUEST ||
      !lessonIds.every((id) => typeof id === "string" && id.length > 0)
    ) {
      return NextResponse.json({ error: "Lesson ids are required" }, { status: 400 });
    }

    const lessons = await prisma.lesson.findMany({
      where: { id: { in: lessonIds }, ...visibleLessonsWhereForSession(session) },
      select: { id: true },
    });
    if (lessons.length) {
      await prisma.savedLesson.createMany({
        data: lessons.map((lesson) => ({ userId: session.user.id, lessonId: lesson.id })),
        skipDuplicates: true,
      });
    }
    return NextResponse.json({ lessonIds: await listSavedLessonIds(session) });
  } catch (error) {
    console.error("Save lesson error:", error);
    return NextResponse.json({ error: "Could not save lesson" }, { status: 500 });
  }
}
