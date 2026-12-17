// Change history
// - 2026-12-17: Added teacher classroom list and create API for the classroom management module.

import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getTeacherSession } from "@/lib/teacher-classrooms";

const classroomInclude = {
  members: {
    include: { user: { select: { id: true, name: true, email: true, studentId: true, role: true, mustChangePassword: true } } },
    orderBy: { joinedAt: "asc" as const },
  },
  _count: { select: { members: true, lessons: true, quizzes: true } },
};

export async function GET() {
  const session = await getTeacherSession();
  if (!session) return NextResponse.json({ error: "Teacher access required." }, { status: 403 });

  const classrooms = await prisma.classroom.findMany({
    where: { createdById: session.user.id },
    include: classroomInclude,
    orderBy: { createdAt: "desc" },
  });
  return NextResponse.json({ classrooms });
}

export async function POST(request: Request) {
  const session = await getTeacherSession();
  if (!session) return NextResponse.json({ error: "Teacher access required." }, { status: 403 });

  try {
    const body = await request.json();
    const name = typeof body.name === "string" ? body.name.trim() : "";
    const subject = typeof body.subject === "string" ? body.subject.trim() : "";
    const description = typeof body.description === "string" ? body.description.trim() : "";
    const gradeRange = typeof body.gradeRange === "string" ? body.gradeRange.trim() : "";

    if (!name) return NextResponse.json({ error: "Classroom name is required." }, { status: 400 });
    if (!subject) return NextResponse.json({ error: "Subject is required." }, { status: 400 });

    const classroom = await prisma.$transaction(async (tx) => {
      const created = await tx.classroom.create({
        data: {
          name: name.slice(0, 120),
          subject: subject.slice(0, 100),
          description: description ? description.slice(0, 1000) : null,
          gradeRange: gradeRange ? gradeRange.slice(0, 60) : null,
          createdById: session.user.id,
        },
      });
      await tx.classroomMember.create({
        data: {
          userId: session.user.id,
          classroomId: created.id,
          role: "TEACHER_ASSISTANT",
          status: "ACTIVE",
        },
      });
      return tx.classroom.findUniqueOrThrow({ where: { id: created.id }, include: classroomInclude });
    });

    return NextResponse.json({ classroom }, { status: 201 });
  } catch (error) {
    console.error("Create classroom error:", error);
    return NextResponse.json({ error: "Could not create classroom." }, { status: 500 });
  }
}
