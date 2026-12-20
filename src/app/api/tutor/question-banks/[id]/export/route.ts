import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getTutorSession } from "@/lib/tutor-classrooms";
import { parseBankQuestions } from "@/lib/quiz-serialization";

type Context = { params: { id: string } };

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60) || "question-bank";
}

export async function GET(_request: Request, { params }: Context) {
  const session = await getTutorSession();
  if (!session) return NextResponse.json({ error: "Tutor access required." }, { status: 403 });

  const isAdmin = session.user.role === "ADMIN";
  const bank = await prisma.questionBank.findFirst({
    where: isAdmin ? { id: params.id } : { id: params.id, createdById: session.user.id },
    select: {
      id: true,
      name: true,
      moduleCode: true,
      description: true,
      questions: true,
      questionItems: { orderBy: { sortOrder: "asc" } },
    },
  });

  if (!bank) {
    return NextResponse.json({ error: "Question bank not found." }, { status: 404 });
  }

  const questions = parseBankQuestions(bank);
  const payload = {
    format: "studylea-question-bank",
    version: 1,
    exportedAt: new Date().toISOString(),
    questionBank: {
      name: bank.name,
      moduleCode: bank.moduleCode,
      description: bank.description ?? "",
      questions,
    },
  };

  const fileName = `studylea-bank-${slugify(bank.moduleCode)}-${slugify(bank.name)}.json`;

  return new NextResponse(JSON.stringify(payload, null, 2), {
    status: 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="${fileName}"`,
      "Cache-Control": "no-store",
    },
  });
}
