// Change history
// - 2026-12-17: Added teacher API to add students to a classroom, creating a default-password student account when needed.

import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import prisma from "@/lib/prisma";
import { newLearnerTrialEndsAt } from "@/lib/account-access";
import { DEFAULT_STUDENT_PASSWORD, getTeacherSession, isValidEmail } from "@/lib/teacher-classrooms";

type Context = { params: { id: string } };

const memberInclude = {
  user: { select: { id: true, name: true, email: true, studentId: true, role: true, mustChangePassword: true } },
};

export async function POST(request: Request, { params }: Context) {
  const session = await getTeacherSession();
  if (!session) return NextResponse.json({ error: "Teacher access required." }, { status: 403 });

  const classroom = await prisma.classroom.findFirst({ where: { id: params.id, createdById: session.user.id } });
  if (!classroom) return NextResponse.json({ error: "Classroom not found." }, { status: 404 });

  try {
    const body = await request.json();
    const name = typeof body.name === "string" ? body.name.trim() : "";
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const suppliedPassword = typeof body.password === "string" ? body.password : "";
    if (!name || !email || !isValidEmail(email)) {
      return NextResponse.json({ error: "Enter the student's name and a valid email address." }, { status: 400 });
    }
    if (suppliedPassword && (suppliedPassword.length < 6 || suppliedPassword.length > 128)) {
      return NextResponse.json({ error: "Password must be between 6 and 128 characters." }, { status: 400 });
    }

    const existingUser = await prisma.user.findUnique({ where: { email } });
    if (existingUser && existingUser.role !== "STUDENT") {
      return NextResponse.json({ error: "This email belongs to a non-student account." }, { status: 400 });
    }

    const existingMember = existingUser
      ? await prisma.classroomMember.findUnique({ where: { userId_classroomId: { userId: existingUser.id, classroomId: classroom.id } } })
      : null;
    if (existingMember) {
      return NextResponse.json({ error: "This student is already in the classroom." }, { status: 409 });
    }

    const plainPassword = suppliedPassword || DEFAULT_STUDENT_PASSWORD;
    let createdAccount = false;

    const member = await prisma.$transaction(async (tx) => {
      let userId = existingUser?.id;
      if (!userId) {
        const user = await tx.user.create({
          data: {
            name: name.slice(0, 120),
            email,
            password: await bcrypt.hash(plainPassword, 12),
            role: "STUDENT",
            mustChangePassword: true,
            trialEndsAt: await newLearnerTrialEndsAt("STUDENT"),
            termsAcceptedAt: new Date(),
            privacyAcceptedAt: new Date(),
          },
          select: { id: true },
        });
        userId = user.id;
        createdAccount = true;
      }

      return tx.classroomMember.create({
        data: { userId, classroomId: classroom.id, role: "STUDENT", status: "ACTIVE" },
        include: memberInclude,
      });
    });

    return NextResponse.json({
      member,
      createdAccount,
      temporaryPassword: createdAccount ? plainPassword : null,
    }, { status: 201 });
  } catch (error) {
    console.error("Add classroom student error:", error);
    return NextResponse.json({ error: "Could not add the student to the classroom." }, { status: 500 });
  }
}
