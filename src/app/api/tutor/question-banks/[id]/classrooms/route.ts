import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getTutorSession } from "@/lib/tutor-classrooms";

type Context = { params: { id: string } };

async function findOwnedBank(id: string, userId: string, role: string) {
  return prisma.questionBank.findFirst({
    where: role === "ADMIN" ? { id } : { id, createdById: userId },
    select: { id: true },
  });
}

async function listAssignments(questionBankId: string) {
  return prisma.classroomQuestionBank.findMany({
    where: { questionBankId },
    orderBy: { assignedAt: "desc" },
    select: {
      id: true,
      classroomId: true,
      isActive: true,
      assignedAt: true,
      classroom: { select: { id: true, name: true, subject: true } },
    },
  });
}

export async function GET(_request: Request, { params }: Context) {
  const session = await getTutorSession();
  if (!session) return NextResponse.json({ error: "Tutor access required." }, { status: 403 });

  if (!(await findOwnedBank(params.id, session.user.id, session.user.role))) {
    return NextResponse.json({ error: "Question bank not found." }, { status: 404 });
  }

  const assignments = await listAssignments(params.id);
  return NextResponse.json({ assignments }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request, { params }: Context) {
  const session = await getTutorSession();
  if (!session) return NextResponse.json({ error: "Tutor access required." }, { status: 403 });

  if (!(await findOwnedBank(params.id, session.user.id, session.user.role))) {
    return NextResponse.json({ error: "Question bank not found." }, { status: 404 });
  }

  try {
    const body = await request.json();
    const classroomId = typeof body.classroomId === "string" ? body.classroomId.trim() : "";
    const isActive = typeof body.isActive === "boolean" ? body.isActive : true;

    if (!classroomId) {
      return NextResponse.json({ error: "Classroom ID is required." }, { status: 400 });
    }

    const classroom = await prisma.classroom.findFirst({
      where: session.user.role === "ADMIN" ? { id: classroomId } : { id: classroomId, createdById: session.user.id },
      select: { id: true },
    });
    if (!classroom) {
      return NextResponse.json({ error: "Classroom not found." }, { status: 404 });
    }

    await prisma.classroomQuestionBank.upsert({
      where: { classroomId_questionBankId: { classroomId, questionBankId: params.id } },
      create: { classroomId, questionBankId: params.id, isActive },
      update: { isActive },
    });

    const assignments = await listAssignments(params.id);
    return NextResponse.json({ assignments });
  } catch (error) {
    console.error("Assign question bank to classroom error:", error);
    return NextResponse.json({ error: "Could not assign question bank to classroom." }, { status: 500 });
  }
}

export async function PATCH(request: Request, { params }: Context) {
  const session = await getTutorSession();
  if (!session) return NextResponse.json({ error: "Tutor access required." }, { status: 403 });

  if (!(await findOwnedBank(params.id, session.user.id, session.user.role))) {
    return NextResponse.json({ error: "Question bank not found." }, { status: 404 });
  }

  try {
    const body = await request.json();
    const classroomId = typeof body.classroomId === "string" ? body.classroomId.trim() : "";
    const isActive = typeof body.isActive === "boolean" ? body.isActive : undefined;

    if (!classroomId || isActive === undefined) {
      return NextResponse.json({ error: "classroomId and isActive are required." }, { status: 400 });
    }

    await prisma.classroomQuestionBank.updateMany({
      where: { questionBankId: params.id, classroomId },
      data: { isActive },
    });

    const assignments = await listAssignments(params.id);
    return NextResponse.json({ assignments });
  } catch (error) {
    console.error("Update question bank classroom assignment error:", error);
    return NextResponse.json({ error: "Could not update classroom assignment." }, { status: 500 });
  }
}

export async function DELETE(request: Request, { params }: Context) {
  const session = await getTutorSession();
  if (!session) return NextResponse.json({ error: "Tutor access required." }, { status: 403 });

  if (!(await findOwnedBank(params.id, session.user.id, session.user.role))) {
    return NextResponse.json({ error: "Question bank not found." }, { status: 404 });
  }

  const url = new URL(request.url);
  let classroomId = url.searchParams.get("classroomId")?.trim() || "";
  if (!classroomId) {
    const body = await request.json().catch(() => ({}));
    if (typeof body.classroomId === "string") classroomId = body.classroomId.trim();
  }

  if (!classroomId) {
    return NextResponse.json({ error: "classroomId is required." }, { status: 400 });
  }

  await prisma.classroomQuestionBank.deleteMany({
    where: { questionBankId: params.id, classroomId },
  });

  const assignments = await listAssignments(params.id);
  return NextResponse.json({ assignments });
}
