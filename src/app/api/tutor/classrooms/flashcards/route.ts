import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getTutorSession } from "@/lib/tutor-classrooms";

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
      flashCardsEnabled: true,
      _count: {
        select: {
          questionBanks: { where: { isActive: true } },
          quizzes: { where: { isActive: true, quiz: { status: "PUBLISHED" } } },
        },
      },
    },
    orderBy: [{ name: "asc" }, { createdAt: "desc" }],
  });

  return NextResponse.json({
    classrooms: classrooms.map((c) => ({
      id: c.id,
      name: c.name,
      subject: c.subject,
      flashCardsEnabled: c.flashCardsEnabled,
      activeBankCount: c._count.questionBanks,
      publishedQuizCount: c._count.quizzes,
    })),
  });
}

export async function PUT(request: Request) {
  const session = await getTutorSession();
  if (!session) return NextResponse.json({ error: "Tutor access required." }, { status: 403 });

  try {
    const body = await request.json();
    const classroomId = typeof body.classroomId === "string" ? body.classroomId.trim() : "";
    const enabled = body.enabled === true;

    if (!classroomId) {
      return NextResponse.json({ error: "Classroom ID is required." }, { status: 400 });
    }

    const isAdmin = session.user.role === "ADMIN";
    const existing = await prisma.classroom.findFirst({
      where: isAdmin ? { id: classroomId } : { id: classroomId, createdById: session.user.id },
      select: { id: true },
    });
    if (!existing) {
      return NextResponse.json({ error: "Classroom not found." }, { status: 404 });
    }

    const updated = await prisma.classroom.update({
      where: { id: classroomId },
      data: { flashCardsEnabled: enabled },
      select: { id: true, name: true, flashCardsEnabled: true },
    });

    return NextResponse.json({ classroom: updated });
  } catch (err) {
    console.error("Update classroom flash cards setting error:", err);
    return NextResponse.json({ error: "Could not update Flash Cards setting." }, { status: 500 });
  }
}
