// Change history
// - 2026-12-23: Extended admin bypass to classroom edit and delete operations while tutors remain scoped to owned classrooms.
// - 2026-12-17: Added tutor classroom detail, edit, and delete API.

import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { accessibleClassroomWhere, getTutorSession, isAdminRole } from "@/lib/tutor-classrooms";

type Context = { params: { id: string } };

async function ownedClassroom(id: string, tutorId: string, isAdmin: boolean) {
  const user = { id: tutorId, role: isAdmin ? "ADMIN" : "TUTOR" };
  return prisma.classroom.findFirst({ where: accessibleClassroomWhere(user, id) });
}

const classroomDetailInclude = {
  Class: { select: { id: true, name: true, description: true } },
  members: {
    include: { user: { select: { id: true, name: true, email: true, studentId: true, role: true, mustChangePassword: true } } },
    orderBy: { joinedAt: "asc" as const },
  },
  lessons: { include: { lesson: { select: { id: true, title: true, urlKey: true } } } },
  quizzes: { include: { quiz: { select: { id: true, title: true } } } },
};

export async function GET(_request: Request, { params }: Context) {
  const session = await getTutorSession();
  if (!session) return NextResponse.json({ error: "Tutor access required." }, { status: 403 });
  const classroom = await prisma.classroom.findFirst({
    where: session.user.role === "ADMIN" ? { id: params.id } : { id: params.id, createdById: session.user.id },
    include: classroomDetailInclude,
  });
  if (!classroom) return NextResponse.json({ error: "Classroom not found." }, { status: 404 });
  return NextResponse.json({ classroom });
}

export async function PATCH(request: Request, { params }: Context) {
  const session = await getTutorSession();
  if (!session) return NextResponse.json({ error: "Tutor access required." }, { status: 403 });
  if (!(await ownedClassroom(params.id, session.user.id, isAdminRole(session.user.role)))) {
    return NextResponse.json({ error: "Classroom not found." }, { status: 404 });
  }

  try {
    const body = await request.json();
    const data: { name?: string; subject?: string; description?: string | null; classId?: string | null } = {};
    if (typeof body.name === "string") {
      const name = body.name.trim();
      if (!name) return NextResponse.json({ error: "Classroom is required." }, { status: 400 });
      data.name = name.slice(0, 200);
    }
    if (typeof body.subject === "string") {
      const subject = body.subject.trim();
      if (!subject) return NextResponse.json({ error: "Module Code is required." }, { status: 400 });
      data.subject = subject.slice(0, 100);
    }
    if (typeof body.description === "string") data.description = body.description.trim().slice(0, 1000) || null;

    let assignedClassId: string | null | undefined = undefined;
    if (Object.prototype.hasOwnProperty.call(body, "classId")) {
      if (body.classId === null || body.classId === "") {
        assignedClassId = null;
        data.classId = null;
      } else if (typeof body.classId === "string") {
        const nextClassId = body.classId.trim();
        const foundClass = await prisma.class.findUnique({ where: { id: nextClassId }, select: { id: true } });
        if (!foundClass) {
          return NextResponse.json({ error: "The selected class was not found." }, { status: 400 });
        }
        assignedClassId = nextClassId;
        data.classId = nextClassId;
      }
    }

    if (Object.keys(data).length === 0) {
      return NextResponse.json({ error: "No classroom changes were provided." }, { status: 400 });
    }

    const replaceStudents = body.replaceStudents === true;

    const classroom = await prisma.$transaction(async (tx) => {
      await tx.classroom.update({ where: { id: params.id }, data });

      if (typeof assignedClassId === "string") {
        const classStudents = await tx.classMember.findMany({
          where: { classId: assignedClassId, role: "STUDENT", status: "ACTIVE" },
          select: { userId: true },
        });
        const studentUserIds = classStudents.map((s) => s.userId);

        if (replaceStudents) {
          await tx.classroomMember.deleteMany({
            where: {
              classroomId: params.id,
              role: "STUDENT",
              ...(studentUserIds.length > 0 ? { userId: { notIn: studentUserIds } } : {}),
            },
          });
        }

        if (studentUserIds.length > 0) {
          await tx.classroomMember.createMany({
            data: studentUserIds.map((userId) => ({
              userId,
              classroomId: params.id,
              role: "STUDENT",
              status: "ACTIVE",
            })),
            skipDuplicates: true,
          });
        }
      }

      return tx.classroom.findUniqueOrThrow({
        where: { id: params.id },
        include: classroomDetailInclude,
      });
    });

    return NextResponse.json({ classroom });
  } catch (error) {
    console.error("Update classroom error:", error);
    return NextResponse.json({ error: "Could not update classroom." }, { status: 500 });
  }
}

export async function DELETE(_request: Request, { params }: Context) {
  const session = await getTutorSession();
  if (!session) return NextResponse.json({ error: "Tutor access required." }, { status: 403 });
  if (!(await ownedClassroom(params.id, session.user.id, isAdminRole(session.user.role)))) {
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
