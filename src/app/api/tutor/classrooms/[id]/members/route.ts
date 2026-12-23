// Change history
// - 2026-12-23: Added admin bypass so admins can add students to any classroom.
// - 2026-12-17: Tutors now assign existing admin-managed student accounts to their classroom instead of creating or overwriting accounts.
// - 2026-12-17: Added duplicate student ID confirmation with overwrite or reject handling for manually added students.
// - 2026-12-17: Added tutor API to add students to a classroom, creating a default-password student account when needed.

import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { accessibleClassroomWhere, getTutorSession } from "@/lib/tutor-classrooms";

type Context = { params: { id: string } };

const memberInclude = {
  user: { select: { id: true, name: true, email: true, studentId: true, role: true, mustChangePassword: true } },
};

/**
 * Assigns an existing student account to the tutor's classroom.
 * Student accounts are created, imported, and deleted by an administrator;
 * this endpoint only creates the classroom membership.
 */
export async function POST(request: Request, { params }: Context) {
  const session = await getTutorSession();
  if (!session) return NextResponse.json({ error: "Tutor access required." }, { status: 403 });

  const classroom = await prisma.classroom.findFirst({
    where: accessibleClassroomWhere(session.user, params.id),
    select: { id: true },
  });
  if (!classroom) return NextResponse.json({ error: "Classroom not found." }, { status: 404 });

  try {
    const body = await request.json();
    const studentId = typeof body.studentId === "string" ? body.studentId.trim() : "";
    const userId = typeof body.userId === "string" ? body.userId.trim() : "";

    if (!studentId && !userId) {
      return NextResponse.json({ error: "Choose a student to assign to this classroom." }, { status: 400 });
    }

    // Look up the admin-managed student by internal ID or Student ID (or email).
    const student = await prisma.user.findFirst({
      where: {
        role: "STUDENT",
        ...(userId
          ? { id: userId }
          : {
              OR: [
                { studentId: { equals: studentId, mode: "insensitive" } },
                { email: { equals: studentId.toLowerCase(), mode: "insensitive" } },
              ],
            }),
      },
      select: { id: true, name: true, email: true, studentId: true },
    });
    if (!student) {
      return NextResponse.json(
        { error: "Student not found. Ask an administrator to create or import the student account first." },
        { status: 404 },
      );
    }

    const existingMembership = await prisma.classroomMember.findUnique({
      where: { userId_classroomId: { userId: student.id, classroomId: classroom.id } },
      select: { id: true },
    });
    if (existingMembership) {
      return NextResponse.json({ error: "This student is already in this classroom.", code: "ALREADY_MEMBER" }, { status: 409 });
    }

    const member = await prisma.classroomMember.create({
      data: { userId: student.id, classroomId: classroom.id, role: "STUDENT", status: "ACTIVE" },
      include: memberInclude,
    });
    return NextResponse.json({ member, assigned: true }, { status: 201 });
  } catch (error) {
    console.error("Assign classroom student error:", error);
    return NextResponse.json({ error: "Could not assign the student to the classroom." }, { status: 500 });
  }
}
