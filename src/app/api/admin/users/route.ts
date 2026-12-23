// Change history
// - 2026-12-23: Exposed separate classroom membership and class roster counts so admins can see which students are still tagged to classrooms before bulk deletion.
// - 2026-12-17: Admin user list now reports each account's classroom membership count so the UI can prevent deleting students who are still in classrooms.
import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import prisma from "@/lib/prisma";
import { getActiveSession, newLearnerTrialEndsAt } from "@/lib/account-access";

async function adminSession() {
  const session = await getActiveSession();
  return session?.user.role === "ADMIN" ? session : null;
}

export async function GET() {
  const session = await adminSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  // classroomMembers counts every classroom membership (active or blocked) across all
  // tutors, while classMembers counts class-roster assignments. Both are moved to
  // Deletion Records with the student when an admin proceeds past the warning.
  const users = await prisma.user.findMany({
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      createdAt: true,
      trialEndsAt: true,
      termsAcceptedAt: true,
      privacyAcceptedAt: true,
      _count: { select: { classMembers: true, classroomMembers: true } },
    },
    orderBy: { createdAt: "desc" },
  });
  return NextResponse.json({
    users: users.map(({ _count, ...user }) => ({
      ...user,
      classroomCount: _count.classroomMembers,
      classRosterCount: _count.classMembers,
      isCurrentUser: user.id === session.user.id,
    })),
  });
}

export async function POST(req: Request) {
  if (!(await adminSession())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const body = await req.json();
    const name = typeof body.name === "string" ? body.name.trim() : "";
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const password = typeof body.password === "string" ? body.password : "";
    const role = body.role === "ADMIN" ? "ADMIN" : body.role === "TUTOR" ? "TUTOR" : "STUDENT";
    if (!name || !/^\S+@\S+\.\S+$/.test(email) || password.length < 6) {
      return NextResponse.json({ error: "Enter a name, valid email, and password of at least 6 characters" }, { status: 400 });
    }
    const user = await prisma.user.create({
      data: { name, email, password: await bcrypt.hash(password, 12), role, trialEndsAt: await newLearnerTrialEndsAt(role) },
      select: { id: true, name: true, email: true, role: true, createdAt: true, trialEndsAt: true },
    });
    return NextResponse.json({ user }, { status: 201 });
  } catch (error) {
    console.error("Create user error:", error);
    return NextResponse.json({ error: "Could not create account. Check that the email is not already in use." }, { status: 409 });
  }
}
