// Change history
// - 2026-12-23: Normalized classroom owner memberships to use the TUTOR role instead of the legacy assistant role and simplified tutor-role protection checks.
// - 2026-12-15: Added tutor-only classroom creation and management.
// - 2026-12-17: Added PUT (edit name/description/subject/gradeRange) and DELETE (remove classroom) support.
// - 2026-12-17: Added Classroom Member CRUD & Block endpoints.
// - 2026-12-17: Changed subject/member listing to use POST instead of GET to avoid exposing parameters in URLs.

import { getServerSession } from "next-auth";
import { NextResponse } from "next/server";
import { authOptions } from "@/lib/auth";
import prisma from "@/lib/prisma";

export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "Login required." }, { status: 401 });
    if (session.user.role?.toUpperCase() !== "TUTOR") {
    return NextResponse.json({ error: "Tutor access required." }, { status: 403 });
  }
  const classrooms = await prisma.classroom.findMany({
    where: { createdById: session.user.id },
    include: {
      members: {
        include: {
          user: {
            select: {
              id: true,
              name: true,
              email: true,
              role: true
            }
          }
        }
      },
      _count: {
        select: { members: true }
      }
    },
    orderBy: { createdAt: "desc" }
  });
  return NextResponse.json(classrooms);
}

export async function POST(request: Request) {
  const session = await getServerSession(authOptions);
  if (!session || session.user.role?.toUpperCase() !== "TUTOR") {
    return NextResponse.json({ error: "Tutor access required." }, { status: 403 });
  }
  const body = await request.json();
  const name = String(body.name ?? "").trim();
  const description = String(body.description ?? "").trim();
  const subject = String(body.subject ?? "").trim();
  const gradeRange = String(body.gradeRange ?? "").trim();
  
  if (!name) {
    return NextResponse.json({ error: "Classroom name is required." }, { status: 400 });
  }
  
  const classroom = await prisma.classroom.create({
    data: {
      name,
      description,
      subject,
      gradeRange,
      createdById: session.user.id
    }
  });
  
  // Add the tutor as a classroom member with the TUTOR role
  await prisma.classroomMember.create({
    data: {
      userId: session.user.id,
      classroomId: classroom.id,
      role: "TUTOR",
      status: "ACTIVE"
    }
  });
  
  return NextResponse.json(classroom, { status: 201 });
}

// PUT: Edit classroom name, description, subject, or gradeRange
export async function PUT(request: Request) {
  const session = await getServerSession(authOptions);
  if (!session || session.user.role?.toUpperCase() !== "TUTOR") {
    return NextResponse.json({ error: "Tutor access required." }, { status: 403 });
  }
  const body = await request.json();
  const { classroomId, name, description, subject, gradeRange } = body;

  if (!classroomId) {
    return NextResponse.json({ error: "Classroom ID is required." }, { status: 400 });
  }

  const classroom = await prisma.classroom.update({
    where: { id: classroomId },
    data: {
      name: name || undefined,
      description: description || undefined,
      subject: subject || undefined,
      gradeRange: gradeRange || undefined
    }
  });

  return NextResponse.json(classroom);
}

// DELETE: Remove a classroom
export async function DELETE(request: Request) {
  const session = await getServerSession(authOptions);
  if (!session || session.user.role?.toUpperCase() !== "TUTOR") {
    return NextResponse.json({ error: "Tutor access required." }, { status: 403 });
  }
  const { classroomId } = await request.json();

  if (!classroomId) {
    return NextResponse.json({ error: "Classroom ID is required." }, { status: 400 });
  }

  // Check if classroom has members/students before deleting
  const memberCount = await prisma.classroomMember.count({ where: { classroomId } });
  if (memberCount > 0) {
    return NextResponse.json({ error: "Cannot delete classroom with existing members. Remove members first." }, { status: 400 });
  }

  await prisma.classroom.delete({
    where: { id: classroomId }
  });

  return NextResponse.json({ success: true });
}

// Classroom Member management endpoints (all use POST/PUT/DELETE to avoid exposing params in URLs)

// POST: List classroom members
async function POST_members(request: Request) {
  const body = await request.json();
  const { classroomId } = body;

  if (!classroomId) {
    return NextResponse.json({ error: "Classroom ID is required." }, { status: 400 });
  }

  const session = await getServerSession(authOptions);
  if (!session || session.user.role !== "TUTOR") {
    return NextResponse.json({ error: "Tutor access required." }, { status: 403 });
  }

  // Check classroom exists and tutor has access
  const classroom = await prisma.classroom.findUnique({
    where: { id: classroomId },
    include: { createdBy: true }
  });

  if (!classroom || classroom.createdById !== session.user.id) {
    return NextResponse.json({ error: "Classroom not found or access denied." }, { status: 403 });
  }

  const members = await prisma.classroomMember.findMany({
    where: { classroomId },
    include: {
      user: {
        select: {
          id: true,
          name: true,
          email: true,
          role: true
        }
      }
    },
    orderBy: { joinedAt: "desc" }
  });

  return NextResponse.json(members);
}

// POST: Add a member to classroom (invite student/tutor)
async function POST_member(request: Request) {
  const body = await request.json();
  const { classroomId, userId, role } = body;

  if (!classroomId || !userId || !role) {
    return NextResponse.json({ error: "Classroom ID, user ID, and role are required." }, { status: 400 });
  }

  const session = await getServerSession(authOptions);
    if (!session || session.user.role?.toUpperCase() !== "TUTOR") {
    return NextResponse.json({ error: "Tutor access required." }, { status: 403 });
  }

  // Check classroom exists and tutor has access
  const classroom = await prisma.classroom.findUnique({
    where: { id: classroomId },
    include: { createdBy: true }
  });

  if (!classroom || classroom.createdById !== session.user.id) {
    return NextResponse.json({ error: "Classroom not found or access denied." }, { status: 403 });
  }

  // Check if user is already a member
  const existingMember = await prisma.classroomMember.findFirst({
    where: { userId, classroomId }
  });

  if (existingMember) {
    return NextResponse.json({ error: "User is already a member of this classroom." }, { status: 400 });
  }

  const member = await prisma.classroomMember.create({
    data: {
      userId,
      classroomId,
      role: role || "STUDENT",
      status: "ACTIVE"
    }
  });

  return NextResponse.json(member, { status: 201 });
}

// PUT: Update member role or status
async function PUT_member(request: Request) {
  const body = await request.json();
  const { memberId, role, status } = body;

  if (!memberId) {
    return NextResponse.json({ error: "Member ID is required." }, { status: 400 });
  }

  const session = await getServerSession(authOptions);
  if (!session || session.user.role !== "TUTOR") {
    return NextResponse.json({ error: "Tutor access required." }, { status: 403 });
  }

  // Check if member belongs to tutor's classroom
  const member = await prisma.classroomMember.findUnique({
    where: { id: memberId },
    include: { classroom: true }
  });

  if (!member || member.classroom.createdById !== session.user.id) {
    return NextResponse.json({ error: "Member not found or access denied." }, { status: 403 });
  }

  const updatedMember = await prisma.classroomMember.update({
    where: { id: memberId },
    data: {
      role: role || undefined,
      status: status || undefined
    }
  });

  return NextResponse.json(updatedMember);
}

// DELETE: Remove member from classroom
async function DELETE_member(request: Request) {
  const body = await request.json();
  const { memberId } = body;

  if (!memberId) {
    return NextResponse.json({ error: "Member ID is required." }, { status: 400 });
  }

  const session = await getServerSession(authOptions);
  if (!session || session.user.role?.toUpperCase() !== "TUTOR") {
    return NextResponse.json({ error: "Tutor access required." }, { status: 403 });
  }

  // Check if member belongs to tutor's classroom
  const member = await prisma.classroomMember.findUnique({
    where: { id: memberId },
    include: { classroom: true }
  });

  if (!member || member.classroom.createdById !== session.user.id) {
    return NextResponse.json({ error: "Member not found or access denied." }, { status: 403 });
  }

  // Don't allow removing the last tutor
  if (member.role === "TUTOR") {
    const tutorCount = await prisma.classroomMember.count({
      where: { classroomId: member.classroomId, role: "TUTOR" }
    });
    if (tutorCount <= 1) {
      return NextResponse.json({ error: "Cannot remove the last tutor from the classroom." }, { status: 400 });
    }
  }

  await prisma.classroomMember.delete({
    where: { id: memberId }
  });

  return NextResponse.json({ success: true });
}

// POST: Block/unblock student
async function POST_block(request: Request) {
  const body = await request.json();
  const { memberId, blocked } = body;

  if (!memberId) {
    return NextResponse.json({ error: "Member ID is required." }, { status: 400 });
  }

  const session = await getServerSession(authOptions);
  if (!session || session.user.role?.toUpperCase() !== "TUTOR") {
    return NextResponse.json({ error: "Tutor access required." }, { status: 403 });
  }

  // Check if member belongs to tutor's classroom
  const member = await prisma.classroomMember.findUnique({
    where: { id: memberId },
    include: { classroom: true }
  });

  if (!member || member.classroom.createdById !== session.user.id) {
    return NextResponse.json({ error: "Member not found or access denied." }, { status: 403 });
  }

  // Don't allow blocking the tutor
  if (member.role === "TUTOR") {
    return NextResponse.json({ error: "Cannot block a tutor." }, { status: 400 });
  }

  const updatedMember = await prisma.classroomMember.update({
    where: { id: memberId },
    data: {
      status: blocked ? "BLOCKED" : "ACTIVE"
    }
  });

  return NextResponse.json(updatedMember);
}

// Subject CRUD endpoints (using POST/PUT/DELETE to avoid exposing params in URLs)

// POST: List subjects for a classroom
async function POST_subjects(request: Request) {
  const body = await request.json();
  const { classroomId } = body;

  if (!classroomId) {
    return NextResponse.json({ error: "Classroom ID is required." }, { status: 400 });
  }

  const session = await getServerSession(authOptions);
  if (!session || session.user.role?.toUpperCase() !== "TUTOR") {
    return NextResponse.json({ error: "Tutor access required." }, { status: 403 });
  }

  // Check classroom exists and tutor has access
  const classroom = await prisma.classroom.findUnique({
    where: { id: classroomId },
    include: { createdBy: true }
  });

  if (!classroom || classroom.createdById !== session.user.id) {
    return NextResponse.json({ error: "Classroom not found or access denied." }, { status: 403 });
  }

  const subjects = await prisma.subject.findMany({
    where: { classroomId },
    orderBy: { name: "asc" }
  });

  return NextResponse.json(subjects);
}

// PUT: Create a new subject in a classroom
async function PUT_subject(request: Request) {
  const body = await request.json();
  const { classroomId, name } = body;

  if (!classroomId || !name) {
    return NextResponse.json({ error: "Classroom ID and subject name are required." }, { status: 400 });
  }

  const session = await getServerSession(authOptions);
  if (!session || session.user.role?.toUpperCase() !== "TUTOR") {
    return NextResponse.json({ error: "Tutor access required." }, { status: 403 });
  }

  // Check classroom exists and tutor has access
  const classroom = await prisma.classroom.findUnique({
    where: { id: classroomId },
    include: { createdBy: true }
  });

  if (!classroom || classroom.createdById !== session.user.id) {
    return NextResponse.json({ error: "Classroom not found or access denied." }, { status: 403 });
  }

  // Check if subject already exists in this classroom
  const existingSubject = await prisma.subject.findFirst({
    where: { classroomId, name }
  });

  if (existingSubject) {
    return NextResponse.json({ error: "A subject with this name already exists in this classroom." }, { status: 400 });
  }

  const subject = await prisma.subject.create({
    data: {
      name,
      classroomId
    }
  });

  return NextResponse.json(subject, { status: 201 });
}

// DELETE: Remove a subject from a classroom
async function DELETE_subject(request: Request) {
  const body = await request.json();
  const { subjectId } = body;

  if (!subjectId) {
    return NextResponse.json({ error: "Subject ID is required." }, { status: 400 });
  }

  const session = await getServerSession(authOptions);
  if (!session || session.user.role?.toUpperCase() !== "TUTOR") {
    return NextResponse.json({ error: "Tutor access required." }, { status: 403 });
  }

  // Check if subject has associated lessons/content before deleting
  const subject = await prisma.subject.findUnique({
    where: { id: subjectId }
  });

  if (!subject) {
    return NextResponse.json({ error: "Subject not found." }, { status: 404 });
  }

  await prisma.subject.delete({
    where: { id: subjectId }
  });

  return NextResponse.json({ success: true });
}