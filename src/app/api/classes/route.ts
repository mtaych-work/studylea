import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getActiveSession } from "@/lib/account-access";

export async function GET() {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const memberships = await prisma.classroomMember.findMany({
    where: { userId: session.user.id, status: "ACTIVE" },
    select: {
      classroomId: true,
      classroom: { select: { id: true, name: true, subject: true } },
    },
    orderBy: { joinedAt: "asc" },
  });

  const classrooms = memberships.map((m) => m.classroom);

  return NextResponse.json({
    classrooms,
    classroomIds: classrooms.map((c) => c.id),
    defaultClassroomId: classrooms.length === 1 ? classrooms[0].id : null,
  });
}
