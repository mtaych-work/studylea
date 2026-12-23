// Change history
// - 2026-12-23: Added admin bypass so admins can block, unblock, or remove members from any classroom.
// - 2026-12-17: Restricted tutor member updates to blocking/unblocking only; account editing is now an administrator function.
// - 2026-12-17: Added tutor API to edit, block/unblock, reset password, and remove classroom students.

import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { accessibleClassroomWhere, getTutorSession } from "@/lib/tutor-classrooms";

type Context = { params: { id: string; memberId: string } };

const memberInclude = {
  user: { select: { id: true, name: true, email: true, studentId: true, role: true, mustChangePassword: true } },
};

/**
 * Finds a classroom membership only when the signed-in tutor owns the classroom.
 */
async function findOwnedMember(
  classroomId: string,
  memberId: string,
  user: { id: string; role?: string | null },
) {
  const classroom = await prisma.classroom.findFirst({
    where: accessibleClassroomWhere(user, classroomId),
    select: { id: true },
  });
  if (!classroom) return null;
  return prisma.classroomMember.findFirst({
    where: { id: memberId, classroomId },
    include: { user: true },
  });
}

/**
 * Allows a tutor to block or unblock a student for their own classroom.
 * Editing student account details and resetting passwords are administrator functions.
 */
export async function PATCH(request: Request, { params }: Context) {
  const session = await getTutorSession();
  if (!session) return NextResponse.json({ error: "Tutor access required." }, { status: 403 });
  const member = await findOwnedMember(params.id, params.memberId, session.user);
  if (!member) return NextResponse.json({ error: "Student not found in this classroom." }, { status: 404 });

  try {
    const body = await request.json();

    // Account-level fields are intentionally rejected here; tutors only manage
    // classroom access (block/unblock) for students.
    if (
      typeof body.name === "string" ||
      typeof body.email === "string" ||
      typeof body.password === "string"
    ) {
      return NextResponse.json(
        { error: "Tutors can only block or unblock students for this classroom. Ask an administrator to edit student account details." },
        { status: 403 },
      );
    }

    if (typeof body.status !== "string") {
      return NextResponse.json({ error: "Provide a status of ACTIVE or BLOCKED." }, { status: 400 });
    }
    if (body.status !== "ACTIVE" && body.status !== "BLOCKED") {
      return NextResponse.json({ error: "Status must be ACTIVE or BLOCKED." }, { status: 400 });
    }
    if (member.role !== "STUDENT" && body.status === "BLOCKED") {
      return NextResponse.json({ error: "Only students can be blocked." }, { status: 400 });
    }

    const updated = await prisma.classroomMember.update({
      where: { id: member.id },
      data: { status: body.status },
      include: memberInclude,
    });
    return NextResponse.json({ member: updated });
  } catch (error) {
    console.error("Update classroom student error:", error);
    return NextResponse.json({ error: "Could not update the student." }, { status: 500 });
  }
}

/**
 * Removes a student membership from this classroom without deleting the
 * student account itself (account deletion is an administrator function).
 */
export async function DELETE(_request: Request, { params }: Context) {
  const session = await getTutorSession();
  if (!session) return NextResponse.json({ error: "Tutor access required." }, { status: 403 });
  const member = await findOwnedMember(params.id, params.memberId, session.user);
  if (!member) return NextResponse.json({ error: "Student not found in this classroom." }, { status: 404 });
  if (member.role !== "STUDENT") {
    return NextResponse.json({ error: "Only students can be removed from a classroom." }, { status: 400 });
  }

  try {
    await prisma.classroomMember.delete({ where: { id: member.id } });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Remove classroom student error:", error);
    return NextResponse.json({ error: "Could not remove the student." }, { status: 500 });
  }
}
