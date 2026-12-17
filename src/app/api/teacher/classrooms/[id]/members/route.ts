// Change history
// - 2026-12-17: Added duplicate student ID confirmation with overwrite or reject handling for manually added students.
// - 2026-12-17: Added teacher API to add students to a classroom, creating a default-password student account when needed.

import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import prisma from "@/lib/prisma";
import { newLearnerTrialEndsAt } from "@/lib/account-access";
import { DEFAULT_STUDENT_PASSWORD, getTeacherSession } from "@/lib/teacher-classrooms";
import { studentPlaceholderEmail } from "@/lib/student-csv";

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
    const studentId = typeof body.studentId === "string" ? body.studentId.trim() : "";
    const suppliedPassword = typeof body.password === "string" ? body.password : "";
    if (!name) {
      return NextResponse.json({ error: "Enter the student's name." }, { status: 400 });
    }
    if (!studentId || studentId.length > 64 || !/^[A-Za-z0-9._@-]+$/.test(studentId)) {
      return NextResponse.json({ error: "Enter a valid Student ID (up to 64 letters, numbers, dots, underscores, @, or hyphens)." }, { status: 400 });
    }
    if (suppliedPassword && (suppliedPassword.length < 6 || suppliedPassword.length > 128)) {
      return NextResponse.json({ error: "Password must be between 6 and 128 characters." }, { status: 400 });
    }
    const email = studentPlaceholderEmail(studentId);
    const duplicateAction = body.duplicateAction === "overwrite" || body.duplicateAction === "reject"
      ? body.duplicateAction
      : undefined;

    const existingUser = await prisma.user.findFirst({
      where: {
        OR: [
          { studentId: { equals: studentId, mode: "insensitive" } },
          { email },
        ],
      },
    });
    if (existingUser && existingUser.role !== "STUDENT") {
      return NextResponse.json({ error: "This student ID belongs to a non-student account." }, { status: 400 });
    }

    const existingMember = existingUser
      ? await prisma.classroomMember.findUnique({ where: { userId_classroomId: { userId: existingUser.id, classroomId: classroom.id } } })
      : null;

    if (existingUser && !duplicateAction) {
      return NextResponse.json({
        error: "A student with this Student ID already exists. Choose to overwrite the existing student or reject this entry.",
        code: "DUPLICATE_STUDENT_ID",
        duplicate: {
          studentId: existingUser.studentId || studentId,
          name: existingUser.name,
          email: existingUser.email,
          alreadyMember: Boolean(existingMember),
        },
      }, { status: 409 });
    }

    if (existingUser && duplicateAction === "reject") {
      return NextResponse.json({
        error: "Entry rejected because a student with this Student ID already exists.",
        code: "DUPLICATE_REJECTED",
        rejected: true,
      }, { status: 409 });
    }

    const plainPassword = suppliedPassword || DEFAULT_STUDENT_PASSWORD;
    let createdAccount = false;
    let overwritten = false;

    const member = await prisma.$transaction(async (tx) => {
      let userId = existingUser?.id;
      if (userId && existingUser) {
        overwritten = true;
        const nextEmail = existingUser.email.endsWith("@student.local") ? email : existingUser.email;
        if (nextEmail !== existingUser.email) {
          const conflictingEmail = await tx.user.findUnique({ where: { email: nextEmail }, select: { id: true } });
          if (conflictingEmail && conflictingEmail.id !== existingUser.id) {
            throw new Error("PLACEHOLDER_EMAIL_CONFLICT");
          }
        }
        await tx.user.update({
          where: { id: userId },
          data: {
            name: name.slice(0, 120),
            studentId: existingUser.studentId || studentId,
            email: nextEmail,
            password: await bcrypt.hash(plainPassword, 12),
            mustChangePassword: true,
          },
        });
        if (existingMember) {
          return tx.classroomMember.findUniqueOrThrow({
            where: { id: existingMember.id },
            include: memberInclude,
          });
        }
      }
      if (!userId) {
        const user = await tx.user.create({
          data: {
            name: name.slice(0, 120),
            studentId,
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
      overwritten,
      temporaryPassword: createdAccount || overwritten ? plainPassword : null,
    }, { status: overwritten ? 200 : 201 });
  } catch (error) {
    if (error instanceof Error && error.message === "PLACEHOLDER_EMAIL_CONFLICT") {
      return NextResponse.json({ error: "The generated email for this Student ID is already in use." }, { status: 409 });
    }
    console.error("Add classroom student error:", error);
    return NextResponse.json({ error: "Could not add the student to the classroom." }, { status: 500 });
  }
}
