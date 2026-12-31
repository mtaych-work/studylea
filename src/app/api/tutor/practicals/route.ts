import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getTutorSession } from "@/lib/tutor-classrooms";
import { sanitizeTopicFolder, type PracticalQuestionPayload } from "@/lib/coding-practicals";

export const dynamic = "force-dynamic";

export async function GET() {
  const session = await getTutorSession();
  if (!session) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const isAdmin = session.user.role?.toUpperCase() === "ADMIN";
  const practicals = await prisma.codingPractical.findMany({
    where: isAdmin ? {} : { createdById: session.user.id },
    include: {
      questions: {
        orderBy: { orderIndex: "asc" },
        select: {
          id: true,
          orderIndex: true,
          title: true,
          functionSignature: true,
        },
      },
      classrooms: {
        include: { classroom: { select: { id: true, name: true, subject: true } } },
      },
    },
    orderBy: [{ exerciseNumber: "asc" }, { createdAt: "desc" }],
  });

  return NextResponse.json({
    practicals: practicals.map((p) => ({
      id: p.id,
      exerciseNumber: p.exerciseNumber,
      title: p.title,
      topicFolder: p.topicFolder,
      summary: p.summary,
      status: p.status,
      solutionsReleased: p.solutionsReleased,
      solutionsReleasedAt: p.solutionsReleasedAt,
      hasPdf: Boolean(p.readmePdfBase64),
      questionCount: p.questions.length,
      questions: p.questions,
      classrooms: p.classrooms.map((c) => ({
        id: c.classroom.id,
        name: c.classroom.name,
        subject: c.classroom.subject,
        isActive: c.isActive,
      })),
      createdAt: p.createdAt,
      updatedAt: p.updatedAt,
    })),
  });
}

export async function POST(req: Request) {
  const session = await getTutorSession();
  if (!session) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const body = await req.json().catch(() => null);
  if (!body || typeof body.title !== "string" || !body.title.trim()) {
    return NextResponse.json({ error: "Title is required." }, { status: 400 });
  }

  const isAdmin = session.user.role?.toUpperCase() === "ADMIN";
  const agg = await prisma.codingPractical.aggregate({
    where: isAdmin ? {} : { createdById: session.user.id },
    _max: { exerciseNumber: true },
  });
  const nextNumber =
    Number.isInteger(body.exerciseNumber) && body.exerciseNumber > 0
      ? Number(body.exerciseNumber)
      : (agg._max.exerciseNumber ?? 0) + 1;

  const classroomIds: string[] = Array.isArray(body.classroomIds)
    ? body.classroomIds.filter((id: unknown): id is string => typeof id === "string" && id.trim().length > 0)
    : [];

  const questions: PracticalQuestionPayload[] = Array.isArray(body.questions)
    ? body.questions.map((q: Record<string, unknown>, idx: number) => ({
        orderIndex: Number.isInteger(q.orderIndex) && Number(q.orderIndex) > 0 ? Number(q.orderIndex) : idx + 1,
        title: typeof q.title === "string" && q.title.trim() ? q.title.trim() : `Question ${idx + 1}`,
        prompt: typeof q.prompt === "string" ? q.prompt : "",
        functionSignature: typeof q.functionSignature === "string" ? q.functionSignature : "",
        hints: typeof q.hints === "string" ? q.hints : null,
        examples: typeof q.examples === "string" ? q.examples : null,
        explanation: typeof q.explanation === "string" ? q.explanation : null,
        starterCode: typeof q.starterCode === "string" ? q.starterCode : "",
        solutionCode: typeof q.solutionCode === "string" ? q.solutionCode : "",
        testcasesCode:
          typeof q.testcasesCode === "string" && q.testcasesCode.trim()
            ? q.testcasesCode
            : "module.exports = {\n    testcases: []\n};\n",
      }))
    : [];

  const created = await prisma.codingPractical.create({
    data: {
      exerciseNumber: nextNumber,
      title: body.title.trim(),
      topicFolder: sanitizeTopicFolder(typeof body.topicFolder === "string" && body.topicFolder.trim() ? body.topicFolder : body.title),
      summary: typeof body.summary === "string" ? body.summary.trim() || null : null,
      readmeMarkdown: typeof body.readmeMarkdown === "string" ? body.readmeMarkdown : null,
      status: body.status === "PUBLISHED" ? "PUBLISHED" : "DRAFT",
      solutionsReleased: body.solutionsReleased === true,
      solutionsReleasedAt: body.solutionsReleased === true ? new Date() : null,
      createdById: session.user.id,
      questions: {
        create: questions,
      },
      classrooms: {
        create: classroomIds.map((classroomId) => ({ classroomId, isActive: true })),
      },
    },
    include: {
      questions: { orderBy: { orderIndex: "asc" } },
      classrooms: { include: { classroom: { select: { id: true, name: true, subject: true } } } },
    },
  });

  return NextResponse.json({ practical: created }, { status: 201 });
}
