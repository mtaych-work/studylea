import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getTutorSession } from "@/lib/tutor-classrooms";
import { quizQuestionToRowData } from "@/lib/quiz-serialization";
import { normalizeQuizQuestion, type QuizQuestion } from "@/lib/quiz-types";

type DuplicatePayload = {
  key: string;
  existingId: string;
  incoming: unknown;
};

export async function POST(request: Request) {
  const session = await getTutorSession();
  if (!session) return NextResponse.json({ error: "Tutor access required." }, { status: 403 });

  try {
    const body = await request.json();
    const targetMode: "merge" | "create_new" =
      body.targetMode === "create_new" ? "create_new" : "merge";
    const existingBankId = typeof body.existingBankId === "string" ? body.existingBankId.trim() : "";
    const bankName = typeof body.name === "string" ? body.name.trim().slice(0, 200) : "";
    const moduleCode = typeof body.moduleCode === "string" ? body.moduleCode.trim().slice(0, 100) : "";
    const description = typeof body.description === "string" ? body.description.trim().slice(0, 1000) : "";

    const rawNew: unknown[] = Array.isArray(body.newQuestions) ? body.newQuestions : [];
    const newQuestions: QuizQuestion[] = [];
    for (let i = 0; i < rawNew.length; i++) {
      const q = normalizeQuizQuestion(rawNew[i], i);
      if (q) newQuestions.push(q);
    }

    const rawDuplicates: DuplicatePayload[] = Array.isArray(body.duplicates) ? body.duplicates : [];
    const decisions: Record<string, "replace" | "keep"> =
      body.decisions && typeof body.decisions === "object" ? body.decisions : {};

    const isAdmin = session.user.role === "ADMIN";

    // Create a brand-new question bank (either no match existed, or tutor chose create_new)
    if (targetMode === "create_new" || !existingBankId) {
      if (!bankName || !moduleCode) {
        return NextResponse.json({ error: "Question bank name and module code are required." }, { status: 400 });
      }
      const allIncoming: QuizQuestion[] = [...newQuestions];
      for (let i = 0; i < rawDuplicates.length; i++) {
        const q = normalizeQuizQuestion(rawDuplicates[i]?.incoming, newQuestions.length + i);
        if (q) allIncoming.push(q);
      }

      const created = await prisma.questionBank.create({
        data: {
          name: bankName,
          moduleCode,
          description: description || null,
          questions: [],
          createdById: session.user.id,
          questionItems: {
            create: allIncoming.map((q, idx) => quizQuestionToRowData(q, idx)),
          },
        },
        select: { id: true, name: true, moduleCode: true },
      });

      return NextResponse.json({
        bankId: created.id,
        bankName: created.name,
        moduleCode: created.moduleCode,
        addedCount: allIncoming.length,
        replacedCount: 0,
        keptCount: 0,
        createdNewBank: true,
      });
    }

    // Merge into existing bank with per-duplicate decisions
    const targetBank = await prisma.questionBank.findFirst({
      where: isAdmin ? { id: existingBankId } : { id: existingBankId, createdById: session.user.id },
      select: {
        id: true,
        name: true,
        moduleCode: true,
        questionItems: {
          select: { id: true, sortOrder: true },
          orderBy: { sortOrder: "desc" },
        },
      },
    });
    if (!targetBank) {
      return NextResponse.json({ error: "Existing question bank not found." }, { status: 404 });
    }

    const existingIdSet = new Set(targetBank.questionItems.map((i) => i.id));
    const existingOrderMap = new Map(targetBank.questionItems.map((i) => [i.id, i.sortOrder]));
    const startOrder = (targetBank.questionItems[0]?.sortOrder ?? -1) + 1;

    let addedCount = 0;
    let replacedCount = 0;
    let keptCount = 0;

    await prisma.$transaction(async (tx) => {
      // 1. Insert all new questions
      for (let i = 0; i < newQuestions.length; i++) {
        await tx.question.create({
          data: {
            questionBankId: targetBank.id,
            ...quizQuestionToRowData(newQuestions[i], startOrder + i),
          },
        });
        addedCount += 1;
      }

      // 2. Apply duplicate resolutions
      for (let i = 0; i < rawDuplicates.length; i++) {
        const dup = rawDuplicates[i];
        const decision = decisions[dup.key] === "replace" ? "replace" : "keep";
        if (decision === "keep") {
          keptCount += 1;
          continue;
        }
        const normalizedIncoming = normalizeQuizQuestion(dup.incoming, i);
        if (!normalizedIncoming || !existingIdSet.has(dup.existingId)) {
          keptCount += 1;
          continue;
        }
        const currentOrder = existingOrderMap.get(dup.existingId) ?? 0;
        await tx.question.update({
          where: { id: dup.existingId },
          data: quizQuestionToRowData(normalizedIncoming, currentOrder),
        });
        replacedCount += 1;
      }
    });

    return NextResponse.json({
      bankId: targetBank.id,
      bankName: targetBank.name,
      moduleCode: targetBank.moduleCode,
      addedCount,
      replacedCount,
      keptCount,
      createdNewBank: false,
    });
  } catch (err) {
    console.error("Import question bank error:", err);
    return NextResponse.json({ error: "Could not import question bank." }, { status: 500 });
  }
}
