import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getTutorSession, ownedClassroomIds } from "@/lib/tutor-classrooms";

type Context = { params: { id: string } };

function parseOptionalDate(value: unknown): Date | null {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value !== "string") return null;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

async function verifyOwnership(quizId: string, classroomId: string, userId: string, role: string) {
  const quiz = await prisma.quiz.findFirst({
    where: role === "ADMIN" ? { id: quizId } : { id: quizId, createdById: userId },
    select: { id: true },
  });
  if (!quiz) return false;
  if (role === "ADMIN") {
    const classroom = await prisma.classroom.findUnique({ where: { id: classroomId }, select: { id: true } });
    return Boolean(classroom);
  }
  const owned = await ownedClassroomIds(userId, [classroomId]);
  return owned.length === 1;
}

/** Assigns or updates a quiz assignment for one classroom (isActive, availableFrom, availableUntil). */
export async function POST(request: Request, { params }: Context) {
  const session = await getTutorSession();
  if (!session) return NextResponse.json({ error: "Tutor access required." }, { status: 403 });

  try {
    const body = await request.json();
    const classroomId = typeof body.classroomId === "string" ? body.classroomId.trim() : "";
    if (!classroomId) return NextResponse.json({ error: "Classroom is required." }, { status: 400 });

    if (!(await verifyOwnership(params.id, classroomId, session.user.id, session.user.role))) {
      return NextResponse.json({ error: "Quiz or classroom not found." }, { status: 404 });
    }

    const isActive = typeof body.isActive === "boolean" ? body.isActive : true;
    const availableFrom = parseOptionalDate(body.availableFrom);
    const availableUntil = parseOptionalDate(body.availableUntil);

    if (availableFrom && availableUntil && availableUntil <= availableFrom) {
      return NextResponse.json({ error: "End date must be after start date." }, { status: 400 });
    }

    const assignment = await prisma.classroomQuiz.upsert({
      where: { classroomId_quizId: { classroomId, quizId: params.id } },
      create: { classroomId, quizId: params.id, isActive, availableFrom, availableUntil },
      update: { isActive, availableFrom, availableUntil },
      include: { classroom: { select: { id: true, name: true } } },
    });

    if (isActive) {
      await prisma.quiz.updateMany({
        where: { id: params.id, status: { not: "PUBLISHED" } },
        data: { status: "PUBLISHED" },
      });
    }

    return NextResponse.json({ assignment });
  } catch (error) {
    console.error("Assign quiz error:", error);
    return NextResponse.json({ error: "Could not save classroom assignment." }, { status: 500 });
  }
}

export async function PATCH(request: Request, context: Context) {
  return POST(request, context);
}

/** Removes a quiz assignment from one classroom. */
export async function DELETE(request: Request, { params }: Context) {
  const session = await getTutorSession();
  if (!session) return NextResponse.json({ error: "Tutor access required." }, { status: 403 });

  try {
    const url = new URL(request.url);
    let classroomId = url.searchParams.get("classroomId")?.trim() || "";
    if (!classroomId) {
      const body = await request.json().catch(() => null);
      if (body && typeof body.classroomId === "string") classroomId = body.classroomId.trim();
    }
    if (!classroomId) return NextResponse.json({ error: "Classroom is required." }, { status: 400 });

    if (!(await verifyOwnership(params.id, classroomId, session.user.id, session.user.role))) {
      return NextResponse.json({ error: "Quiz or classroom not found." }, { status: 404 });
    }

    await prisma.classroomQuiz.deleteMany({
      where: { quizId: params.id, classroomId },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Remove quiz assignment error:", error);
    return NextResponse.json({ error: "Could not remove classroom assignment." }, { status: 500 });
  }
}
