/*
 * Change history
 * - 2026-12-16: Manual lesson editing now preserves, validates, and writes application steps and use cases.
 * - 2026-12-12: Lesson source lookups use sourceId (the bookId column) in place of bookId.
 */

import { getActiveSession } from "@/lib/account-access";
import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { EXTERNAL_SVG_REFERENCE, isSafeHeaderSvg, isSafeSvg } from "@/lib/presentation";
import { headerSourceFor } from "@/lib/book-header";

type QuizInput = { question: string; options: string[]; correctAnswer: number };

function cleanList(value: unknown, max: number): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === "string" && item.trim().length > 0).map((item) => item.trim()).slice(0, max);
}

function cleanQuiz(value: unknown): QuizInput | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  if (typeof value !== "object") return undefined;
  const raw = value as Record<string, unknown>;
  const question = typeof raw.question === "string" ? raw.question.trim() : "";
  const options = cleanList(raw.options, 5);
  if (options.length < 2) return undefined;
  const correctAnswer = raw.correctAnswer;
  if (!question || typeof correctAnswer !== "number" || !Number.isInteger(correctAnswer) || correctAnswer < 0 || correctAnswer >= options.length) return undefined;
  return { question, options, correctAnswer };
}

export async function PATCH(req: Request, { params }: { params: { id: string } }) {
  const session = await getActiveSession();
  if (!session || session.user.role !== "ADMIN") return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const body = await req.json();
    const paragraphs = cleanList(body.paragraphs, 10);
    const application = cleanList(body.application, 3);
    const useCases = cleanList(body.useCases, 3);
    const keyTakeaways = cleanList(body.keyTakeaways, 10);
    const quiz = cleanQuiz(body.quiz);
    const visualSvg = body.visualSvg === undefined ? undefined : body.visualSvg === null ? null : typeof body.visualSvg === "string" ? body.visualSvg.trim() : "invalid";
    // Omitted keeps the saved header; null or an empty string clears it.
    const headerSvg = body.headerSvg === undefined ? undefined : typeof body.headerSvg === "string" ? body.headerSvg.trim() : body.headerSvg === null ? "" : "invalid";

    if (body.quiz !== undefined && body.quiz !== null && quiz === undefined) {
      return NextResponse.json({ error: "The quiz needs a question and 2–5 options, with a valid correct answer. Fix it or remove it." }, { status: 400 });
    }
    if (visualSvg === "invalid" || (typeof visualSvg === "string" && visualSvg && (!isSafeSvg(visualSvg) || EXTERNAL_SVG_REFERENCE.test(visualSvg)))) {
      return NextResponse.json({ error: "The visual must be a safe, self-contained SVG." }, { status: 400 });
    }
    if (headerSvg === "invalid" || (typeof headerSvg === "string" && headerSvg && !isSafeHeaderSvg(headerSvg))) {
      return NextResponse.json({ error: "The card header must be a safe SVG without text." }, { status: 400 });
    }
    const exists = await prisma.lesson.findUnique({ where: { id: params.id }, select: { id: true, sourceId: true } });
    if (!exists) return NextResponse.json({ error: "Lesson not found" }, { status: 404 });
    // A header that matches the book's shared header stays linked to it; a different image is this lesson's own.
    const headerSource = headerSvg === undefined ? undefined : await headerSourceFor(exists.sourceId, typeof headerSvg === "string" && headerSvg ? headerSvg : null);

    await prisma.$transaction(async (tx) => {
      const types = ["text", "application", "takeaways", "quiz", ...(visualSvg !== undefined ? ["visual"] : []), ...(headerSvg !== undefined ? ["header"] : [])];
      await tx.lessonContent.deleteMany({ where: { lessonId: params.id, type: { in: types } } });
      const rows = [
        ...(typeof headerSvg === "string" && headerSvg ? [{ lessonId: params.id, type: "header", content: headerSvg, order: -3 }] : []),
        ...(typeof visualSvg === "string" && visualSvg ? [{ lessonId: params.id, type: "visual", content: visualSvg, order: 0 }] : []),
        ...(keyTakeaways.length ? [{ lessonId: params.id, type: "takeaways", content: JSON.stringify(keyTakeaways), order: 1 }] : []),
        ...(application.length || useCases.length ? [{ lessonId: params.id, type: "application", content: JSON.stringify({ application, useCases }), order: 1 }] : []),
        ...paragraphs.map((content, index) => ({ lessonId: params.id, type: "text", content, order: index + 2 })),
        ...(quiz ? [{ lessonId: params.id, type: "quiz", content: JSON.stringify(quiz), order: paragraphs.length + 2 }] : []),
      ];
      await tx.lessonContent.createMany({ data: rows });
      // The lesson changed, so saved prompt drafts no longer match it.
      await tx.lesson.update({ where: { id: params.id }, data: { content: paragraphs.join("\n\n"), summary: keyTakeaways.join("\n"), headerPromptDraft: null, visualPromptDraft: null, ...(headerSource !== undefined ? { headerSource } : {}) } });
    });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Update lesson content error:", error);
    return NextResponse.json({ error: "Could not save the lesson content" }, { status: 500 });
  }
}
