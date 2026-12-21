import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getActiveSession } from "@/lib/account-access";
import { USER_SNAPSHOT_SELECT, pickUserDeletionSnapshot, recordAccountDeletions } from "@/lib/deletion-logs";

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
      const candidates = await prisma.user.findMany({
        where: { id: { in: userIds } },
        select: { ...USER_SNAPSHOT_SELECT, _count: { select: { classMembers: true } } },
      });

      const eligible = candidates.filter((u) => !(u.role === "STUDENT" && u._count.classMembers > 0));
      const eligibleIds = eligible.map((u) => u.id);
      const skippedCount = candidates.length - eligibleIds.length;

      if (eligibleIds.length === 0) {
        return NextResponse.json(
          { error: "Selected student accounts belong to classrooms. Remove them from classrooms before deleting." },
          { status: 400 },
        );
      }

      const deleteResult = await prisma.user.deleteMany({
        where: { id: { in: eligibleIds } },
      });
      await recordAccountDeletions(
        eligible.map((u) => ({
          email: u.email,
          role: u.role,
          method: "ADMIN" as const,
          snapshot: pickUserDeletionSnapshot(u),
        })),
      );
      return NextResponse.json({ deletedCount: deleteResult.count, skippedCount });
    }

    return NextResponse.json({ error: "Unsupported bulk action." }, { status: 400 });
  } catch (error) {
    console.error("Bulk user action error:", error);
    return NextResponse.json({ error: "Could not complete bulk user action." }, { status: 500 });
  }
}
