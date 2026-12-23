// Change history
// - 2026-12-23: Added admin bypass for bulk classroom member actions.
// - 2026-12-17: Added bulk block, unblock, and delete endpoint for selected classroom students.

import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { accessibleClassroomWhere, getTutorSession } from "@/lib/tutor-classrooms";

type Context = { params: { id: string } };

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
    const action = body.action;
    if (action !== "BLOCK" && action !== "UNBLOCK" && action !== "DELETE") {
      return NextResponse.json({ error: "Action must be BLOCK, UNBLOCK, or DELETE." }, { status: 400 });
    }

    const rawIds: unknown[] = Array.isArray(body.memberIds) ? body.memberIds : [];
    const memberIds = Array.from(
      new Set(rawIds.filter((id): id is string => typeof id === "string").map((id) => id.trim()).filter(Boolean))
    ).slice(0, 500);
    if (memberIds.length === 0) {
      return NextResponse.json({ error: "Select at least one student." }, { status: 400 });
    }

    const students = await prisma.classroomMember.findMany({
      where: { classroomId: classroom.id, id: { in: memberIds }, role: "STUDENT" },
      select: { id: true },
    });
    const ids = students.map((student) => student.id);
    if (ids.length === 0) {
      return NextResponse.json({ error: "No selected students were found in this classroom." }, { status: 404 });
    }

    if (action === "DELETE") {
      const result = await prisma.classroomMember.deleteMany({
        where: { classroomId: classroom.id, id: { in: ids }, role: "STUDENT" },
      });
      return NextResponse.json({ success: true, action, deleted: result.count });
    }

    const status = action === "BLOCK" ? "BLOCKED" : "ACTIVE";
    const result = await prisma.classroomMember.updateMany({
      where: { classroomId: classroom.id, id: { in: ids }, role: "STUDENT" },
      data: { status },
    });
    return NextResponse.json({ success: true, action, updated: result.count, status });
  } catch (error) {
    console.error("Bulk classroom student action error:", error);
    return NextResponse.json({ error: "Could not update the selected students." }, { status: 500 });
  }
}
