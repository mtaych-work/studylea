// Change history
// - 2026-12-17: Created teacher endpoint listing admin-managed student accounts that can be assigned to the teacher's classroom.

import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getTeacherSession } from "@/lib/teacher-classrooms";

type Context = { params: { id: string } };

/**
 * Lists existing student accounts (created and managed by an administrator)
 * that are not yet members of the given teacher-owned classroom.
 * Supports an optional `q` search across name, Student ID, and email.
 */
export async function GET(request: Request, { params }: Context) {
  const session = await getTeacherSession();
  if (!session) return NextResponse.json({ error: "Teacher access required." }, { status: 403 });

  const classroom = await prisma.classroom.findFirst({
    where: { id: params.id, createdById: session.user.id },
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
    select: { id: true, name: true, studentId: true, email: true },
    orderBy: [{ name: "asc" }, { studentId: "asc" }],
    take: 50,
  });

  return NextResponse.json({ students });
}
