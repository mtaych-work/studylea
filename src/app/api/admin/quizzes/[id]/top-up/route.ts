// Change history
// - 2026-12-17: Added admin quiz top-up endpoint to add generated draft questions to the question bank.

import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getActiveSession } from "@/lib/account-access";
import { parseStoredQuestions, serializeQuiz } from "@/lib/quiz-serialization";
import { generateQuizQuestionsFromLessons, type QuizSourceLesson } from "@/lib/quiz-generation";

type Context = { params: { id: string } };

const quizInclude = {
  classrooms: { include: { classroom: { select: { id: true, name: true } } } },
  sourceLessons: { include: { lesson: { select: { id: true, title: true } } } },
  createdBy: { select: { id: true, name: true, email: true } },
  _count: { select: { classrooms: true, attempts: true } },
} as const;

async function adminSession() {
  const session = await getActiveSession();
  return session?.user.role === "ADMIN" ? session : null;
}

export async function POST(request: Request, { params }: Context) {
  if (!(await adminSession())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const body = await request.json().catch(() => ({}));
    const requested = Math.floor(Number(body.count) || 5);
    const count = Math.max(1, Math.min(20, requested));

    const quiz = await prisma.quiz.findUnique({
      where: { id: params.id },
      select: {
        id: true,
        questions: true,
        sourceLessons: {
          include: {
            lesson: {
              select: {
                id: true,
                title: true,
                summary: true,
                content: true,
                contents: { orderBy: { order: "asc" }, select: { type: true, content: true, order: true } },
              },
            },
          },
        },
      },
    });
    if (!quiz) return NextResponse.json({ error: "Quiz not found." }, { status: 404 });

    const lessons = quiz.sourceLessons.map((item) => item.lesson) as QuizSourceLesson[];
    if (lessons.length === 0) {
      return NextResponse.json({ error: "This quiz is not linked to any source lessons, so questions cannot be generated from lessons." }, { status: 400 });
    }

    const existingQuestions = parseStoredQuestions(quiz.questions);
    if (existingQuestions.length >= 50) {
      return NextResponse.json({ error: "The question bank already has the maximum of 50 questions." }, { status: 400 });
    }
    const remainingCapacity = 50 - existingQuestions.length;
    const added = generateQuizQuestionsFromLessons(lessons, Math.min(count, remainingCapacity), existingQuestions);
    if (added.length === 0) {
      return NextResponse.json({ error: "Could not generate additional questions from the linked lessons. Try editing the lessons or adding questions manually." }, { status: 400 });
    }

    const updated = await prisma.quiz.update({
      where: { id: quiz.id },
      data: { questions: [...existingQuestions, ...added] },
      include: quizInclude,
    });
    return NextResponse.json({ quiz: serializeQuiz(updated), added: added.length });
  } catch (error) {
    console.error("Top up admin quiz error:", error);
    return NextResponse.json({ error: "Could not top up the question bank." }, { status: 500 });
  }
}
