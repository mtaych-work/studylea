// Change history
// - 2026-12-17: Created admin endpoint returning one class and its enrolled students (with their other class memberships) for the class student management screen.

import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getActiveSession } from "@/lib/account-access";

type Context = { params: Promise<{ id: string }> };

/**
 * Returns the active administrator session, or null when the caller is not an admin.
 */
async function adminSession() {
  const session = await getActiveSession();
  return session?.user.role === "ADMIN" ? session : null;
}

export async function GET(_request: Request, { params }: Context) {
  const session = await adminSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;

  const cls = await prisma.class.findUnique({
    where: { id },
    select: {
      id: true,
      name: true,
      description: true,
      createdAt: true,
      members: {
        where: { role: "STUDENT", status: "ACTIVE" },
        orderBy: { joinedAt: "asc" },
        select: {
          id: true,
          status: true,
          joinedAt: true,
          user: {
            select: {
              id: true,
              name: true,
              email: true,
              studentId: true,
              mustChangePassword: true,
              // Include every membership so the UI can show when a student is
              // also assigned to other classes before re-assignment.
              classMembers: {
                select: {
                  id: true,
                  status: true,
                  classId: true,
                  class: { select: { id: true, name: true } },
                },
              },
            },
          },
        },
      },
    },
  });

  if (!cls) return NextResponse.json({ error: "Class not found." }, { status: 404 });
  return NextResponse.json({ classroom: cls });
}

export async function POST(request: Request, { params }: Context) {
  const session = await adminSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;

  try {
    const body = await request.json();
    const userId = typeof body.userId === "string" ? body.userId.trim() : "";
    if (!userId) {
      return NextResponse.json({ error: "Select a student to assign." }, { status: 400 });
    }

    const [cls, student] = await Promise.all([
      prisma.class.findUnique({ where: { id }, select: { id: true, name: true } }),
      prisma.user.findUnique({
        where: { id: userId },
        select: { id: true, role: true, name: true, email: true, studentId: true },
      }),
    ]);

    if (!cls) return NextResponse.json({ error: "Class not found." }, { status: 404 });
    if (!student || student.role !== "STUDENT") {
      return NextResponse.json({ error: "Student account not found." }, { status: 404 });
    }

    const existing = await prisma.classMember.findUnique({
      where: { userId_classId: { userId, classId: id } },
      select: { id: true, status: true },
    });

    if (existing && existing.status === "ACTIVE") {
      return NextResponse.json({
        assigned: false,
        alreadyMember: true,
        message: `${student.name || student.email} is already in ${cls.name}.`,
      });
    }

    const member = existing
      ? await prisma.classMember.update({
          where: { id: existing.id },
          data: { status: "ACTIVE", role: "STUDENT" },
        })
      : await prisma.classMember.create({
          data: { classId: id, userId, role: "STUDENT", status: "ACTIVE" },
        });

    return NextResponse.json({
      assigned: true,
      alreadyMember: false,
      member,
      student: { id: student.id, name: student.name, email: student.email, studentId: student.studentId },
    });
  } catch (err) {
    console.error("Assign existing student error:", err);
    return NextResponse.json({ error: "Could not assign the student to this class." }, { status: 500 });
  }
}
