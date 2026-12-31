import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getTutorSession } from "@/lib/tutor-classrooms";
import { sanitizeTopicFolder } from "@/lib/coding-practicals";
import { moveTutorPracticalToTrash } from "@/lib/tutor-trash";

export const dynamic = "force-dynamic";

async function loadOwnedPractical(id: string, userId: string, role?: string) {
  const practical = await prisma.codingPractical.findUnique({
    where: { id },
    include: {
      questions: { orderBy: { orderIndex: "asc" } },
      classrooms: { include: { classroom: { select: { id: true, name: true, subject: true } } } },
    },
  });
  if (!practical) return { error: NextResponse.json({ error: "Not found" }, { status: 404 }) };
  const isAdmin = role?.toUpperCase() === "ADMIN";
  if (!isAdmin && practical.createdById !== userId) {
    return { error: NextResponse.json({ error: "Forbidden" }, { status: 403 }) };
  }
  return { practical };
}

export async function GET(_req: Request, { params }: { params: { id: string } }) {
  const session = await getTutorSession();
  if (!session) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const { practical, error } = await loadOwnedPractical(params.id, session.user.id, session.user.role);
  if (error) return error;
  return NextResponse.json({
    practical: {
      ...practical,
      hasPdf: Boolean(practical.readmePdfBase64),
      readmePdfBase64: undefined,
    },
  });
}

export async function PATCH(req: Request, { params }: { params: { id: string } }) {
  const session = await getTutorSession();
  if (!session) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const { practical, error } = await loadOwnedPractical(params.id, session.user.id, session.user.role);
  if (error) return error;

  const body = await req.json().catch(() => ({}));
  const data: Record<string, unknown> = {};

  if (typeof body.title === "string" && body.title.trim()) data.title = body.title.trim();
  if (typeof body.topicFolder === "string" && body.topicFolder.trim()) {
    data.topicFolder = sanitizeTopicFolder(body.topicFolder);
  }
  if (typeof body.summary === "string") data.summary = body.summary.trim() || null;
  if (typeof body.readmeMarkdown === "string") data.readmeMarkdown = body.readmeMarkdown;
  if (Number.isInteger(body.exerciseNumber) && body.exerciseNumber > 0) {
    data.exerciseNumber = Number(body.exerciseNumber);
  }
  if (body.status === "PUBLISHED" || body.status === "DRAFT") {
    data.status = body.status;
  }
  if (typeof body.solutionsReleased === "boolean") {
    data.solutionsReleased = body.solutionsReleased;
    data.solutionsReleasedAt = body.solutionsReleased ? practical.solutionsReleasedAt ?? new Date() : null;
  }

  const updated = await prisma.$transaction(async (tx) => {
    if (Array.isArray(body.classroomIds)) {
      const ids = body.classroomIds.filter((x: unknown): x is string => typeof x === "string" && x.trim().length > 0);
      await tx.classroomCodingPractical.deleteMany({ where: { practicalId: params.id } });
      if (ids.length > 0) {
        await tx.classroomCodingPractical.createMany({
          data: ids.map((classroomId: string) => ({ practicalId: params.id, classroomId, isActive: true })),
          skipDuplicates: true,
        });
      }
    }

    if (Array.isArray(body.questions)) {
      await tx.codingPracticalQuestion.deleteMany({ where: { practicalId: params.id } });
      if (body.questions.length > 0) {
        await tx.codingPracticalQuestion.createMany({
          data: body.questions.map((q: Record<string, unknown>, idx: number) => ({
            practicalId: params.id,
            orderIndex: Number.isInteger(q.orderIndex) && Number(q.orderIndex) > 0 ? Number(q.orderIndex) : idx + 1,
            title: typeof q.title === "string" && q.title.trim() ? q.title.trim() : `Question ${idx + 1}`,
            prompt: typeof q.prompt === "string" ? q.prompt : "",
            functionSignature: typeof q.functionSignature === "string" ? q.functionSignature : "",
            hints: typeof q.hints === "string" ? q.hints : null,
            examples: typeof q.examples === "string" ? q.examples : null,
            explanation: typeof q.explanation === "string" ? q.explanation : null,
            starterCode: typeof q.starterCode === "string" ? q.starterCode : "",
            solutionCode: typeof q.solutionCode === "string" ? q.solutionCode : "",
            testcasesCode: typeof q.testcasesCode === "string" ? q.testcasesCode : "",
          })),
        });
      }
    }

    return tx.codingPractical.update({
      where: { id: params.id },
      data,
      include: {
        questions: { orderBy: { orderIndex: "asc" } },
        classrooms: { include: { classroom: { select: { id: true, name: true, subject: true } } } },
      },
    });
  });

  return NextResponse.json({
    practical: {
      ...updated,
      hasPdf: Boolean(updated.readmePdfBase64),
      readmePdfBase64: undefined,
    },
  });
}

export async function DELETE(_req: Request, { params }: { params: { id: string } }) {
  const session = await getTutorSession();
  if (!session) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const { practical, error } = await loadOwnedPractical(params.id, session.user.id, session.user.role);
  if (error) return error;

  const moved = await moveTutorPracticalToTrash(params.id, practical.createdById);
  if (!moved.ok) return NextResponse.json({ error: moved.error }, { status: 404 });
  return NextResponse.json({ ok: true, movedToTrash: true });
}
