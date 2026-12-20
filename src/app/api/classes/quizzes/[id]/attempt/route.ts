// Change history
// - 2026-12-18: Added GET randomized quiz delivery (active bank + topicCounts + shuffled options) and multi-format server-side grading on POST.
// - 2026-12-17: Added student quiz submission API for quizzes assigned to the student's active classrooms.

import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getActiveSession } from "@/lib/account-access";
import {
  formatQuizQuestionResult,
  normalizeTopicCounts,
  pickAndShuffleQuizQuestions,
  type QuizAttemptDetails,
  type QuizQuestion,
  type QuizQuestionResult,
} from "@/lib/quiz-types";
import { resolveQuizQuestionPool } from "@/lib/quiz-serialization";

type Context = { params: { id: string } };

export const dynamic = "force-dynamic";

function availableAssignmentFilter(userId: string) {
  const now = new Date();
  return {
    some: {
      isActive: true,
      AND: [
        { OR: [{ availableFrom: null }, { availableFrom: { lte: now } }] },
        { OR: [{ availableUntil: null }, { availableUntil: { gte: now } }] },
      ],
      classroom: {
        members: { some: { userId, status: "ACTIVE" } },
      },
    },
  };
}

/** Strips answer keys before sending questions to a student. */
function toStudentQuestion(q: QuizQuestion) {
  return {
    id: q.id,
    type: q.type,
    topic: q.topic,
    prompt: q.prompt,
    ...(q.options ? { options: q.options } : {}),
    ...(q.optionImages ? { optionImages: q.optionImages } : {}),
    ...(q.blanks ? { blankCount: q.blanks.length } : {}),
    ...(q.pairs ? { leftItems: q.pairs.map((p) => p.left), rightOptions: q.rightOptions ?? q.pairs.map((p) => p.right) } : {}),
    ...(q.code !== undefined ? { code: q.code, language: q.language ?? "typescript" } : {}),
    ...(q.diagramSvg ? { diagramSvg: q.diagramSvg, ...(q.diagramCaption ? { diagramCaption: q.diagramCaption } : {}) } : {}),
    ...(q.imageUrl ? { imageUrl: q.imageUrl, ...(q.imageCaption ? { imageCaption: q.imageCaption } : {}) } : {}),
  };
}

export async function GET(_request: Request, { params }: Context) {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Login required." }, { status: 401 });

  const quiz = await prisma.quiz.findFirst({
    where: {
      id: params.id,
      status: "PUBLISHED",
      classrooms: availableAssignmentFilter(session.user.id),
    },
    select: {
      id: true,
      title: true,
      description: true,
      questions: true,
      questionBanks: {
        include: {
          questionBank: {
            select: {
              questions: true,
              questionItems: { orderBy: { sortOrder: "asc" } },
            },
          },
        },
      },
      durationMinutes: true,
      questionCount: true,
      topicCounts: true,
    },
  });

  if (!quiz) return NextResponse.json({ error: "Quiz not found or currently unavailable." }, { status: 404 });

  const bank = resolveQuizQuestionPool(quiz);
  const topicCounts = normalizeTopicCounts(quiz.topicCounts);
  const picked = pickAndShuffleQuizQuestions(bank, quiz.questionCount, topicCounts);

  if (picked.length === 0) {
    return NextResponse.json({ error: "This quiz has no active questions." }, { status: 400 });
  }

  return NextResponse.json(
    {
      quiz: {
        id: quiz.id,
        title: quiz.title,
        description: quiz.description,
        durationMinutes: quiz.durationMinutes,
        questions: picked.map(toStudentQuestion),
      },
    },
    { headers: { "Cache-Control": "no-store" } },
  );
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
        classrooms: availableAssignmentFilter(session.user.id),
      },
      select: {
        id: true,
        questions: true,
        durationMinutes: true,
        questionBanks: {
        include: {
          questionBank: {
            select: {
              questions: true,
              questionItems: { orderBy: { sortOrder: "asc" } },
            },
          },
        },
      },
      },
    });
    if (!quiz) return NextResponse.json({ error: "Quiz not found." }, { status: 404 });

    const bank = resolveQuizQuestionPool(quiz);
    if (bank.length === 0) return NextResponse.json({ error: "This quiz has no questions." }, { status: 400 });

    const deliveredIds: string[] = Array.isArray(body.questionIds)
      ? body.questionIds.filter((id: unknown): id is string => typeof id === "string")
      : [];

    const deliveredQuestions = deliveredIds.length > 0
      ? deliveredIds.map((id) => bank.find((q) => q.id === id)).filter((q): q is QuizQuestion => Boolean(q))
      : bank.filter((q) => q.isActive !== false);

    if (deliveredQuestions.length === 0) {
      return NextResponse.json({ error: "No matching questions found for this submission." }, { status: 400 });
    }

    const timedOut = body.timedOut === true;
    const elapsedSeconds =
      typeof body.elapsedSeconds === "number" && Number.isFinite(body.elapsedSeconds) && body.elapsedSeconds >= 0
        ? Math.round(body.elapsedSeconds)
        : undefined;
    const answerMap = answers as Record<string, unknown>;
    const optionOrders = (body.optionOrders && typeof body.optionOrders === "object" ? body.optionOrders : {}) as Record<string, unknown>;

    let score = 0;
    const questionResults: QuizQuestionResult[] = [];
    for (let index = 0; index < deliveredQuestions.length; index++) {
      const question = deliveredQuestions[index];
      const rawAnswer = answerMap[question.id] !== undefined ? answerMap[question.id] : answerMap[String(index)];

      // Remap shuffled option indices back to the authoritative DB option indices using optionOrders if provided.
      let normalizedAnswer = rawAnswer;
      const order = optionOrders[question.id];
      if (Array.isArray(order) && question.options) {
        if (typeof rawAnswer === "number" && Number.isInteger(rawAnswer) && rawAnswer >= 0 && rawAnswer < order.length) {
          const text = order[rawAnswer];
          if (typeof text === "string") {
            normalizedAnswer = question.options.findIndex((opt) => opt === text);
          }
        } else if (Array.isArray(rawAnswer)) {
          normalizedAnswer = rawAnswer
            .map((idx) => (typeof idx === "number" && typeof order[idx] === "string" ? question.options!.findIndex((opt) => opt === order[idx]) : -1))
            .filter((idx) => idx >= 0);
        }
      }

      const resultItem = formatQuizQuestionResult(question, normalizedAnswer);
      if (resultItem.isCorrect) score += 1;
      questionResults.push(resultItem);
    }

    const details: QuizAttemptDetails = {
      timedOut,
      ...(elapsedSeconds !== undefined ? { elapsedSeconds } : {}),
      durationMinutes: quiz.durationMinutes ?? null,
      questionResults,
    };
    const attempt = await prisma.classroomQuizAttempt.create({
      data: {
        quizId: quiz.id,
        userId: session.user.id,
        score,
        totalQuestions: deliveredQuestions.length,
        details,
      },
      select: { id: true, score: true, totalQuestions: true, details: true, completedAt: true },
    });
    return NextResponse.json({ attempt });
  } catch (error) {
    console.error("Classroom quiz attempt error:", error);
    return NextResponse.json({ error: "Could not save your quiz result." }, { status: 500 });
  }
}
