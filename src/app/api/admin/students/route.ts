// Change history
// - 2026-12-17: Created admin student management API to list student accounts and classrooms, and to create student accounts with duplicate overwrite/reject handling and optional classroom assignment.

import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import prisma from "@/lib/prisma";
import { getActiveSession, newLearnerTrialEndsAt } from "@/lib/account-access";
import { DEFAULT_STUDENT_PASSWORD } from "@/lib/teacher-classrooms";
import { studentPlaceholderEmail } from "@/lib/student-csv";

/**
 * Returns the active administrator session, or null when the request is not
 * authenticated as an admin. All handlers in the admin student API use this.
 */
async function adminSession() {
  const session = await getActiveSession();
  return session?.user.role === "ADMIN" ? session : null;
}

/**
 * Normalizes a list of classroom IDs supplied by the admin UI.
 * Keeps only non-empty strings, removes duplicates, and caps the list size.
 */
function parseClassroomIds(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return Array.from(
    new Set(
      value
        .filter((item): item is string => typeof item === "string")
        .map((item) => item.trim())
        .filter(Boolean),
    ),
  ).slice(0, 200);
}

export async function GET() {
  const session = await adminSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const [students, classrooms] = await Promise.all([
    // Student accounts carry their classroom memberships so the admin UI can
    // show each student's classes and guard deletion while memberships remain.
    prisma.user.findMany({
      where: { role: "STUDENT" },
      select: {
        id: true,
        name: true,
        email: true,
        studentId: true,
        mustChangePassword: true,
        createdAt: true,
        classroomMembers: {
          include: {
            classroom: {
              select: {
                id: true,
                name: true,
                subject: true,
                createdBy: { select: { name: true, email: true } },
              },
            },
          },
          orderBy: { joinedAt: "asc" },
        },
      },
      orderBy: [{ name: "asc" }, { createdAt: "desc" }],
    }),
    // Every classroom across all teachers is available for admin assignment.
    prisma.classroom.findMany({
      select: {
        id: true,
        name: true,
        subject: true,
        createdBy: { select: { name: true, email: true } },
        _count: { select: { members: true } },
      },
      orderBy: [{ subject: "asc" }, { name: "asc" }],
    }),
  ]);

  return NextResponse.json({
    students: students.map((student) => ({
      id: student.id,
      name: student.name,
      email: student.email,
      studentId: student.studentId,
      mustChangePassword: student.mustChangePassword,
      createdAt: student.createdAt,
      memberships: student.classroomMembers.map((member) => ({
        id: member.id,
        classroomId: member.classroomId,
        status: member.status,
        classroom: member.classroom,
      })),
    })),
    classrooms,
  });
}

export async function POST(request: Request) {
  const session = await adminSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const body = await request.json();
    const name = typeof body.name === "string" ? body.name.trim() : "";
    const studentId = typeof body.studentId === "string" ? body.studentId.trim() : "";
    const suppliedPassword = typeof body.password === "string" ? body.password : "";
    const classroomIds = parseClassroomIds(body.classroomIds);
    const duplicateAction = body.duplicateAction === "overwrite" || body.duplicateAction === "reject"
      ? body.duplicateAction
      : undefined;

    // Validate the same fields that the student creation form and CSV importer enforce.
    if (!name) return NextResponse.json({ error: "Enter the student's name." }, { status: 400 });
    if (!studentId || studentId.length > 64 || !/^[A-Za-z0-9._@-]+$/.test(studentId)) {
      return NextResponse.json({ error: "Enter a valid Student ID (up to 64 letters, numbers, dots, underscores, @, or hyphens)." }, { status: 400 });
    }
    if (suppliedPassword && (suppliedPassword.length < 6 || suppliedPassword.length > 128)) {
      return NextResponse.json({ error: "Password must be between 6 and 128 characters." }, { status: 400 });
    }

    // Make sure every requested classroom exists before creating the account so
    // the transaction cannot fail halfway through assigning memberships.
    if (classroomIds.length > 0) {
      const foundClassrooms = await prisma.classroom.findMany({
        where: { id: { in: classroomIds } },
        select: { id: true },
      });
      if (foundClassrooms.length !== classroomIds.length) {
        return NextResponse.json({ error: "One or more selected classrooms no longer exist." }, { status: 400 });
      }
    }

    const email = studentPlaceholderEmail(studentId);
    const existingUser = await prisma.user.findFirst({
      where: {
        OR: [
          { studentId: { equals: studentId, mode: "insensitive" } },
          { email },
        ],
      },
      select: { id: true, role: true, studentId: true, email: true, name: true },
    });
    if (existingUser && existingUser.role !== "STUDENT") {
      return NextResponse.json({ error: "This student ID belongs to a non-student account." }, { status: 400 });
    }

    if (existingUser && !duplicateAction) {
      return NextResponse.json({
        error: "A student with this Student ID already exists. Choose to overwrite the existing student or reject this entry.",
        code: "DUPLICATE_STUDENT_ID",
        duplicate: {
          studentId: existingUser.studentId || studentId,
          name: existingUser.name,
          email: existingUser.email,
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
    const passwordHash = await bcrypt.hash(plainPassword, 12);
    let createdAccount = false;
    let overwritten = false;

    const student = await prisma.$transaction(async (tx) => {
      let userId = existingUser?.id;

      if (userId && existingUser) {
        overwritten = true;
        // Legacy imported students may still use @student.local addresses; move
        // them to the standard placeholder email when it is available.
        const nextEmail = existingUser.email.endsWith("@student.local") ? email : existingUser.email;
        if (nextEmail !== existingUser.email) {
          const conflict = await tx.user.findUnique({ where: { email: nextEmail }, select: { id: true } });
          if (conflict && conflict.id !== existingUser.id) throw new Error("PLACEHOLDER_EMAIL_CONFLICT");
        }
        await tx.user.update({
          where: { id: userId },
          data: {
            name: name.slice(0, 120),
            studentId: existingUser.studentId || studentId,
            email: nextEmail,
            password: passwordHash,
            mustChangePassword: true,
          },
        });
      } else {
        const conflict = await tx.user.findUnique({ where: { email }, select: { id: true } });
        if (conflict) throw new Error("PLACEHOLDER_EMAIL_CONFLICT");
        const created = await tx.user.create({
          data: {
            name: name.slice(0, 120),
            studentId,
            email,
            password: passwordHash,
            role: "STUDENT",
            mustChangePassword: true,
            trialEndsAt: await newLearnerTrialEndsAt("STUDENT"),
            termsAcceptedAt: new Date(),
            privacyAcceptedAt: new Date(),
          },
          select: { id: true },
        });
        userId = created.id;
        createdAccount = true;
      }

      // Assign the student to every selected classroom, preserving existing memberships.
      for (const classroomId of classroomIds) {
        const membership = await tx.classroomMember.findUnique({
          where: { userId_classroomId: { userId: userId as string, classroomId } },
          select: { id: true },
        });
        if (!membership) {
          await tx.classroomMember.create({
            data: { userId: userId as string, classroomId, role: "STUDENT", status: "ACTIVE" },
          });
        }
      }

      return tx.user.findUniqueOrThrow({
        where: { id: userId as string },
        select: { id: true, name: true, email: true, studentId: true, createdAt: true },
      });
    });

    return NextResponse.json({
      student,
      createdAccount,
      overwritten,
      temporaryPassword: createdAccount || overwritten ? plainPassword : null,
    }, { status: overwritten ? 200 : 201 });
  } catch (error) {
    if (error instanceof Error && error.message === "PLACEHOLDER_EMAIL_CONFLICT") {
      return NextResponse.json({ error: "The generated email for this Student ID is already in use." }, { status: 409 });
    }
    console.error("Create student error:", error);
    return NextResponse.json({ error: "Could not create the student account." }, { status: 500 });
  }
}
