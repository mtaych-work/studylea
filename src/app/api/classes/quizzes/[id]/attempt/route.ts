// Change history
// - 2026-12-17: Added student quiz submission API for quizzes assigned to the student's active classrooms.

import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getActiveSession } from "@/lib/account-access";

type Context = { params: { id: string } };

function parseQuestions(value: unknown): { prompt: string; options: string[]; correctAnswer: number }[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    if (!item || typeof item !== "object") return [];
    const raw = item as Record<string, unknown>;
    if (typeof raw.prompt !== "string" || !Array.isArray(raw.options) || typeof raw.correctAnswer !== "number") return [];
    const options = raw.options.filter((option): option is string => typeof option === "string");
    if (raw.correctAnswer < 0 || raw.correctAnswer >= options.length) return [];
    return [{ prompt: raw.prompt, options, correctAnswer: raw.correctAnswer }];
  });
}

export async function POST(request: Request, { params }: Context) {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Login required." }, { status: 401 });

  try {
    const body = await request.json();
    const answers = body.answers;
    if (!answers || typeof answers !== "object") {
      return NextResponse.json({ error: "Answers are required." }, { status: 400 });
    }

    const quiz = await prisma.quiz.findFirst({
      where: {
        id: params.id,
        status: "PUBLISHED",
        classrooms: {
          some: {
            classroom: {
              members: { some: { userId: session.user.id, status: "ACTIVE" } },
            },
          },
        },
      },
      select: { id: true, questions: true },
    });
    if (!quiz) return NextResponse.json({ error: "Quiz not found." }, { status: 404 });

    const questions = parseQuestions(quiz.questions);
    if (questions.length === 0) return NextResponse.json({ error: "This quiz has no questions." }, { status: 400 });

    const timedOut = body.timedOut === true;
    const selected: number[] = [];
    for (let index = 0; index < questions.length; index++) {
      const answer = (answers as Record<string, unknown>)[String(index)];
      if (timedOut && (typeof answer !== "number" || !Number.isInteger(answer) || answer < 0 || answer >= questions[index].options.length)) {
        selected.push(-1);
        continue;
      }
      if (typeof answer !== "number" || !Number.isInteger(answer) || answer < 0 || answer >= questions[index].options.length) {
        return NextResponse.json({ error: "Answer every question before submitting." }, { status: 400 });
      }
      selected.push(answer);
    }

    const score = questions.reduce((total, question, index) => total + (selected[index] === question.correctAnswer ? 1 : 0), 0);
    const attempt = await prisma.classroomQuizAttempt.create({
      data: { quizId: quiz.id, userId: session.user.id, score, totalQuestions: questions.length },
      select: { id: true, score: true, totalQuestions: true, completedAt: true },
    });
    return NextResponse.json({ attempt });
  } catch (error) {
    console.error("Classroom quiz attempt error:", error);
    return NextResponse.json({ error: "Could not save your quiz result." }, { status: 500 });
  }
}
