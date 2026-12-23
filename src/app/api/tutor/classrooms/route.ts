// Change history
// - 2026-12-23: Assigned the TUTOR role to the creator's classroom membership instead of the legacy assistant role.
// - 2026-12-23: Added admin bypass for classroom listing so admins retain global access while tutors only list their own classrooms.
// - 2026-12-17: Added selectable classes to GET and source class student assignment on POST so a new tutor classroom can inherit active students from an existing class.
// - 2026-12-17: Added tutor classroom list and create API for the classroom management module.

import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getTutorSession, visibleClassroomsWhere } from "@/lib/tutor-classrooms";

const classroomInclude = {
  members: {
    include: { user: { select: { id: true, name: true, email: true, studentId: true, role: true, mustChangePassword: true } } },
    orderBy: { joinedAt: "asc" as const },
  },
  _count: { select: { members: true, lessons: true, quizzes: true } },
};

export async function GET() {
  const session = await getTutorSession();
  if (!session) return NextResponse.json({ error: "Tutor access required." }, { status: 403 });

  const classrooms = await prisma.classroom.findMany({
    where: visibleClassroomsWhere(session.user),
    include: classroomInclude,
    orderBy: { createdAt: "desc" },
  });

  // Every existing class (from the Class model) is selectable as a source roster
  // when creating a new tutor classroom. Only the name and active student count
  // are exposed for the selector.
  const sourceClasses = await prisma.class.findMany({
    select: {
      id: true,
      name: true,
      description: true,
      members: { where: { role: "STUDENT", status: "ACTIVE" }, select: { id: true } },
    },
    orderBy: [{ name: "asc" }, { createdAt: "desc" }],
  });

  const studentUsers = await prisma.user.findMany({
    where: { role: "STUDENT" },
    select: {
      id: true,
      name: true,
      studentId: true,
      email: true,
      classMembers: {
        where: { status: "ACTIVE" },
        select: { class: { select: { name: true } } },
      },
    },
    orderBy: [{ name: "asc" }, { studentId: "asc" }],
  });

  return NextResponse.json({
    classrooms,
    availableClasses: sourceClasses.map(({ members, ...cls }) => ({
      id: cls.id,
      name: cls.name,
      subject: cls.description || "",
      studentCount: members.length,
    })),
    availableStudents: studentUsers.map((s) => ({
      id: s.id,
      name: s.name,
      studentId: s.studentId,
      email: s.email,
      classNames: s.classMembers.map((m) => m.class.name),
    })),
  });
}

export async function POST(request: Request) {
  const session = await getTutorSession();
  if (!session) return NextResponse.json({ error: "Tutor access required." }, { status: 403 });

  try {
    const body = await request.json();
    const name = typeof body.name === "string" ? body.name.trim() : "";
    const subject = typeof body.subject === "string" ? body.subject.trim() : "";
    const description = typeof body.description === "string" ? body.description.trim() : "";
    const sourceClassId = typeof body.sourceClassId === "string" ? body.sourceClassId.trim() : "";
    const studentIds: string[] = Array.isArray(body.studentIds)
      ? Array.from(new Set(body.studentIds.filter((id: unknown): id is string => typeof id === "string" && id.trim().length > 0)))
      : [];

    if (!name) return NextResponse.json({ error: "Classroom is required." }, { status: 400 });
    if (!subject) return NextResponse.json({ error: "Module Code is required." }, { status: 400 });

    if (sourceClassId) {
      // Validate the source class before starting the transaction so no classroom
      // is created if the selected class was removed in the meantime.
      const sourceClass = await prisma.class.findUnique({
        where: { id: sourceClassId },
        select: { id: true },
      });
      if (!sourceClass) {
        return NextResponse.json({ error: "The selected class was not found." }, { status: 400 });
      }
    }

    const classroom = await prisma.$transaction(async (tx) => {
      const created = await tx.classroom.create({
        data: {
          name: name.slice(0, 200),
          subject: subject.slice(0, 100),
          description: description ? description.slice(0, 1000) : null,
          createdById: session.user.id,
          classId: sourceClassId || null,
        },
      });
      await tx.classroomMember.create({
        data: {
          userId: session.user.id,
          classroomId: created.id,
          role: "TUTOR",
          status: "ACTIVE",
        },
      });

      const studentUserIdsToAdd = new Set<string>();

      if (sourceClassId) {
        // Copy only active student memberships from the source class; blocked or
        // removed students must not automatically gain access to the new class.
        const sourceStudents = await tx.classMember.findMany({
          where: { classId: sourceClassId, role: "STUDENT", status: "ACTIVE" },
          select: { userId: true },
        });
        for (const member of sourceStudents) studentUserIdsToAdd.add(member.userId);
      }

      if (studentIds.length > 0) {
        const directStudents = await tx.user.findMany({
          where: { id: { in: studentIds }, role: "STUDENT" },
          select: { id: true },
        });
        for (const student of directStudents) studentUserIdsToAdd.add(student.id);
      }

      if (studentUserIdsToAdd.size > 0) {
        await tx.classroomMember.createMany({
          data: Array.from(studentUserIdsToAdd).map((userId) => ({
            userId,
            classroomId: created.id,
            role: "STUDENT",
            status: "ACTIVE",
          })),
          skipDuplicates: true,
        });
      }

      return tx.classroom.findUniqueOrThrow({ where: { id: created.id }, include: classroomInclude });
    });

    return NextResponse.json({ classroom }, { status: 201 });
  } catch (error) {
    console.error("Create classroom error:", error);
    return NextResponse.json({ error: "Could not create classroom." }, { status: 500 });
  }
}
