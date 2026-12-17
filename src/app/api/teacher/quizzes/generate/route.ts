// Change history
// - 2026-12-17: Added teacher quiz generation request endpoint from selected lessons, creating a draft quiz for admin review.

import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getTeacherSession, normalizeClassroomIds, ownedClassroomIds } from "@/lib/teacher-classrooms";
import { generateQuizQuestionsFromLessons, type QuizSourceLesson } from "@/lib/quiz-generation";
import { serializeQuiz } from "@/lib/quiz-serialization";

const quizInclude = {
  classrooms: { include: { classroom: { select: { id: true, name: true } } } },
  sourceLessons: { include: { lesson: { select: { id: true, title: true } } } },
  _count: { select: { classrooms: true, attempts: true } },
} as const;

export async function POST(request: Request) {
  const session = await getTeacherSession();
  if (!session) return NextResponse.json({ error: "Teacher access required." }, { status: 403 });

  try {
    const body = await request.json();
    const rawLessonIds: unknown[] = Array.isArray(body.lessonIds) ? body.lessonIds : [];
    const lessonIds = Array.from(new Set(
      rawLessonIds.filter((id): id is string => typeof id === "string").map((id) => id.trim()).filter(Boolean)
    )).slice(0, 20);
    if (lessonIds.length === 0) {
      return NextResponse.json({ error: "Select at least one lesson to generate a quiz from." }, { status: 400 });
    }

    const requestedCount = Math.floor(Number(body.questionCount) || 5);
    const questionCount = Math.max(1, Math.min(30, requestedCount));
    const classroomIds = normalizeClassroomIds(body.classroomIds);

    const lessons = await prisma.lesson.findMany({
      where: { id: { in: lessonIds }, createdById: session.user.id },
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
    const orderedLessons = lessonIds
      .map((id) => lessons.find((lesson) => lesson.id === id))
      .filter((lesson): lesson is (typeof lessons)[number] => Boolean(lesson)) as QuizSourceLesson[];

    const owned = await ownedClassroomIds(session.user.id, classroomIds);
    if (owned.length !== classroomIds.length) {
      return NextResponse.json({ error: "One or more selected classrooms were not found." }, { status: 400 });
    }

    const questions = generateQuizQuestionsFromLessons(orderedLessons, questionCount);
    const defaultTitle = orderedLessons.length === 1
      ? `${orderedLessons[0].title} Quiz`
      : `Quiz: ${orderedLessons.map((lesson) => lesson.title).join(", ")}`;
    const rawTitle = typeof body.title === "string" ? body.title.trim() : "";
    const title = (rawTitle || defaultTitle).slice(0, 200);
    const rawDescription = typeof body.description === "string" ? body.description.trim() : "";
    const description = (rawDescription || `Generated from ${orderedLessons.length === 1 ? `lesson "${orderedLessons[0].title}"` : `${orderedLessons.length} lessons`}.`).slice(0, 1000);

    const quizId = await prisma.$transaction(async (tx) => {
      const quiz = await tx.quiz.create({
        data: {
          title,
          description,
          questions,
          status: "GENERATED",
          durationMinutes: null,
          createdById: session.user.id,
          sourceLessons: {
            create: orderedLessons.map((lesson) => ({ lessonId: lesson.id })),
          },
        },
        select: { id: true },
      });
      if (owned.length > 0) {
        await tx.classroomQuiz.createMany({ data: owned.map((classroomId) => ({ classroomId, quizId: quiz.id })) });
      }
      return quiz.id;
    });

    const quiz = await prisma.quiz.findUniqueOrThrow({ where: { id: quizId }, include: quizInclude });
    return NextResponse.json({ quiz: serializeQuiz(quiz) }, { status: 201 });
  } catch (error) {
    console.error("Generate teacher quiz error:", error);
    return NextResponse.json({ error: "Could not generate the quiz request." }, { status: 500 });
  }
}
