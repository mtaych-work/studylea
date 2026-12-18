// Change history
// - 2026-12-17: Created admin API to assign a student to selected classrooms and remove memberships from the rest.

import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getActiveSession } from "@/lib/account-access";

type Context = { params: { id: string } };

/**
 * Returns the active administrator session, or null when the caller is not an admin.
 */
async function adminSession() {
  const session = await getActiveSession();
  return session?.user.role === "ADMIN" ? session : null;
}

export async function POST(request: Request, { params }: Context) {
  const session = await adminSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const student = await prisma.user.findUnique({
      where: { id: params.id },
      select: { id: true, role: true },
    });
    if (!student) return NextResponse.json({ error: "Student not found." }, { status: 404 });
    if (student.role !== "STUDENT") {
      return NextResponse.json({ error: "Only student accounts can be assigned to classrooms." }, { status: 400 });
    }

    const body = await request.json();
    const rawIds: unknown[] = Array.isArray(body.classroomIds) ? body.classroomIds : [];
    // Normalize the requested classroom set so duplicate IDs do not cause issues.
    const classroomIds = Array.from(
      new Set(
        rawIds
          .filter((item): item is string => typeof item === "string")
          .map((item) => item.trim())
          .filter(Boolean),
      ),
    ).slice(0, 200);

    if (classroomIds.length > 0) {
      // Validate that each classroomId references a valid Classroom linked to a Class
      // Since this endpoint assigns students to specific classrooms, we check classrooms exist
      const found = await prisma.classroom.findMany({ where: { id: { in: classroomIds } }, select: { id: true } });
      if (found.length !== classroomIds.length) {
        return NextResponse.json({ error: "One or more selected classrooms no longer exist." }, { status: 400 });
      }
    }

    const existing = await prisma.classroomMember.findMany({
      where: { userId: student.id },
      select: { id: true, classroomId: true },
    });
    const targetSet = new Set(classroomIds);

    await prisma.$transaction(async (tx) => {
      // Remove memberships for classrooms that were unchecked (re-assignment).
      const removeIds = existing.filter((member) => !targetSet.has(member.classroomId)).map((member) => member.id);
      if (removeIds.length > 0) {
        await tx.classroomMember.deleteMany({ where: { id: { in: removeIds } } });
      }
      // Add missing memberships as active students; keep existing statuses intact.
      const existingSet = new Set(existing.map((member) => member.classroomId));
      for (const classroomId of classroomIds) {
        if (!existingSet.has(classroomId)) {
          await tx.classroomMember.create({
            data: { userId: student.id, classroomId, role: "STUDENT", status: "ACTIVE" },
          });
        }
      }
    });

    const memberships = await prisma.classroomMember.findMany({
      where: { userId: student.id },
      include: { classroom: { select: { id: true, name: true, subject: true } } },
      orderBy: { joinedAt: "asc" },
    });
    return NextResponse.json({ memberships });
  } catch (error) {
    console.error("Assign student classrooms error:", error);
    return NextResponse.json({ error: "Could not update the student's classrooms." }, { status: 500 });
  }
}
