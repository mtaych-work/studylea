// Change history
// - 2026-12-17: Restricted student account deletion to administrators and blocked it while the student still belongs to any classroom.
import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import prisma from "@/lib/prisma";
import { getActiveSession } from "@/lib/account-access";
import { USER_SNAPSHOT_SELECT, pickUserDeletionSnapshot, recordAccountDeletions } from "@/lib/deletion-logs";

type Context = { params: { id: string } };

/**
 * Returns the current session only when it belongs to an active administrator.
 * Used by all account-management handlers in this route.
 */
async function adminSession() {
  const session = await getActiveSession();
  return session?.user.role === "ADMIN" ? session : null;
}

export async function PATCH(req: Request, { params }: Context) {
  const session = await adminSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const body = await req.json();
    const existing = await prisma.user.findUnique({ where: { id: params.id }, select: { id: true, role: true } });
    if (!existing) return NextResponse.json({ error: "User not found" }, { status: 404 });

    const data: { name?: string | null; email?: string; role?: string; password?: string; trialEndsAt?: Date | null } = {};
    if (typeof body.name === "string") data.name = body.name.trim() || null;
    if (typeof body.email === "string") {
      const email = body.email.trim().toLowerCase();
      if (!/^\S+@\S+\.\S+$/.test(email)) return NextResponse.json({ error: "Enter a valid email address" }, { status: 400 });
      data.email = email;
    }
    if (body.role !== undefined) {
      if (body.role !== "STUDENT" && body.role !== "ADMIN" && body.role !== "TUTOR") return NextResponse.json({ error: "Role must be TUTOR, STUDENT or ADMIN" }, { status: 400 });
      if (params.id === session.user.id && body.role !== "ADMIN") {
        return NextResponse.json({ error: "You cannot remove your own admin access" }, { status: 400 });
      }
      if (existing.role === "ADMIN" && body.role === "STUDENT") {
        const admins = await prisma.user.count({ where: { role: "ADMIN" } });
        if (admins <= 1) return NextResponse.json({ error: "At least one admin account must remain" }, { status: 400 });
      }
      data.role = body.role;
    }
    if (typeof body.password === "string" && body.password.length > 0) {
      if (body.password.length < 6) return NextResponse.json({ error: "Password must be at least 6 characters" }, { status: 400 });
      data.password = await bcrypt.hash(body.password, 12);
    }
    if (Object.prototype.hasOwnProperty.call(body, "trialEndsAt")) {
      if (body.trialEndsAt === null) data.trialEndsAt = null;
      else if (typeof body.trialEndsAt === "string" && !Number.isNaN(Date.parse(body.trialEndsAt))) data.trialEndsAt = new Date(body.trialEndsAt);
      else return NextResponse.json({ error: "Access expiry must be a valid date or unlimited" }, { status: 400 });
    }
    if (Object.keys(data).length === 0) return NextResponse.json({ error: "No account changes were provided" }, { status: 400 });

    const user = await prisma.user.update({
      where: { id: params.id },
      data,
      select: { id: true, name: true, email: true, role: true, createdAt: true, trialEndsAt: true },
    });
    return NextResponse.json({ user });
  } catch (error) {
    console.error("Update user error:", error);
    return NextResponse.json({ error: "Could not update account. Check that the email is not already in use." }, { status: 409 });
  }
}

export async function DELETE(_req: Request, { params }: Context) {
  const session = await adminSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (params.id === session.user.id) return NextResponse.json({ error: "You cannot delete your own account" }, { status: 400 });

  try {
    const user = await prisma.user.findUnique({ where: { id: params.id }, select: USER_SNAPSHOT_SELECT });
    if (!user) return NextResponse.json({ error: "User not found" }, { status: 404 });
    if (user.role === "ADMIN" && (await prisma.user.count({ where: { role: "ADMIN" } })) <= 1) {
      return NextResponse.json({ error: "At least one admin account must remain" }, { status: 400 });
    }
    // A student account may only be deleted by an admin once the student has no
    // classroom memberships left (including blocked memberships) in any tutor's classroom.
    if (user.role === "STUDENT") {
      const classroomCount = await prisma.classMember.count({ where: { userId: user.id } });
      if (classroomCount > 0) {
        return NextResponse.json(
          {
            error: "This student is still associated with one or more classrooms. Remove them from all classrooms before deleting the account.",
            classroomCount,
          },
          { status: 409 },
        );
      }
    }
    await prisma.user.delete({ where: { id: user.id } });
    await recordAccountDeletions([{ email: user.email, role: user.role, method: "ADMIN", snapshot: pickUserDeletionSnapshot(user) }]);
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Delete user error:", error);
    return NextResponse.json({ error: "Could not delete account" }, { status: 500 });
  }
}
