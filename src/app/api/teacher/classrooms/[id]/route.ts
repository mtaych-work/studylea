// Change history
// - 2026-12-17: Added teacher classroom detail, edit, and delete API.

import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getTeacherSession } from "@/lib/teacher-classrooms";

type Context = { params: { id: string } };

async function ownedClassroom(id: string, teacherId: string) {
  return prisma.classroom.findFirst({ where: { id, createdById: teacherId } });
}

export async function GET(_request: Request, { params }: Context) {
  const session = await getTeacherSession();
  if (!session) return NextResponse.json({ error: "Teacher access required." }, { status: 403 });
  const classroom = await prisma.classroom.findFirst({
    where: { id: params.id, createdById: session.user.id },
    include: {
      members: {
        include: { user: { select: { id: true, name: true, email: true, studentId: true, role: true, mustChangePassword: true } } },
        orderBy: { joinedAt: "asc" },
      },
      lessons: { include: { lesson: { select: { id: true, title: true, urlKey: true } } } },
      quizzes: { include: { quiz: { select: { id: true, title: true } } } },
    },
  });
  if (!classroom) return NextResponse.json({ error: "Classroom not found." }, { status: 404 });
  return NextResponse.json({ classroom });
}

export async function PATCH(request: Request, { params }: Context) {
  const session = await getTeacherSession();
  if (!session) return NextResponse.json({ error: "Teacher access required." }, { status: 403 });
  if (!(await ownedClassroom(params.id, session.user.id))) {
    return NextResponse.json({ error: "Classroom not found." }, { status: 404 });
  }

  try {
    const body = await request.json();
    const data: { name?: string; subject?: string; description?: string | null; gradeRange?: string | null } = {};
    if (typeof body.name === "string") {
      const name = body.name.trim();
      if (!name) return NextResponse.json({ error: "Classroom name is required." }, { status: 400 });
      data.name = name.slice(0, 120);
    }
    if (typeof body.subject === "string") {
      const subject = body.subject.trim();
      if (!subject) return NextResponse.json({ error: "Subject is required." }, { status: 400 });
      data.subject = subject.slice(0, 100);
    }
    if (typeof body.description === "string") data.description = body.description.trim().slice(0, 1000) || null;
    if (typeof body.gradeRange === "string") data.gradeRange = body.gradeRange.trim().slice(0, 60) || null;
    if (Object.keys(data).length === 0) {
      return NextResponse.json({ error: "No classroom changes were provided." }, { status: 400 });
    }

    const classroom = await prisma.classroom.update({ where: { id: params.id }, data });
    return NextResponse.json({ classroom });
  } catch (error) {
    console.error("Update classroom error:", error);
    return NextResponse.json({ error: "Could not update classroom." }, { status: 500 });
  }
}

export async function DELETE(_request: Request, { params }: Context) {
  const session = await getTeacherSession();
  if (!session) return NextResponse.json({ error: "Teacher access required." }, { status: 403 });
  if (!(await ownedClassroom(params.id, session.user.id))) {
    return NextResponse.json({ error: "Classroom not found." }, { status: 404 });
  }

  try {
    // Members, assignments, and join rows are removed by cascading relations; student accounts remain.
    await prisma.classroom.delete({ where: { id: params.id } });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Delete classroom error:", error);
    return NextResponse.json({ error: "Could not delete classroom." }, { status: 500 });
  }
}
