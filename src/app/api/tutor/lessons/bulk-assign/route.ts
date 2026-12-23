// Change history
// - 2026-12-23: Made classroom ownership validation admin-aware.
import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getTutorSession, isAdminRole, normalizeClassroomIds, ownedClassroomIds } from "@/lib/tutor-classrooms";

/**
 * Bulk assigns (or unassigns) the selected lessons to/from one classroom owned by the tutor.
 * Body: { ids: string[], classroomId: string, action?: "assign" | "unassign" }
 */
export async function POST(request: Request) {
  const session = await getTutorSession();
  if (!session) return NextResponse.json({ error: "Tutor access required." }, { status: 403 });

  try {
    const body = await request.json().catch(() => ({}));
    const ids: string[] = Array.isArray(body.ids)
      ? (Array.from(new Set(body.ids.filter((id: unknown): id is string => typeof id === "string" && id.length > 0))) as string[]).slice(0, 500)
      : [];
    const action = body.action === "unassign" ? "unassign" : "assign";
    const classroomIds = normalizeClassroomIds([body.classroomId]);

    if (ids.length === 0) return NextResponse.json({ error: "Select at least one lesson." }, { status: 400 });
    if (classroomIds.length !== 1) return NextResponse.json({ error: "Choose a classroom." }, { status: 400 });

    const isAdmin = isAdminRole(session.user.role);
    const owned = await ownedClassroomIds(session.user.id, classroomIds, { isAdmin });
    if (owned.length !== 1) {
      return NextResponse.json({ error: "Classroom not found." }, { status: 404 });
    }
    const classroomId = owned[0];

    const lessons = await prisma.lesson.findMany({
      where: isAdmin ? { id: { in: ids } } : { id: { in: ids }, createdById: session.user.id },
      select: { id: true },
    });
    const lessonIds = lessons.map((l) => l.id);
    if (lessonIds.length === 0) return NextResponse.json({ error: "No matching lessons were found." }, { status: 404 });

    if (action === "assign") {
      const result = await prisma.classroomLesson.createMany({
        data: lessonIds.map((lessonId) => ({ classroomId, lessonId })),
        skipDuplicates: true,
      });
      return NextResponse.json({ action, affected: result.count, alreadyAssigned: lessonIds.length - result.count, lessonIds });
    }

    const result = await prisma.classroomLesson.deleteMany({ where: { classroomId, lessonId: { in: lessonIds } } });
    return NextResponse.json({ action, affected: result.count, alreadyAssigned: 0, lessonIds });
  } catch (error) {
    console.error("Bulk assign lessons error:", error);
    return NextResponse.json({ error: "Could not update lesson assignments." }, { status: 500 });
  }
}
