import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getTutorSession, normalizeQuizQuestions } from "@/lib/tutor-classrooms";
import { serializeQuestionBank, quizQuestionToRowData } from "@/lib/quiz-serialization";

const bankInclude = {
  _count: { select: { quizzes: true } },
  questionItems: { orderBy: { sortOrder: "asc" as const } },
} as const;

export async function GET(request: Request) {
  const session = await getTutorSession();
  if (!session) return NextResponse.json({ error: "Tutor access required." }, { status: 403 });

  const url = new URL(request.url);
  const moduleCode = url.searchParams.get("moduleCode")?.trim();

  const banks = await prisma.questionBank.findMany({
    where: {
      ...(session.user.role === "ADMIN" ? {} : { createdById: session.user.id }),
      ...(moduleCode ? { moduleCode: { equals: moduleCode, mode: "insensitive" } } : {}),
    },
    include: bankInclude,
    orderBy: [{ moduleCode: "asc" }, { createdAt: "desc" }],
  });

  return NextResponse.json({ questionBanks: banks.map(serializeQuestionBank) });
}

export async function POST(request: Request) {
  const session = await getTutorSession();
  if (!session) return NextResponse.json({ error: "Tutor access required." }, { status: 403 });

  try {
    const body = await request.json();
    const name = typeof body.name === "string" ? body.name.trim() : "";
    const moduleCode = typeof body.moduleCode === "string" ? body.moduleCode.trim() : "";
    const description = typeof body.description === "string" ? body.description.trim() : "";
    const status = body.status === "DRAFT" ? "DRAFT" : "PUBLISHED";

    if (!name) return NextResponse.json({ error: "Question bank name is required." }, { status: 400 });
    if (!moduleCode) return NextResponse.json({ error: "Module code is required." }, { status: 400 });

    const hasQuestions = Array.isArray(body.questions) && body.questions.length > 0;
    const questions = hasQuestions ? normalizeQuizQuestions(body.questions) : [];
    if (hasQuestions && !questions) {
      return NextResponse.json({ error: "One or more questions are invalid." }, { status: 400 });
    }

    const bank = await prisma.questionBank.create({
      data: {
        name: name.slice(0, 200),
        moduleCode: moduleCode.slice(0, 100),
        description: description ? description.slice(0, 1000) : null,
        status,
        questions: [],
        ...(questions && questions.length > 0
          ? {
              questionItems: {
                create: questions.map((q, idx) => quizQuestionToRowData(q, idx)),
              },
            }
          : {}),
        createdById: session.user.id,
      },
      include: bankInclude,
    });

    return NextResponse.json({ questionBank: serializeQuestionBank(bank) }, { status: 201 });
  } catch (error) {
    console.error("Create question bank error:", error);
    return NextResponse.json({ error: "Could not create question bank." }, { status: 500 });
  }
}
