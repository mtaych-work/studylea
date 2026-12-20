import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getTutorSession } from "@/lib/tutor-classrooms";
import { parseBankQuestions } from "@/lib/quiz-serialization";
import { normalizeQuizQuestion, type QuizQuestion } from "@/lib/quiz-types";

function normalizePromptKey(q: { type: string; prompt: string }): string {
  return `${q.type}::${q.prompt.trim().toLowerCase().replace(/\s+/g, " ")}`;
}

export async function POST(request: Request) {
  const session = await getTutorSession();
  if (!session) return NextResponse.json({ error: "Tutor access required." }, { status: 403 });

  try {
    const body = await request.json();
    const rawBank = body?.questionBank ?? body;
    const name = typeof rawBank?.name === "string" ? rawBank.name.trim().slice(0, 200) : "";
    const moduleCode = typeof rawBank?.moduleCode === "string" ? rawBank.moduleCode.trim().slice(0, 100) : "";
    const description = typeof rawBank?.description === "string" ? rawBank.description.trim().slice(0, 1000) : "";
    const rawQuestions = Array.isArray(rawBank?.questions) ? rawBank.questions : null;

    if (!name || !moduleCode || !rawQuestions) {
      return NextResponse.json(
        { error: "Invalid question bank export file. Expected name, moduleCode, and questions." },
        { status: 400 },
      );
    }

    const incomingQuestions: QuizQuestion[] = [];
    for (let i = 0; i < rawQuestions.length; i++) {
      const normalized = normalizeQuizQuestion(rawQuestions[i], i);
      if (normalized) incomingQuestions.push(normalized);
    }

    if (incomingQuestions.length === 0) {
      return NextResponse.json(
        { error: "No valid questions found in the import file." },
        { status: 400 },
      );
    }

    const isAdmin = session.user.role === "ADMIN";
    const existingBank = await prisma.questionBank.findFirst({
      where: {
        ...(isAdmin ? {} : { createdById: session.user.id }),
        name: { equals: name, mode: "insensitive" },
        moduleCode: { equals: moduleCode, mode: "insensitive" },
      },
      select: {
        id: true,
        name: true,
        moduleCode: true,
        description: true,
        questions: true,
        questionItems: { orderBy: { sortOrder: "asc" } },
      },
    });

    if (!existingBank) {
      return NextResponse.json({
        bankExists: false,
        existingBank: null,
        incomingBank: { name, moduleCode, description },
        incomingCount: incomingQuestions.length,
        newQuestions: incomingQuestions,
        duplicates: [],
      });
    }

    const existingQuestions = parseBankQuestions(existingBank);
    const byId = new Map<string, QuizQuestion>();
    const byPrompt = new Map<string, QuizQuestion>();
    for (const eq of existingQuestions) {
      byId.set(eq.id, eq);
      byPrompt.set(normalizePromptKey(eq), eq);
    }

    const newQuestions: QuizQuestion[] = [];
    const duplicates: Array<{
      key: string;
      existing: QuizQuestion;
      incoming: QuizQuestion;
      matchReason: "id" | "prompt";
    }> = [];

    incomingQuestions.forEach((iq, idx) => {
      const matchById = byId.get(iq.id);
      const matchByPrompt = byPrompt.get(normalizePromptKey(iq));
      const matched = matchById ?? matchByPrompt;
      if (matched) {
        duplicates.push({
          key: `dup_${idx}_${matched.id}`,
          existing: matched,
          incoming: iq,
          matchReason: matchById ? "id" : "prompt",
        });
      } else {
        newQuestions.push(iq);
      }
    });

    return NextResponse.json({
      bankExists: true,
      existingBank: {
        id: existingBank.id,
        name: existingBank.name,
        moduleCode: existingBank.moduleCode,
        questionCount: existingQuestions.length,
      },
      incomingBank: { name, moduleCode, description },
      incomingCount: incomingQuestions.length,
      newQuestions,
      duplicates,
    });
  } catch (err) {
    console.error("Import preview error:", err);
    return NextResponse.json({ error: "Could not parse the import file." }, { status: 400 });
  }
}
