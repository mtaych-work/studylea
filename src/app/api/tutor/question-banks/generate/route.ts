import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getTutorSession } from "@/lib/tutor-classrooms";
import { generateQuizQuestionsWithLLM, type QuizSourceLesson } from "@/lib/quiz-generation";
import { resolveTutorLLMConfig } from "@/lib/tutor-llm";
import { QUESTION_FORMATS, isQuestionFormat, normalizeQuizQuestion, type QuestionFormat, type QuizQuestion } from "@/lib/quiz-types";
import { parseBankQuestions, parseStoredQuestions, quizQuestionToRowData, serializeQuestionBank, type StoredQuestionRow } from "@/lib/quiz-serialization";
import { extractTextFromUploadedFile } from "@/lib/material-extractor";

const bankInclude = {
  _count: { select: { quizzes: true } },
  questionItems: { orderBy: { sortOrder: "asc" as const } },
} as const;

function normalizePromptKey(prompt: string): string {
  return prompt.toLowerCase().replace(/\s+/g, " ").trim();
}

function buildDuplicateMatches(
  generated: QuizQuestion[],
  existingQuestions: QuizQuestion[],
): Record<string, { existingId: string; existingPrompt: string }> {
  const existingByPrompt = new Map<string, QuizQuestion>();
  for (const q of existingQuestions) {
    existingByPrompt.set(normalizePromptKey(q.prompt), q);
  }
  const duplicateMatches: Record<string, { existingId: string; existingPrompt: string }> = {};
  for (const q of generated) {
    const match = existingByPrompt.get(normalizePromptKey(q.prompt));
    if (match) {
      duplicateMatches[q.id] = { existingId: match.id, existingPrompt: match.prompt };
    }
  }
  return duplicateMatches;
}

export async function POST(request: Request) {
  const session = await getTutorSession();
  if (!session) return NextResponse.json({ error: "Tutor access required." }, { status: 403 });

  try {
    const contentType = request.headers.get("content-type") || "";

    // 1. JSON "approve" step: commit reviewed/edited questions (with duplicate handling) into QuestionBank.
    if (contentType.includes("application/json")) {
      const body = await request.clone().json().catch(() => null);
      if (body && body.action === "approve") {
        const questionBankId = typeof body.questionBankId === "string" ? body.questionBankId.trim() : "";
        const moduleCode = typeof body.moduleCode === "string" ? body.moduleCode.trim().slice(0, 100) : "";
        const name = typeof body.name === "string" ? body.name.trim().slice(0, 200) : "";
        const items: unknown[] = Array.isArray(body.items) ? body.items : [];

        if (!questionBankId && !moduleCode) {
          return NextResponse.json({ error: "Module code is required to create a question bank." }, { status: 400 });
        }

        let existingBank: { id: string; questions: unknown; questionItems: StoredQuestionRow[] } | null = null;
        if (questionBankId) {
          existingBank = await prisma.questionBank.findFirst({
            where: session.user.role === "ADMIN" ? { id: questionBankId } : { id: questionBankId, createdById: session.user.id },
            select: {
              id: true,
              questions: true,
              questionItems: { orderBy: { sortOrder: "asc" } },
            },
          });
          if (!existingBank) return NextResponse.json({ error: "Target question bank not found." }, { status: 404 });
        }

        const currentQuestions = existingBank ? parseBankQuestions(existingBank) : [];
        const updatedList = [...currentQuestions];
        let added = 0;
        let overwritten = 0;
        let skipped = 0;

        for (let i = 0; i < items.length; i++) {
          const entry = items[i] as {
            question?: unknown;
            duplicateAction?: "add" | "overwrite" | "skip";
            existingId?: string;
          };
          if (!entry || entry.duplicateAction === "skip") {
            skipped += 1;
            continue;
          }
          const normalized = normalizeQuizQuestion(entry.question, updatedList.length + i);
          if (!normalized) {
            return NextResponse.json(
              { error: "One or more questions are missing required fields (prompt, options, blanks, pairs, or answer) and cannot be saved." },
              { status: 400 },
            );
          }

          if (entry.duplicateAction === "overwrite" && entry.existingId) {
            const targetIdx = updatedList.findIndex((q) => q.id === entry.existingId);
            if (targetIdx !== -1) {
              updatedList[targetIdx] = { ...normalized, id: entry.existingId };
              overwritten += 1;
              continue;
            }
          }
          updatedList.push(normalized);
          added += 1;
        }

        if (existingBank) {
          const existingRowIds = new Set(existingBank.questionItems.map((q) => q.id));
          const updated = await prisma.$transaction(async (tx) => {
            await tx.question.deleteMany({ where: { questionBankId: existingBank!.id } });
            if (updatedList.length > 0) {
              await tx.question.createMany({
                data: updatedList.map((q, idx) => ({
                  ...quizQuestionToRowData(q, idx, existingRowIds.has(q.id) ? q.id : undefined),
                  questionBankId: existingBank!.id,
                })),
              });
            }
            return tx.questionBank.update({
              where: { id: existingBank!.id },
              data: { questions: [] },
              include: bankInclude,
            });
          });
          return NextResponse.json({ questionBank: serializeQuestionBank(updated), added, overwritten, skipped });
        }

        const created = await prisma.questionBank.create({
          data: {
            name: name || `${moduleCode} Question Bank`,
            moduleCode,
            description: `AI-generated question bank (${added} questions).`,
            questions: [],
            ...(updatedList.length > 0
              ? {
                  questionItems: {
                    create: updatedList.map((q, idx) => quizQuestionToRowData(q, idx)),
                  },
                }
              : {}),
            createdById: session.user.id,
          },
          include: bankInclude,
        });
        return NextResponse.json({ questionBank: serializeQuestionBank(created), added, overwritten, skipped }, { status: 201 });
      }
    }

    // 2. Generation / Resume step: accepts FormData (with file attachments) or JSON.
    let resumeDraftId = "";
    let questionBankId = "";
    let moduleCode = "";
    let name = "";
    let topic = "";
    let instructions = "";
    let questionCount = 5;
    let formats: QuestionFormat[] = [];
    let lessonIds: string[] = [];
    let previewOnly = true;
    let streamProgress = false;
    let includeDiagrams = false;
    const filesToExtract: File[] = [];

    if (contentType.includes("multipart/form-data")) {
      const form = await request.formData();
      resumeDraftId = String(form.get("resumeDraftId") ?? "").trim();
      questionBankId = String(form.get("questionBankId") ?? "").trim();
      moduleCode = String(form.get("moduleCode") ?? "").trim().slice(0, 100);
      name = String(form.get("name") ?? "").trim().slice(0, 200);
      topic = String(form.get("topic") ?? "").trim().slice(0, 100);
      instructions = String(form.get("instructions") ?? "").trim().slice(0, 2000);
      questionCount = Math.max(1, Math.min(30, Math.floor(Number(form.get("questionCount")) || 5)));
      previewOnly = String(form.get("previewOnly") ?? "true") !== "false";
      streamProgress = String(form.get("stream") ?? "false") === "true";
      includeDiagrams = String(form.get("includeDiagrams") ?? "false") === "true";

      try {
        const parsedFormats = JSON.parse(String(form.get("formats") ?? "[]")) as unknown[];
        formats = Array.isArray(parsedFormats) ? (parsedFormats.filter(isQuestionFormat) as QuestionFormat[]) : [];
      } catch { /* ignore */ }

      try {
        const parsedLessons = JSON.parse(String(form.get("lessonIds") ?? "[]")) as unknown[];
        lessonIds = Array.isArray(parsedLessons)
          ? Array.from(new Set(parsedLessons.filter((id): id is string => typeof id === "string").map((id) => id.trim()).filter(Boolean))).slice(0, 20)
          : [];
      } catch { /* ignore */ }

      const files = form.getAll("files").filter((item): item is File => item instanceof File && item.size > 0);
      filesToExtract.push(...files.slice(0, 5));
    } else {
      const body = await request.json();
      resumeDraftId = typeof body.resumeDraftId === "string" ? body.resumeDraftId.trim() : "";
      questionBankId = typeof body.questionBankId === "string" ? body.questionBankId.trim() : "";
      moduleCode = typeof body.moduleCode === "string" ? body.moduleCode.trim().slice(0, 100) : "";
      name = typeof body.name === "string" ? body.name.trim().slice(0, 200) : "";
      topic = typeof body.topic === "string" ? body.topic.trim().slice(0, 100) : "";
      instructions = typeof body.instructions === "string" ? body.instructions.trim().slice(0, 2000) : "";
      questionCount = Math.max(1, Math.min(30, Math.floor(Number(body.questionCount) || 5)));
      previewOnly = body.previewOnly !== false;
      streamProgress = body.stream === true;
      includeDiagrams = body.includeDiagrams === true;
      const rawFormats: unknown[] = Array.isArray(body.formats) ? body.formats : [];
      formats = rawFormats.filter(isQuestionFormat) as QuestionFormat[];
      const rawLessonIds: unknown[] = Array.isArray(body.lessonIds) ? body.lessonIds : [];
      lessonIds = Array.from(new Set(
        rawLessonIds.filter((id): id is string => typeof id === "string").map((id) => id.trim()).filter(Boolean),
      )).slice(0, 20);
    }

    if (!resumeDraftId) {
      if (!questionBankId && !moduleCode) {
        return NextResponse.json({ error: "Module code is required to create a question bank." }, { status: 400 });
      }
      if (!topic && !instructions && lessonIds.length === 0 && filesToExtract.length === 0) {
        return NextResponse.json({ error: "Enter a prompt/topic, select lessons, or attach source materials." }, { status: 400 });
      }
    }

    // Hard block when the tutor has neither a private LLM nor an Admin-shared System LLM.
    try {
      await resolveTutorLLMConfig(session.user.id, session.user.role, "text");
    } catch (err) {
      return NextResponse.json(
        { error: err instanceof Error ? err.message : "No LLM is configured for your account." },
        { status: 403 },
      );
    }

    const executeGeneration = async (
      emit: (payload: Record<string, unknown>) => void,
    ) => {
      let draft = resumeDraftId
        ? await prisma.questionGenerationDraft.findFirst({
            where: { id: resumeDraftId, createdById: session.user.id },
          })
        : null;

      if (resumeDraftId && !draft) {
        throw new Error("Could not find the interrupted generation draft to resume.");
      }

      const materials: { name: string; text: string }[] = [];

      if (draft) {
        questionBankId = draft.questionBankId ?? "";
        moduleCode = draft.moduleCode;
        name = draft.bankName ?? "";
        topic = draft.topic;
        instructions = draft.prompt ?? "";
        questionCount = draft.targetCount;
        formats = Array.isArray(draft.formats) && draft.formats.length > 0
          ? (draft.formats.filter(isQuestionFormat) as QuestionFormat[])
          : [...QUESTION_FORMATS];
        lessonIds = Array.isArray(draft.lessonIds) ? draft.lessonIds.filter((id): id is string => typeof id === "string") : [];
        if (draft.sourceText) {
          materials.push({ name: "Cached attachments", text: draft.sourceText });
        }
        emit({
          type: "progress",
          percent: Math.max(15, Math.round((draft.generatedCount / Math.max(1, draft.targetCount)) * 85)),
          title: "Resuming generation",
          detail: `Resuming from ${draft.generatedCount} / ${draft.targetCount} generated questions…`,
        });
      } else {
        emit({
          type: "progress",
          percent: 10,
          title: "Validating configuration",
          detail: questionBankId ? "Loading target question bank…" : `Preparing new bank for ${moduleCode}…`,
        });

        if (filesToExtract.length > 0) {
          for (let i = 0; i < filesToExtract.length; i++) {
            const file = filesToExtract[i];
            const pct = 20 + Math.round(((i + 1) / filesToExtract.length) * 15);
            emit({
              type: "progress",
              percent: pct,
              title: "Extracting attached materials",
              detail: `Parsing "${file.name}" (${Math.max(1, Math.round(file.size / 1024))} KB)…`,
            });
            const extracted = await extractTextFromUploadedFile(file);
            if (extracted.text) {
              materials.push(extracted);
              emit({
                type: "progress",
                percent: pct,
                title: "Extracted attached material",
                detail: `"${file.name}" — ${extracted.text.length.toLocaleString()} characters extracted.`,
              });
            }
          }
        }
      }

      let existingBank: { id: string; moduleCode: string; questions: unknown; questionItems: StoredQuestionRow[] } | null = null;
      if (questionBankId) {
        existingBank = await prisma.questionBank.findFirst({
          where: session.user.role === "ADMIN" ? { id: questionBankId } : { id: questionBankId, createdById: session.user.id },
          select: {
            id: true,
            moduleCode: true,
            questions: true,
            questionItems: { orderBy: { sortOrder: "asc" } },
          },
        });
        if (!existingBank) {
          throw new Error("Target question bank not found.");
        }
        if (!moduleCode) moduleCode = existingBank.moduleCode;
      }

      let orderedLessons: QuizSourceLesson[] = [];
      if (lessonIds.length > 0) {
        emit({
          type: "progress",
          percent: 38,
          title: "Loading source lessons",
          detail: `Reading ${lessonIds.length} selected ${lessonIds.length === 1 ? "lesson" : "lessons"}…`,
        });
        const lessons = await prisma.lesson.findMany({
          where: session.user.role === "ADMIN" ? { id: { in: lessonIds } } : { id: { in: lessonIds }, createdById: session.user.id },
          select: {
            id: true,
            title: true,
            summary: true,
            content: true,
            category: { select: { name: true } },
            contents: { orderBy: { order: "asc" }, select: { type: true, content: true, order: true } },
          },
        });
        orderedLessons = lessonIds
          .map((id) => lessons.find((l) => l.id === id))
          .filter((l): l is (typeof lessons)[number] => Boolean(l)) as QuizSourceLesson[];
      }

      const effectiveTopic = topic || orderedLessons[0]?.category?.name?.trim() || orderedLessons[0]?.title || moduleCode || "General";
      const activeFormats: QuestionFormat[] = formats.length > 0 ? formats : [...QUESTION_FORMATS];
      const existingBankQuestions = existingBank ? parseBankQuestions(existingBank) : [];

      if (!draft) {
        const cachedSourceText = materials.map((m) => `### ${m.name}\n${m.text}`).join("\n\n").slice(0, 15000) || null;
        draft = await prisma.questionGenerationDraft.create({
          data: {
            createdById: session.user.id,
            questionBankId: questionBankId || null,
            moduleCode,
            bankName: name || null,
            topic: effectiveTopic,
            prompt: instructions || null,
            formats: activeFormats,
            targetCount: questionCount,
            generatedCount: 0,
            status: "IN_PROGRESS",
            reviewItems: [],
            lessonIds,
            sourceText: cachedSourceText,
          },
        });
        emit({ type: "draft", draftId: draft.id, targetCount: questionCount, generatedCount: 0 });
      }

      let reviewPool = parseStoredQuestions(draft.reviewItems);
      let currentCount = draft.generatedCount;
      let anyUsedLLM = false;
      let lastWarning: string | undefined;

      // Generate incrementally in batches of up to 5 questions, saving progress to DB after each batch.
      while (currentCount < questionCount) {
        const remaining = questionCount - currentCount;
        const batchSize = Math.min(5, remaining);
        const progressBase = 42 + Math.round((currentCount / questionCount) * 48);

        emit({
          type: "progress",
          percent: progressBase,
          title: "Generating questions with LLM",
          detail: `Generating batch of ${batchSize} (${currentCount}/${questionCount} completed)…`,
        });

        try {
          const { questions: batchRaw, usedLLM, warning } = await generateQuizQuestionsWithLLM({
            topic: effectiveTopic,
            count: batchSize,
            formats: activeFormats,
            lessons: orderedLessons,
            materials,
            instructions,
            existingQuestions: reviewPool,
            includeDiagrams,
            tutorContext: { userId: session.user.id, role: session.user.role },
          });
          if (usedLLM) anyUsedLLM = true;
          if (warning) lastWarning = warning;

          const cleanBatch = batchRaw
            .map((q, idx) => normalizeQuizQuestion(q, reviewPool.length + idx))
            .filter((q): q is QuizQuestion => Boolean(q));

          if (cleanBatch.length === 0) {
            throw new Error(warning || "LLM returned no valid questions for this batch.");
          }

          reviewPool = [...reviewPool, ...cleanBatch];
          currentCount = Math.min(questionCount, currentCount + cleanBatch.length);
          const nextStatus = currentCount >= questionCount ? "READY_FOR_REVIEW" : "IN_PROGRESS";

          await prisma.questionGenerationDraft.update({
            where: { id: draft.id },
            data: {
              reviewItems: reviewPool,
              generatedCount: currentCount,
              status: nextStatus,
              lastError: null,
            },
          });

          const batchDuplicates = buildDuplicateMatches(cleanBatch, existingBankQuestions);
          emit({
            type: "batch",
            draftId: draft.id,
            generatedCount: currentCount,
            targetCount: questionCount,
            newQuestions: cleanBatch,
            duplicateMatches: batchDuplicates,
          });
        } catch (batchErr) {
          const message = batchErr instanceof Error ? batchErr.message : "Generation interrupted.";
          await prisma.questionGenerationDraft.update({
            where: { id: draft.id },
            data: { lastError: message, status: "IN_PROGRESS" },
          });
          throw Object.assign(new Error(message), {
            draftId: draft.id,
            generatedCount: currentCount,
            targetCount: questionCount,
          });
        }
      }

      const duplicateMatches = buildDuplicateMatches(reviewPool, existingBankQuestions);
      const dupCount = Object.keys(duplicateMatches).length;
      emit({
        type: "progress",
        percent: 100,
        title: "Ready for review",
        detail: `Prepared ${reviewPool.length} questions${dupCount > 0 ? ` (${dupCount} duplicate${dupCount === 1 ? "" : "s"} flagged)` : ""}.`,
      });

      return {
        draftId: draft.id,
        existingBank,
        existingBankQuestions,
        reviewPool,
        duplicateMatches,
        usedLLM: anyUsedLLM,
        warning: lastWarning,
        effectiveTopic,
      };
    };

    if (streamProgress && previewOnly) {
      const encoder = new TextEncoder();
      const stream = new ReadableStream({
        async start(controller) {
          const send = (payload: unknown) => {
            controller.enqueue(encoder.encode(`${JSON.stringify(payload)}\n`));
          };
          try {
            const res = await executeGeneration(send);
            send({
              type: "result",
              data: {
                draftId: res.draftId,
                generatedQuestions: res.reviewPool,
                duplicateMatches: res.duplicateMatches,
                usedLLM: res.usedLLM,
                warning: res.warning,
              },
            });
          } catch (err) {
            const meta = err as { draftId?: string; generatedCount?: number; targetCount?: number };
            send({
              type: "error",
              error: err instanceof Error ? err.message : "Could not generate questions.",
              draftId: meta.draftId,
              generatedCount: meta.generatedCount,
              targetCount: meta.targetCount,
            });
          } finally {
            controller.close();
          }
        },
      });

      return new Response(stream, {
        headers: {
          "Content-Type": "application/x-ndjson; charset=utf-8",
          "Cache-Control": "no-cache, no-transform",
        },
      });
    }

    const res = await executeGeneration(() => {});

    if (previewOnly) {
      return NextResponse.json({
        draftId: res.draftId,
        generatedQuestions: res.reviewPool,
        duplicateMatches: res.duplicateMatches,
        usedLLM: res.usedLLM,
        warning: res.warning,
      });
    }

    // Direct save fallback if previewOnly === false
    if (res.existingBank) {
      const merged = [...res.existingBankQuestions, ...res.reviewPool];
      const existingRowIds = new Set(res.existingBank.questionItems.map((q) => q.id));
      const updated = await prisma.$transaction(async (tx) => {
        await tx.question.deleteMany({ where: { questionBankId: res.existingBank!.id } });
        if (merged.length > 0) {
          await tx.question.createMany({
            data: merged.map((q, idx) => ({
              ...quizQuestionToRowData(q, idx, existingRowIds.has(q.id) ? q.id : undefined),
              questionBankId: res.existingBank!.id,
            })),
          });
        }
        return tx.questionBank.update({
          where: { id: res.existingBank!.id },
          data: { questions: [] },
          include: bankInclude,
        });
      });
      return NextResponse.json({
        questionBank: serializeQuestionBank(updated),
        generatedQuestions: res.reviewPool,
        usedLLM: res.usedLLM,
        warning: res.warning,
      });
    }

    const created = await prisma.questionBank.create({
      data: {
        name: name || `${moduleCode} - ${res.effectiveTopic} Bank`,
        moduleCode,
        description: `Generated ${res.reviewPool.length} questions for ${res.effectiveTopic}.`,
        questions: [],
        ...(res.reviewPool.length > 0
          ? {
              questionItems: {
                create: res.reviewPool.map((q: QuizQuestion, idx: number) => quizQuestionToRowData(q, idx)),
              },
            }
          : {}),
        createdById: session.user.id,
      },
      include: bankInclude,
    });

    return NextResponse.json({
      questionBank: serializeQuestionBank(created),
      generatedQuestions: res.reviewPool,
      usedLLM: res.usedLLM,
      warning: res.warning,
    }, { status: 201 });
  } catch (error) {
    console.error("Generate question bank error:", error);
    return NextResponse.json({ error: error instanceof Error ? error.message : "Could not generate question bank." }, { status: 500 });
  }
}
