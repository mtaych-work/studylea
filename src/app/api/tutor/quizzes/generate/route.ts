// Change history
// - 2026-12-23: Made classroom ownership validation admin-aware.
// - 2026-12-18: Upgraded tutor quiz generation to use LLM with multi-format support, topic tagging, and appending to an existing quiz question bank.
// - 2026-12-17: Added tutor quiz generation request endpoint from selected lessons, creating a draft quiz for admin review.

import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getTutorSession, isAdminRole, normalizeClassroomIds, ownedClassroomIds } from "@/lib/tutor-classrooms";
import { generateQuizQuestionsWithLLM, type QuizSourceLesson } from "@/lib/quiz-generation";
import { isQuestionFormat, normalizeQuizQuestion, type QuestionFormat, type QuizQuestion } from "@/lib/quiz-types";
import { parseStoredQuestions, serializeQuiz } from "@/lib/quiz-serialization";

const quizInclude = {
  classrooms: {
    select: {
      id: true,
      classroomId: true,
      isActive: true,
      availableFrom: true,
      availableUntil: true,
      assignedAt: true,
      classroom: { select: { id: true, name: true } },
    },
  },
  sourceLessons: { include: { lesson: { select: { id: true, title: true } } } },
  _count: { select: { classrooms: true, attempts: true } },
} as const;

export async function POST(request: Request) {
  const session = await getTutorSession();
  if (!session) return NextResponse.json({ error: "Tutor access required." }, { status: 403 });

  try {
    const body = await request.json();
    const rawLessonIds: unknown[] = Array.isArray(body.lessonIds) ? body.lessonIds : [];
    const lessonIds = Array.from(new Set(
      rawLessonIds.filter((id): id is string => typeof id === "string").map((id) => id.trim()).filter(Boolean)
    )).slice(0, 20);

    const topic = typeof body.topic === "string" && body.topic.trim() ? body.topic.trim().slice(0, 100) : "";
    const instructions = typeof body.instructions === "string" ? body.instructions.trim().slice(0, 500) : "";
    const rawFormats: unknown[] = Array.isArray(body.formats) ? body.formats : [];
    const formats = rawFormats.filter(isQuestionFormat) as QuestionFormat[];
    const quizId = typeof body.quizId === "string" ? body.quizId.trim() : "";

    if (lessonIds.length === 0 && !topic) {
      return NextResponse.json({ error: "Enter a topic or select at least one lesson to generate questions." }, { status: 400 });
    }

    const requestedCount = Math.floor(Number(body.questionCount) || 5);
    const questionCount = Math.max(1, Math.min(30, requestedCount));
    const classroomIds = normalizeClassroomIds(body.classroomIds);

    let orderedLessons: QuizSourceLesson[] = [];
    if (lessonIds.length > 0) {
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
      if (lessons.length !== lessonIds.length) {
        return NextResponse.json({ error: "One or more selected lessons were not found or are not yours." }, { status: 404 });
      }
      orderedLessons = lessonIds
        .map((id) => lessons.find((lesson) => lesson.id === id))
        .filter((lesson): lesson is (typeof lessons)[number] => Boolean(lesson)) as QuizSourceLesson[];
    }

    const effectiveTopic = topic || orderedLessons[0]?.category?.name?.trim() || orderedLessons[0]?.title || "General";

    let existingQuestions: QuizQuestion[] = [];
    if (quizId) {
      const targetQuiz = await prisma.quiz.findFirst({
        where: session.user.role === "ADMIN" ? { id: quizId } : { id: quizId, createdById: session.user.id },
        select: { id: true, questions: true },
      });
      if (!targetQuiz) {
        return NextResponse.json({ error: "Target quiz not found." }, { status: 404 });
      }
      existingQuestions = parseStoredQuestions(targetQuiz.questions);
    }

    const { questions: generatedQuestions, usedLLM, warning } = await generateQuizQuestionsWithLLM({
      topic: effectiveTopic,
      count: questionCount,
      formats: formats.length > 0 ? formats : ["MCQ_SINGLE"],
      lessons: orderedLessons,
      instructions,
      existingQuestions,
    });

    const cleanGenerated = generatedQuestions
      .map((q, idx) => normalizeQuizQuestion(q, existingQuestions.length + idx))
      .filter((q): q is QuizQuestion => Boolean(q));

    if (cleanGenerated.length === 0) {
      return NextResponse.json({
        error: warning || "Could not generate quiz questions. Check your LLM configuration or select lessons with more content.",
      }, { status: 400 });
    }

    // If quizId is provided, append the generated questions to that quiz's question bank.
    if (quizId) {
      const merged = [...existingQuestions, ...cleanGenerated];
      const updated = await prisma.quiz.update({
        where: { id: quizId },
        data: { questions: merged },
        include: quizInclude,
      });
      return NextResponse.json({
        quiz: serializeQuiz(updated),
        generatedQuestions: cleanGenerated,
        usedLLM,
        warning,
      });
    }

    const owned = await ownedClassroomIds(session.user.id, classroomIds, { isAdmin: isAdminRole(session.user.role) });
    if (owned.length !== classroomIds.length) {
      return NextResponse.json({ error: "One or more selected classrooms were not found." }, { status: 400 });
    }

    const defaultTitle = orderedLessons.length === 1
      ? `${orderedLessons[0].title} Quiz`
      : `${effectiveTopic} Quiz`;
    const rawTitle = typeof body.title === "string" ? body.title.trim() : "";
    const title = (rawTitle || defaultTitle).slice(0, 200);
    const rawDescription = typeof body.description === "string" ? body.description.trim() : "";
    const description = (rawDescription || `Generated ${cleanGenerated.length} questions for ${effectiveTopic}.`).slice(0, 1000);
    const durationMinutes = body.durationMinutes ? Math.max(1, Math.min(300, Math.floor(Number(body.durationMinutes)))) : null;

    const createdId = await prisma.$transaction(async (tx) => {
      const quiz = await tx.quiz.create({
        data: {
          title,
          description,
          questions: cleanGenerated,
          status: "PUBLISHED",
          durationMinutes,
          createdById: session.user.id,
          ...(orderedLessons.length > 0
            ? { sourceLessons: { create: orderedLessons.map((lesson) => ({ lessonId: lesson.id })) } }
            : {}),
        },
        select: { id: true },
      });
      if (owned.length > 0) {
        await tx.classroomQuiz.createMany({ data: owned.map((classroomId) => ({ classroomId, quizId: quiz.id })) });
      }
      return quiz.id;
    });

    const quiz = await prisma.quiz.findUniqueOrThrow({ where: { id: createdId }, include: quizInclude });
    return NextResponse.json({ quiz: serializeQuiz(quiz), generatedQuestions: cleanGenerated, usedLLM, warning }, { status: 201 });
  } catch (error) {
    console.error("Generate tutor quiz error:", error);
    return NextResponse.json({ error: "Could not generate quiz." }, { status: 500 });
  }
}
