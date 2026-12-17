// Change history
// - 2026-12-17: Created admin bulk action endpoint for a class's students to remove selected students from the class or re-assign (move) them to another class.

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
    const classroom = await prisma.classroom.findUnique({ where: { id: params.id }, select: { id: true } });
    if (!classroom) return NextResponse.json({ error: "Class not found." }, { status: 404 });

    const body = await request.json();
    const action = body.action;
    if (action !== "REMOVE" && action !== "MOVE") {
      return NextResponse.json({ error: "Action must be REMOVE or MOVE." }, { status: 400 });
    }

    // Normalize selected membership IDs (these are classroomMember IDs, not user IDs).
    const rawIds: unknown[] = Array.isArray(body.memberIds) ? body.memberIds : [];
    const memberIds = Array.from(
      new Set(rawIds.filter((id): id is string => typeof id === "string").map((id) => id.trim()).filter(Boolean)),
    ).slice(0, 500);
    if (memberIds.length === 0) {
      return NextResponse.json({ error: "Select at least one student." }, { status: 400 });
    }

    const members = await prisma.classroomMember.findMany({
      where: { classroomId: classroom.id, role: "STUDENT", id: { in: memberIds } },
      select: { id: true, userId: true },
    });
    if (members.length === 0) {
      return NextResponse.json({ error: "No selected students were found in this class." }, { status: 404 });
    }

    if (action === "REMOVE") {
      // Removing from a class deletes only the membership; the student account remains.
      const result = await prisma.classroomMember.deleteMany({
        where: { classroomId: classroom.id, role: "STUDENT", id: { in: members.map((member) => member.id) } },
      });
      return NextResponse.json({ success: true, action, deleted: result.count });
    }

    const targetClassroomId = typeof body.targetClassroomId === "string" ? body.targetClassroomId.trim() : "";
    if (!targetClassroomId) {
      return NextResponse.json({ error: "Choose a class to move the selected students to." }, { status: 400 });
    }
    if (targetClassroomId === classroom.id) {
      return NextResponse.json({ error: "Choose a different class to move the selected students to." }, { status: 400 });
    }
    const target = await prisma.classroom.findUnique({ where: { id: targetClassroomId }, select: { id: true } });
    if (!target) {
      return NextResponse.json({ error: "The selected destination class was not found." }, { status: 400 });
    }

    // Move each selected student: remove membership from this class and add
    // (or reactivate) membership in the destination class. Other classes the
    // student belongs to are left untouched.
    let moved = 0;
    await prisma.$transaction(async (tx) => {
      for (const member of members) {
        await tx.classroomMember.delete({ where: { id: member.id } });
        const existing = await tx.classroomMember.findUnique({
          where: { userId_classroomId: { userId: member.userId, classroomId: target.id } },
          select: { id: true },
        });
        if (existing) {
          await tx.classroomMember.update({ where: { id: existing.id }, data: { status: "ACTIVE" } });
        } else {
          await tx.classroomMember.create({
            data: { userId: member.userId, classroomId: target.id, role: "STUDENT", status: "ACTIVE" },
          });
        }
        moved++;
      }
    });
    return NextResponse.json({ success: true, action, moved });
  } catch (error) {
    console.error("Admin class students bulk action error:", error);
    return NextResponse.json({ error: "Could not update the selected students." }, { status: 500 });
  }
}
