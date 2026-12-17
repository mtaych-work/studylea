// Change history
// - 2026-12-17: Added teacher API to edit, block/unblock, reset password, and remove classroom students.

import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import prisma from "@/lib/prisma";
import { getTeacherSession, isValidEmail } from "@/lib/teacher-classrooms";

type Context = { params: { id: string; memberId: string } };

const memberInclude = {
  user: { select: { id: true, name: true, email: true, studentId: true, role: true, mustChangePassword: true } },
};

async function findOwnedMember(classroomId: string, memberId: string, teacherId: string) {
  const classroom = await prisma.classroom.findFirst({ where: { id: classroomId, createdById: teacherId }, select: { id: true } });
  if (!classroom) return null;
  return prisma.classroomMember.findFirst({
    where: { id: memberId, classroomId },
    include: { user: true },
  });
}

export async function PATCH(request: Request, { params }: Context) {
  const session = await getTeacherSession();
  if (!session) return NextResponse.json({ error: "Teacher access required." }, { status: 403 });
  const member = await findOwnedMember(params.id, params.memberId, session.user.id);
  if (!member) return NextResponse.json({ error: "Student not found in this classroom." }, { status: 404 });

  try {
    const body = await request.json();

    if (typeof body.status === "string") {
      if (body.status !== "ACTIVE" && body.status !== "BLOCKED") {
        return NextResponse.json({ error: "Status must be ACTIVE or BLOCKED." }, { status: 400 });
      }
      if (member.role !== "STUDENT" && body.status === "BLOCKED") {
        return NextResponse.json({ error: "A teacher cannot be blocked." }, { status: 400 });
      }
    }

    const userData: { name?: string; email?: string; password?: string; mustChangePassword?: boolean } = {};
    if (typeof body.name === "string") {
      const name = body.name.trim();
      if (!name) return NextResponse.json({ error: "Student name is required." }, { status: 400 });
      userData.name = name.slice(0, 120);
    }
    if (typeof body.email === "string") {
      const email = body.email.trim().toLowerCase();
      if (!isValidEmail(email)) return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
      if (email !== member.user.email) {
        const taken = await prisma.user.findUnique({ where: { email }, select: { id: true } });
        if (taken && taken.id !== member.userId) {
          return NextResponse.json({ error: "That email address is already in use." }, { status: 409 });
        }
        userData.email = email;
      }
    }
    if (typeof body.password === "string" && body.password.length > 0) {
      if (body.password.length < 6 || body.password.length > 128) {
        return NextResponse.json({ error: "Password must be between 6 and 128 characters." }, { status: 400 });
      }
      userData.password = await bcrypt.hash(body.password, 12);
      userData.mustChangePassword = true;
    }

    const updated = await prisma.$transaction(async (tx) => {
      if (Object.keys(userData).length > 0) {
        await tx.user.update({ where: { id: member.userId }, data: userData });
      }
      if (typeof body.status === "string" && body.status !== member.status) {
        return tx.classroomMember.update({
          where: { id: member.id },
          data: { status: body.status },
          include: memberInclude,
        });
      }
      return tx.classroomMember.findUniqueOrThrow({ where: { id: member.id }, include: memberInclude });
    });

    return NextResponse.json({ member: updated });
  } catch (error) {
    console.error("Update classroom student error:", error);
    return NextResponse.json({ error: "Could not update the student." }, { status: 500 });
  }
}

export async function DELETE(_request: Request, { params }: Context) {
  const session = await getTeacherSession();
  if (!session) return NextResponse.json({ error: "Teacher access required." }, { status: 403 });
  const member = await findOwnedMember(params.id, params.memberId, session.user.id);
  if (!member) return NextResponse.json({ error: "Student not found in this classroom." }, { status: 404 });
  if (member.role !== "STUDENT") {
    return NextResponse.json({ error: "Only students can be removed from a classroom." }, { status: 400 });
  }

  try {
    await prisma.classroomMember.delete({ where: { id: member.id } });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Remove classroom student error:", error);
    return NextResponse.json({ error: "Could not remove the student." }, { status: 500 });
  }
}
