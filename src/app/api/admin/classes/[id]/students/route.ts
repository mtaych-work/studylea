// Change history
// - 2026-12-17: Created admin endpoint returning one classroom and its enrolled students (with their other classroom memberships) for the class student management screen.

import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getActiveSession } from "@/lib/account-access";

type Context = { params: { id: string } };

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

  const classroom = await prisma.classroom.findUnique({
    where: { id: params.id },
    select: {
      id: true,
      name: true,
      subject: true,
      description: true,
      createdBy: { select: { id: true, name: true, email: true } },
      members: {
        where: { role: "STUDENT" },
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
              classroomMembers: {
                select: {
                  id: true,
                  status: true,
                  classroomId: true,
                  classroom: { select: { id: true, name: true, subject: true } },
                },
              },
            },
          },
        },
      },
    },
  });

  if (!classroom) return NextResponse.json({ error: "Class not found." }, { status: 404 });
  return NextResponse.json({ classroom });
}
