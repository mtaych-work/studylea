import { getActiveSession } from "@/lib/account-access";
import bcrypt from "bcryptjs";
import prisma from "@/lib/prisma";
import { NextResponse } from "next/server";

export async function PUT(req: Request) {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const body = await req.json();
    const name = typeof body.name === "string" ? body.name.trim() : "";
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const currentPassword = typeof body.currentPassword === "string" ? body.currentPassword : "";
    if (name.length > 100) return NextResponse.json({ error: "Your name must be 100 characters or fewer." }, { status: 400 });
    if (!/^\S+@\S+\.\S+$/.test(email)) return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });

    const user = await prisma.user.findUnique({ where: { id: session.user.id }, select: { email: true, password: true } });
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    if (email !== user.email) {
      if (!currentPassword || !(await bcrypt.compare(currentPassword, user.password))) {
        return NextResponse.json({ error: "Enter your current password to change your email address." }, { status: 400 });
      }
      const taken = await prisma.user.findUnique({ where: { email }, select: { id: true } });
      if (taken) return NextResponse.json({ error: "That email address is already in use." }, { status: 409 });
    }

    const profile = await prisma.user.update({
      where: { id: session.user.id },
      data: { name: name || null, email },
      select: { name: true, email: true },
    });
    return NextResponse.json({ profile });
  } catch (error) {
    console.error("Update account error:", error);
    return NextResponse.json({ error: "Could not update your account details." }, { status: 500 });
  }
}
