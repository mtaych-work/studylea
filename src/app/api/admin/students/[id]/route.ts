// Change history
// - 2026-12-23: Replaced the hard classroom block with a dependency-aware confirmation; proceeding stores the student, classroom memberships, progress, coins, and all other dependencies together in Deletion Records.
// - 2026-12-17: Created admin API to edit or delete an individual student account; deletion is blocked while any classroom membership remains.

import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import prisma from "@/lib/prisma";
import { getActiveSession } from "@/lib/account-access";
import {
  USER_SNAPSHOT_SELECT,
  buildDeletionDependencyPrompt,
  getUserLinkedRecordsSummary,
  moveAccountsToDeletionRecords,
} from "@/lib/deletion-logs";
import { studentPlaceholderEmail } from "@/lib/student-csv";

type Context = { params: { id: string } };

/**
 * Returns the active administrator session, or null when the caller is not an admin.
 */
async function adminSession() {
  const session = await getActiveSession();
  return session?.user.role === "ADMIN" ? session : null;
}

export async function PATCH(request: Request, { params }: Context) {
  const session = await adminSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const existing = await prisma.user.findUnique({
      where: { id: params.id },
      select: { id: true, role: true, studentId: true, email: true },
    });
    if (!existing) return NextResponse.json({ error: "Student not found." }, { status: 404 });
    if (existing.role !== "STUDENT") {
      return NextResponse.json({ error: "Only student accounts can be edited here." }, { status: 400 });
    }

    const body = await request.json();
    const data: { name?: string; studentId?: string; email?: string; password?: string; mustChangePassword?: boolean } = {};

    if (typeof body.name === "string") {
      const name = body.name.trim();
      if (!name) return NextResponse.json({ error: "Student name is required." }, { status: 400 });
      data.name = name.slice(0, 120);
    }

    if (typeof body.studentId === "string") {
      const studentId = body.studentId.trim();
      if (!studentId || studentId.length > 64 || !/^[A-Za-z0-9._@-]+$/.test(studentId)) {
        return NextResponse.json({ error: "Enter a valid Student ID (up to 64 letters, numbers, dots, underscores, @, or hyphens)." }, { status: 400 });
      }
      if (studentId.toLowerCase() !== (existing.studentId || "").toLowerCase()) {
        // Student IDs are login identifiers, so they must remain unique case-insensitively.
        const taken = await prisma.user.findFirst({
          where: { id: { not: existing.id }, studentId: { equals: studentId, mode: "insensitive" } },
          select: { id: true },
        });
        if (taken) return NextResponse.json({ error: "That Student ID is already in use." }, { status: 409 });
        data.studentId = studentId;
        // Keep generated placeholder emails aligned with the new Student ID when
        // the account still uses an auto-generated Studylea address.
        if (existing.email.endsWith("@studylea.com")) {
          const nextEmail = studentPlaceholderEmail(studentId);
          if (nextEmail !== existing.email) {
            const emailTaken = await prisma.user.findUnique({ where: { email: nextEmail }, select: { id: true } });
            if (emailTaken && emailTaken.id !== existing.id) {
              return NextResponse.json({ error: "The generated email for that Student ID is already in use." }, { status: 409 });
            }
            data.email = nextEmail;
          }
        }
      }
    }

    if (typeof body.password === "string" && body.password.length > 0) {
      if (body.password.length < 6 || body.password.length > 128) {
        return NextResponse.json({ error: "Password must be between 6 and 128 characters." }, { status: 400 });
      }
      data.password = await bcrypt.hash(body.password, 12);
      data.mustChangePassword = true;
    }

    if (Object.keys(data).length === 0) {
      return NextResponse.json({ error: "No student changes were provided." }, { status: 400 });
    }

    const student = await prisma.user.update({
      where: { id: existing.id },
      data,
      select: { id: true, name: true, email: true, studentId: true },
    });
    return NextResponse.json({ student });
  } catch (error) {
    console.error("Update student error:", error);
    return NextResponse.json({ error: "Could not update the student account." }, { status: 500 });
  }
}

export async function DELETE(request: Request, { params }: Context) {
  const session = await adminSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const force = new URL(request.url).searchParams.get("force") === "true";

  try {
    const student = await prisma.user.findUnique({
      where: { id: params.id },
      select: USER_SNAPSHOT_SELECT,
    });
    if (!student) return NextResponse.json({ error: "Student not found." }, { status: 404 });
    if (student.role !== "STUDENT") {
      return NextResponse.json({ error: "Only student accounts can be deleted here." }, { status: 400 });
    }

    const linked = await getUserLinkedRecordsSummary(student.id);
    if (linked.total > 0 && !force) {
      return NextResponse.json(buildDeletionDependencyPrompt(linked, "This student"), { status: 409 });
    }

    const moved = await moveAccountsToDeletionRecords([student.id]);
    if (moved.deletedCount === 0) {
      return NextResponse.json({ error: "Student not found." }, { status: 404 });
    }
    return NextResponse.json({
      success: true,
      movedToDeletionLog: true,
      totalLinked: linked.total,
      movedRecords: linked.total,
    });
  } catch (error) {
    console.error("Delete student error:", error);
    return NextResponse.json({ error: "Could not delete the student account." }, { status: 500 });
  }
}
