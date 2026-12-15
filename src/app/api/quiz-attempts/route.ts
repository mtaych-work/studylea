// Change history
// - 2026-12-15: Added quiz submission and automatic scoring.

import { getServerSession } from "next-auth";
import { NextResponse } from "next/server";
import { authOptions } from "@/lib/auth";
import prisma from "@/lib/prisma";

type QuizQuestion = { prompt: string; options: string[]; answerIndex: number };

export async function POST(request: Request) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "Login required." }, { status: 401 });
  const body = await request.json();
  const quiz = await prisma.quiz.findUnique({ where: { id: String(body.quizId ?? "") } });
  if (!quiz) return NextResponse.json({ error: "Quiz not found." }, { status: 404 });

  const questions = quiz.questions as unknown as QuizQuestion[];
  const answers = body.answers as number[];
  let score = 0;
  questions.forEach((question, index) => {
    if (answers[index] === question.answerIndex) score += 1;
  });

  await prisma.quizAttempt.create({
    data: { quizId: quiz.id, userId: session.user.id, answers, score, total: questions.length }
  });
  return NextResponse.json({ score, total: questions.length });
}
