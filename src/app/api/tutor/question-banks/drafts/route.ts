import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getTutorSession } from "@/lib/tutor-classrooms";
import { parseBankQuestions, parseStoredQuestions } from "@/lib/quiz-serialization";
import type { QuizQuestion } from "@/lib/quiz-types";

function normalizePromptKey(prompt: string): string {
  return prompt.toLowerCase().replace(/\s+/g, " ").trim();
}

export async function GET() {
  const session = await getTutorSession();
  if (!session) return NextResponse.json({ error: "Tutor access required." }, { status: 403 });

  const drafts = await prisma.questionGenerationDraft.findMany({
    where: {
      createdById: session.user.id,
      status: { in: ["IN_PROGRESS", "READY_FOR_REVIEW"] },
    },
    orderBy: { updatedAt: "desc" },
    take: 5,
  });

  const bankIds = Array.from(
    new Set(drafts.map((d) => d.questionBankId).filter((id): id is string => Boolean(id))),
  );
  const banks = bankIds.length > 0
    ? await prisma.questionBank.findMany({
        where: { id: { in: bankIds } },
        select: { id: true, questions: true, questionItems: { orderBy: { sortOrder: "asc" } } },
      })
    : [];

  const bankPromptMaps = new Map<string, Map<string, QuizQuestion>>();
  for (const b of banks) {
    const map = new Map<string, QuizQuestion>();
    for (const q of parseBankQuestions(b)) {
      map.set(normalizePromptKey(q.prompt), q);
    }
    bankPromptMaps.set(b.id, map);
  }

  const serialized = drafts.map((draft) => {
    const reviewQuestions = parseStoredQuestions(draft.reviewItems);
    const duplicateMatches: Record<string, { existingId: string; existingPrompt: string }> = {};
    if (draft.questionBankId) {
      const promptMap = bankPromptMaps.get(draft.questionBankId);
      if (promptMap) {
        for (const q of reviewQuestions) {
          const match = promptMap.get(normalizePromptKey(q.prompt));
          if (match) {
            duplicateMatches[q.id] = { existingId: match.id, existingPrompt: match.prompt };
          }
        }
      }
    }

    return {
      id: draft.id,
      questionBankId: draft.questionBankId,
      moduleCode: draft.moduleCode,
      bankName: draft.bankName,
      topic: draft.topic,
      prompt: draft.prompt ?? "",
      formats: Array.isArray(draft.formats) ? draft.formats : [],
      targetCount: draft.targetCount,
      generatedCount: draft.generatedCount,
      status: draft.status,
      lastError: draft.lastError,
      reviewQuestions,
      duplicateMatches,
      updatedAt: draft.updatedAt,
    };
  });

  return NextResponse.json({ drafts: serialized });
}
