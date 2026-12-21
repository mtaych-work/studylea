// Change history
// - 2026-12-17: Blocked student self-service account deletion; students can only be deleted by an administrator after classroom removal.
import { getActiveSession } from "@/lib/account-access";
import { USER_SNAPSHOT_SELECT, pickUserDeletionSnapshot, recordAccountDeletions } from "@/lib/deletion-logs";
import bcrypt from "bcryptjs";
import prisma from "@/lib/prisma";
import { NextResponse } from "next/server";

export async function POST(req: Request) {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const body = await req.json();
    const currentPassword = typeof body.currentPassword === "string" ? body.currentPassword : "";
    const user = await prisma.user.findUnique({ where: { id: session.user.id }, select: USER_SNAPSHOT_SELECT });
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    // Student accounts are owned by the school/admin workflow. A student must ask an
    // administrator to delete their account after a tutor removes them from all classes.
    if (user.role === "STUDENT") {
      return NextResponse.json(
        { error: "Student accounts can only be deleted by an administrator. Ask your tutor to remove you from your classrooms, then contact an administrator." },
        { status: 403 },
      );
    }
    if (!currentPassword || !(await bcrypt.compare(currentPassword, user.password))) {
      return NextResponse.json({ error: "Your current password is incorrect." }, { status: 400 });
    }
    if (user.role === "ADMIN" && (await prisma.user.count({ where: { role: "ADMIN" } })) <= 1) {
      return NextResponse.json({ error: "At least one admin account must remain, so this admin account cannot be deleted." }, { status: 400 });
    }

    await prisma.user.delete({ where: { id: user.id } });
    await recordAccountDeletions([{ email: user.email, role: user.role, method: "SELF_SERVICE", snapshot: pickUserDeletionSnapshot(user) }]);
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Delete account error:", error);
    return NextResponse.json({ error: "Could not delete your account." }, { status: 500 });
  }
}
