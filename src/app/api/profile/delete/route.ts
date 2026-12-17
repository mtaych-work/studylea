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
    const user = await prisma.user.findUnique({ where: { id: session.user.id }, select: { id: true, email: true, role: true, password: true } });
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (!currentPassword || !(await bcrypt.compare(currentPassword, user.password))) {
      return NextResponse.json({ error: "Your current password is incorrect." }, { status: 400 });
    }
    if (user.role === "ADMIN" && (await prisma.user.count({ where: { role: "ADMIN" } })) <= 1) {
      return NextResponse.json({ error: "At least one admin account must remain, so this admin account cannot be deleted." }, { status: 400 });
    }

    await prisma.$transaction([
      prisma.accountDeletionLog.create({ data: { email: user.email, method: "SELF_SERVICE" } }),
      prisma.user.delete({ where: { id: user.id } }),
    ]);
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Delete account error:", error);
    return NextResponse.json({ error: "Could not delete your account." }, { status: 500 });
  }
}
