import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getTutorSession } from "@/lib/tutor-classrooms";
import {
  LESSON_EXPORT_FORMAT,
  LESSON_EXPORT_VERSION,
  type ExportedLesson,
  type LessonExportPayload,
} from "@/lib/lesson-export";

export const maxDuration = 60;

function slugify(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "lessons";
}

/** Exports the selected lessons (owned by the tutor) as a downloadable JSON file. */
export async function POST(request: Request) {
  const session = await getTutorSession();
  if (!session) return NextResponse.json({ error: "Tutor access required." }, { status: 403 });

  try {
    const body = await request.json().catch(() => ({}));
    const ids: string[] = Array.isArray(body.ids)
      ? Array.from(new Set(body.ids.filter((id: unknown): id is string => typeof id === "string" && id.length > 0))).slice(0, 200) as string[]
      : [];
    if (ids.length === 0) {
      return NextResponse.json({ error: "Select at least one lesson to export." }, { status: 400 });
    }

    const isAdmin = session.user.role === "ADMIN";
    const lessons = await prisma.lesson.findMany({
      where: isAdmin ? { id: { in: ids } } : { id: { in: ids }, createdById: session.user.id },
      include: {
        category: { select: { name: true } },
        contents: { orderBy: { order: "asc" } },
        classrooms: { include: { classroom: { select: { name: true } } } },
      },
    });
    if (lessons.length === 0) {
      return NextResponse.json({ error: "No matching lessons were found." }, { status: 404 });
    }

    const exported: ExportedLesson[] = lessons.map((l) => ({
      title: l.title,
      categoryName: l.category.name,
      summary: l.summary ?? "",
      description: l.description ?? "",
      content: l.content,
      difficulty: l.difficulty,
      estimatedMinutes: l.estimatedMinutes,
      isPublished: l.isPublished,
      coverImageUrl: l.coverImageUrl ?? null,
      headerPromptDraft: l.headerPromptDraft ?? null,
      visualPromptDraft: l.visualPromptDraft ?? null,
      contents: l.contents.map((c) => ({ type: c.type, content: c.content, order: c.order })),
      classroomNames: l.classrooms.map((c) => c.classroom.name),
    }));

    const payload: LessonExportPayload = {
      format: LESSON_EXPORT_FORMAT,
      version: LESSON_EXPORT_VERSION,
      exportedAt: new Date().toISOString(),
      lessonCount: exported.length,
      lessons: exported,
    };

    const baseName = exported.length === 1 ? slugify(exported[0].title) : `${exported.length}-lessons`;
    const stamp = new Date().toISOString().slice(0, 10);
    const fileName = `studylea-lessons-${baseName}-${stamp}.json`;

    return new NextResponse(JSON.stringify(payload, null, 2), {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="${fileName}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    console.error("Export lessons error:", error);
    return NextResponse.json({ error: "Could not export lessons." }, { status: 500 });
  }
}
