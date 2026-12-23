// Change history
// - 2026-12-23: Added admin bypass so admins can list available students for any classroom.
// - 2026-12-17: Created tutor endpoint listing admin-managed student accounts that can be assigned to the tutor's classroom.

import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { accessibleClassroomWhere, getTutorSession } from "@/lib/tutor-classrooms";

type Context = { params: { id: string } };

/**
 * Lists existing student accounts (created and managed by an administrator)
 * that are not yet members of the given tutor-owned classroom.
 * Supports an optional `q` search across name, Student ID, and email.
 */
export async function GET(request: Request, { params }: Context) {
  const session = await getTutorSession();
  if (!session) return NextResponse.json({ error: "Tutor access required." }, { status: 403 });

  const classroom = await prisma.classroom.findFirst({
    where: accessibleClassroomWhere(session.user, params.id),
    select: { id: true },
  });
  if (!classroom) return NextResponse.json({ error: "Classroom not found." }, { status: 404 });

  const url = new URL(request.url);
  const query = (url.searchParams.get("q") || "").trim().slice(0, 100);

  // Exclude students already in this classroom and only return STUDENT accounts.
  const students = await prisma.user.findMany({
    where: {
      role: "STUDENT",
        classroomMembers: { none: { classroomId: classroom.id } },
      ...(query
        ? {
            OR: [
              { name: { contains: query, mode: "insensitive" as const } },
              { studentId: { contains: query, mode: "insensitive" as const } },
              { email: { contains: query, mode: "insensitive" as const } },
            ],
          }
        : {}),
    },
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
    take: 50,
  });

  return NextResponse.json({
    students: students.map((s) => ({
      id: s.id,
      name: s.name,
      studentId: s.studentId,
      email: s.email,
      classNames: s.classMembers.map((m) => m.class.name),
    })),
  });
}
