import { getActiveSession } from "@/lib/account-access";
import bcrypt from "bcryptjs";
import prisma from "@/lib/prisma";
import { NextResponse } from "next/server";

export async function POST(req: Request) {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const body = await req.json();
    const currentPassword = typeof body.currentPassword === "string" ? body.currentPassword : "";
    const newPassword = typeof body.newPassword === "string" ? body.newPassword : "";
    const confirmPassword = typeof body.confirmPassword === "string" ? body.confirmPassword : undefined;
    const requireConfirm = body.requireConfirm === true;
    if (!currentPassword || !newPassword) {
      return NextResponse.json({ error: "Enter your current password and a new password." }, { status: 400 });
    }
    if ((requireConfirm || confirmPassword !== undefined) && newPassword !== confirmPassword) {
      return NextResponse.json({ error: "Your new passwords do not match." }, { status: 400 });
    }
    if (newPassword.length < 6) {
      return NextResponse.json({ error: "Your new password must be at least 6 characters." }, { status: 400 });
    }
    if (newPassword.length > 128) {
      return NextResponse.json({ error: "Your new password must be 128 characters or fewer." }, { status: 400 });
    }

    const user = await prisma.user.findUnique({ where: { id: session.user.id }, select: { password: true } });
    if (!user?.password || !(await bcrypt.compare(currentPassword, user.password))) {
      return NextResponse.json({ error: "Your current password is incorrect." }, { status: 400 });
    }

    const password = await bcrypt.hash(newPassword, 12);
    await prisma.user.update({ where: { id: session.user.id }, data: { password, mustChangePassword: false } });
    return NextResponse.json({ message: "Password updated successfully." });
  } catch (error) {
    console.error("Change password error:", error);
    return NextResponse.json({ error: "Could not update your password." }, { status: 500 });
  }
}
