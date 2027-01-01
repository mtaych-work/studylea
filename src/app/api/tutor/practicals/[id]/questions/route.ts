import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getTutorSession } from "@/lib/tutor-classrooms";

export const dynamic = "force-dynamic";

export async function POST(req: Request, { params }: { params: { id: string } }) {
  const session = await getTutorSession();
  if (!session) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const practical = await prisma.codingPractical.findUnique({
    where: { id: params.id },
    include: {
      questions: {
        orderBy: { orderIndex: "asc" },
        select: { id: true, orderIndex: true },
      },
    },
  });
  if (!practical) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const isAdmin = session.user.role?.toUpperCase() === "ADMIN";
  if (!isAdmin && practical.createdById !== session.user.id) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const maxIndex = practical.questions.reduce((m, q) => Math.max(m, q.orderIndex), 0);
  const nextIndex = maxIndex + 1;

  const created = await prisma.codingPracticalQuestion.create({
    data: {
      practicalId: practical.id,
      orderIndex: nextIndex,
      title: typeof body.title === "string" && body.title.trim() ? body.title.trim() : `Question ${nextIndex}`,
      prompt: typeof body.prompt === "string" ? body.prompt : "",
      functionSignature: typeof body.functionSignature === "string" ? body.functionSignature : "",
      hints: typeof body.hints === "string" ? body.hints : null,
      examples: typeof body.examples === "string" ? body.examples : null,
      explanation: typeof body.explanation === "string" ? body.explanation : null,
      starterCode: typeof body.starterCode === "string" ? body.starterCode : "",
      solutionCode: typeof body.solutionCode === "string" ? body.solutionCode : "",
      testcasesCode:
        typeof body.testcasesCode === "string" && body.testcasesCode.trim()
          ? body.testcasesCode
          : "module.exports = {\n    testcases: []\n};\n",
    },
    select: {
      id: true,
      orderIndex: true,
      title: true,
      functionSignature: true,
    },
  });

  // Bump updatedAt and clear cached readmeMarkdown so README.md regenerates with the new question
  await prisma.codingPractical.update({
    where: { id: practical.id },
    data: { updatedAt: new Date(), readmeMarkdown: null },
  });

  return NextResponse.json(
    {
      question: created,
      questionCount: practical.questions.length + 1,
    },
    { status: 201 },
  );
}
