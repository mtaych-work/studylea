import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getActiveSession } from "@/lib/account-access";
import { canViewClassroomLeaderboard, formatStudentDisplayId } from "@/lib/leaderboard";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, { params }: { params: { id: string } }) {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Login required." }, { status: 401 });

  const access = await canViewClassroomLeaderboard(
    params.id,
    session.user.id,
    session.user.role,
  );
  if (!access.allowed) {
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }

  const [members, groupMemberships] = await Promise.all([
    prisma.classroomMember.findMany({
      where: {
        classroomId: params.id,
        status: "ACTIVE",
        user: { role: "STUDENT" },
      },
      select: {
        user: { select: { id: true, studentId: true, name: true } },
      },
      orderBy: { joinedAt: "asc" },
    }),
    prisma.studyGroupMember.findMany({
      where: { classroomId: params.id },
      select: {
        userId: true,
        groupId: true,
        role: true,
        group: { select: { name: true } },
      },
    }),
  ]);

  const groupMap = new Map(groupMemberships.map((gm) => [gm.userId, gm]));

  const classmates = members.map((m) => {
    const gm = groupMap.get(m.user.id);
    const displayId = formatStudentDisplayId(m.user.studentId, m.user.id);
    return {
      userId: m.user.id,
      studentId: displayId,
      name: m.user.name || displayId,
      groupId: gm?.groupId ?? null,
      groupName: gm?.group.name ?? null,
      groupRole: gm?.role ?? null,
    };
  });

  return NextResponse.json({ classmates });
}
