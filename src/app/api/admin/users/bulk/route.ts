// Change history
// - 2026-12-23: Reworked bulk student deletion to report classroom-tagged assignments separately from activity records and to move accounts plus classroom/activity dependencies into Deletion Records transactionally.
import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getActiveSession } from "@/lib/account-access";
import {
  USER_SNAPSHOT_SELECT,
  getUserLinkedRecordsSummary,
  moveAccountsToDeletionRecords,
} from "@/lib/deletion-logs";

async function adminSession() {
  const session = await getActiveSession();
  return session?.user.role === "ADMIN" ? session : null;
}

export async function POST(req: Request) {
  const session = await adminSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const body = await req.json();
    const action = typeof body.action === "string" ? body.action : "";
    const rawIds: unknown[] = Array.isArray(body.userIds) ? body.userIds : [];
    const userIds = Array.from(
      new Set(rawIds.filter((id): id is string => typeof id === "string" && id.trim().length > 0)),
    ).filter((id) => id !== session.user.id);

    if (userIds.length === 0) {
      return NextResponse.json({ error: "Select at least one other user account." }, { status: 400 });
    }

    if (action === "change_role") {
      const role = body.role === "ADMIN" || body.role === "TUTOR" || body.role === "STUDENT" ? body.role : null;
      if (!role) {
        return NextResponse.json({ error: "Select a valid role (STUDENT, TUTOR, or ADMIN)." }, { status: 400 });
      }
      const result = await prisma.user.updateMany({
        where: { id: { in: userIds } },
        data: { role },
      });
      return NextResponse.json({ updatedCount: result.count, role });
    }

    if (action === "delete") {
      const force = body.force === true;
      const candidates = await prisma.user.findMany({
        where: { id: { in: userIds } },
        select: USER_SNAPSHOT_SELECT,
      });

      if (candidates.length === 0) {
        return NextResponse.json({ error: "No matching user accounts found." }, { status: 404 });
      }

      if (!force) {
        const affectedUsers: Array<{
          id: string;
          email: string;
          role: string;
          totalLinked: number;
          counts: Record<string, number>;
          classroomAssignmentCount: number;
          classroomMembershipCount: number;
          classRosterCount: number;
          activityRecordCount: number;
          ownedRecordCount: number;
        }> = [];
        for (const u of candidates) {
          const linked = await getUserLinkedRecordsSummary(u.id);
          if (linked.total > 0) {
            affectedUsers.push({
              id: u.id,
              email: u.email,
              role: u.role,
              totalLinked: linked.total,
              counts: linked.counts,
              classroomAssignmentCount: linked.classroomAssignmentCount,
              classroomMembershipCount: linked.classroomMembershipCount,
              classRosterCount: linked.classRosterCount,
              activityRecordCount: linked.activityRecordCount,
              ownedRecordCount: linked.ownedRecordCount,
            });
          }
        }
        if (affectedUsers.length > 0) {
          const classroomAssignedUsers = affectedUsers.filter((u) => u.classroomAssignmentCount > 0);
          const activityLinkedUsers = affectedUsers.filter((u) => u.activityRecordCount > 0);
          const error = classroomAssignedUsers.length > 0
            ? `${classroomAssignedUsers.length} selected user(s) are still tagged to classroom records. Proceeding will move those classroom memberships and all activity records (coins, progress, attempts, saved lessons, etc.) to Deletion Records.`
            : `${activityLinkedUsers.length || affectedUsers.length} selected user(s) still have linked activity or resource records. Proceeding will move all dependencies to Deletion Records.`;
          return NextResponse.json(
            {
              requiresConfirm: true,
              affectedUsers,
              classroomAssignedUserCount: classroomAssignedUsers.length,
              activityLinkedUserCount: activityLinkedUsers.length,
              error,
            },
            { status: 409 },
          );
        }
      }

      const moved = await moveAccountsToDeletionRecords(candidates.map((u) => u.id));
      return NextResponse.json({ deletedCount: moved.deletedCount, skippedCount: 0 });
    }

    return NextResponse.json({ error: "Unsupported bulk action." }, { status: 400 });
  } catch (error) {
    console.error("Bulk user action error:", error);
    return NextResponse.json({ error: "Could not complete bulk user action." }, { status: 500 });
  }
}
