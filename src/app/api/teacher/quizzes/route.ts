// Change history
// - 2026-12-17: Quiz API now exposes duration, status, and source lessons for generated quiz drafts.
// - 2026-12-17: Added teacher quiz list/create API with classroom assignment.

import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getTeacherSession, normalizeClassroomIds, normalizeQuizQuestions, ownedClassroomIds } from "@/lib/teacher-classrooms";
import { serializeQuiz } from "@/lib/quiz-serialization";

const quizInclude = {
  classrooms: { include: { classroom: { select: { id: true, name: true } } } },
  sourceLessons: { include: { lesson: { select: { id: true, title: true } } } },
  _count: { select: { classrooms: true, attempts: true } },
} as const;

export async function GET() {
  const session = await getTeacherSession();
  if (!session) return NextResponse.json({ error: "Teacher access required." }, { status: 403 });

  const quizzes = await prisma.quiz.findMany({
    where: { createdById: session.user.id },
    include: quizInclude,
    orderBy: { createdAt: "desc" },
  });
  return NextResponse.json({ quizzes: quizzes.map(serializeQuiz) });
}

export async function POST(request: Request) {
  const session = await getTeacherSession();
  if (!session) return NextResponse.json({ error: "Teacher access required." }, { status: 403 });

  try {
    const body = await request.json();
    const title = typeof body.title === "string" ? body.title.trim() : "";
    const description = typeof body.description === "string" ? body.description.trim() : "";
    const questions = normalizeQuizQuestions(body.questions);
    const classroomIds = normalizeClassroomIds(body.classroomIds);

    if (!title) return NextResponse.json({ error: "Quiz title is required." }, { status: 400 });
    if (title.length > 200) return NextResponse.json({ error: "Title must be 200 characters or fewer." }, { status: 400 });
    if (!questions) {
      return NextResponse.json({ error: "Add at least one question with a prompt, 2-6 options, and a correct answer." }, { status: 400 });
    }

    const owned = await ownedClassroomIds(session.user.id, classroomIds);
    if (owned.length !== classroomIds.length) {
      return NextResponse.json({ error: "One or more selected classrooms were not found." }, { status: 400 });
    }

    const quizId = await prisma.$transaction(async (tx) => {
      const quiz = await tx.quiz.create({
        data: {
          title: title.slice(0, 200),
          description: description ? description.slice(0, 1000) : null,
          questions,
          status: "PUBLISHED",
          durationMinutes: null,
          createdById: session.user.id,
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
    console.error("Create teacher quiz error:", error);
    return NextResponse.json({ error: "Could not create quiz." }, { status: 500 });
  }
}
