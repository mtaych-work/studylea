// Change history
// - 2026-12-17: Admin class creation no longer captures or requires Module Code; subject is stored as an empty string until a teacher sets it.
// - 2026-12-17: Created admin Class Management API to list teachers and classrooms, and to create a new classroom owned by a selected teacher.

import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getActiveSession } from "@/lib/account-access";

/**
 * Returns the active administrator session, or null when the caller is not an admin.
 */
async function adminSession() {
  const session = await getActiveSession();
  return session?.user.role === "ADMIN" ? session : null;
}

export async function GET() {
  const session = await adminSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const [classrooms, teachers] = await Promise.all([
    // Admins see every classroom across all teachers with a student count for
    // the Class Management list and Student List controls.
    prisma.classroom.findMany({
      select: {
        id: true,
        name: true,
        subject: true,
        description: true,
        createdAt: true,
        createdBy: { select: { id: true, name: true, email: true } },
        members: { where: { role: "STUDENT" }, select: { id: true } },
      },
      orderBy: [{ subject: "asc" }, { name: "asc" }],
    }),
    // Teacher accounts are available as class owners when an admin creates a class.
    prisma.user.findMany({
      where: { role: "TEACHER" },
      select: { id: true, name: true, email: true },
      orderBy: [{ name: "asc" }, { email: "asc" }],
    }),
  ]);

  return NextResponse.json({
    classrooms: classrooms.map(({ members, ...classroom }) => ({
      ...classroom,
      studentCount: members.length,
    })),
    teachers,
  });
}

export async function POST(request: Request) {
  const session = await adminSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const body = await request.json();
    const name = typeof body.name === "string" ? body.name.trim() : "";
    const description = typeof body.description === "string" ? body.description.trim() : "";
    const teacherId = typeof body.teacherId === "string" ? body.teacherId.trim() : "";

    // Admin class creation only captures the class name and teacher owner.
    // Module Code is set later by the teacher when managing their classroom.
    if (!name) return NextResponse.json({ error: "Class is required." }, { status: 400 });
    if (!teacherId) return NextResponse.json({ error: "Choose a teacher for this class." }, { status: 400 });

    const teacher = await prisma.user.findFirst({
      where: { id: teacherId, role: "TEACHER" },
      select: { id: true },
    });
    if (!teacher) {
      return NextResponse.json({ error: "The selected teacher account was not found." }, { status: 400 });
    }

    const classroom = await prisma.classroom.create({
      data: {
        name: name.slice(0, 120),
        subject: "",
        description: description ? description.slice(0, 1000) : null,
        createdById: teacher.id,
      },
      select: {
        id: true,
        name: true,
        subject: true,
        description: true,
        createdAt: true,
        createdBy: { select: { id: true, name: true, email: true } },
      },
    });
    return NextResponse.json({ classroom }, { status: 201 });
  } catch (error) {
    console.error("Create admin classroom error:", error);
    return NextResponse.json({ error: "Could not create the class." }, { status: 500 });
  }
}
