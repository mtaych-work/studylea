// Change history
// - 2026-12-23: Required an active classroom membership before serving or grading saved custom quizzes.
import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getActiveSession } from "@/lib/account-access";
import { parseBankQuestions, parseStoredQuestions } from "@/lib/quiz-serialization";
import {
  formatQuizQuestionResult,
  pickAndShuffleQuizQuestions,
  type QuizAttemptDetails,
  type QuizQuestion,
  type QuizQuestionResult,
} from "@/lib/quiz-types";

type Context = { params: { id: string; customQuizId: string } };

export const dynamic = "force-dynamic";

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

async function resolveCustomQuizPool(customQuiz: {
  questionBankId: string | null;
  topics: unknown;
  questions: unknown;
}): Promise<QuizQuestion[]> {
  if (customQuiz.questionBankId) {
    const bank = await prisma.questionBank.findUnique({
      where: { id: customQuiz.questionBankId },
      select: {
        questions: true,
        questionItems: { orderBy: { sortOrder: "asc" } },
      },
    });
    if (bank) {
      const active = parseBankQuestions(bank).filter((q) => q.isActive !== false);
      const topics = Array.isArray(customQuiz.topics)
        ? (customQuiz.topics as string[]).map((t) => String(t).trim().toLowerCase()).filter(Boolean)
        : [];
      if (topics.length === 0) return active;
      const topicSet = new Set(topics);
      return active.filter((q) => topicSet.has((q.topic || "General").trim().toLowerCase()));
    }
  }
  return parseStoredQuestions(customQuiz.questions).filter((q) => q.isActive !== false);
}

async function hasActiveMembership(classroomId: string, userId: string) {
  const membership = await prisma.classroomMember.findFirst({
    where: { classroomId, userId, status: "ACTIVE" },
    select: { id: true },
  });
  return Boolean(membership);
}

export async function GET(_request: Request, { params }: Context) {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Login required." }, { status: 401 });
  if (!(await hasActiveMembership(params.id, session.user.id))) {
    return NextResponse.json({ error: "Active classroom membership required." }, { status: 403 });
  }

  const customQuiz = await prisma.studentCustomQuiz.findFirst({
    where: {
      id: params.customQuizId,
      classroomId: params.id,
      userId: session.user.id,
    },
    select: {
      id: true,
      questionBankId: true,
      title: true,
      topics: true,
      durationMinutes: true,
      questionCount: true,
      questions: true,
    },
  });
  if (!customQuiz) {
    return NextResponse.json({ error: "Custom quiz not found." }, { status: 404 });
  }

  const bank = await resolveCustomQuizPool(customQuiz);
  const picked = pickAndShuffleQuizQuestions(bank, customQuiz.questionCount, null);
  if (picked.length === 0) {
    return NextResponse.json({ error: "This custom quiz has no active questions in the selected question bank." }, { status: 400 });
  }

  return NextResponse.json(
    {
      quiz: {
        id: customQuiz.id,
        title: customQuiz.title,
        description: null,
        durationMinutes: customQuiz.durationMinutes,
        questions: picked.map(toStudentQuestion),
      },
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}

export async function POST(request: Request, { params }: Context) {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Login required." }, { status: 401 });
  if (!(await hasActiveMembership(params.id, session.user.id))) {
    return NextResponse.json({ error: "Active classroom membership required." }, { status: 403 });
  }

  try {
    const body = await request.json();
    const answers = body.answers;
    if (!answers || typeof answers !== "object") {
      return NextResponse.json({ error: "Answers are required." }, { status: 400 });
    }

    const customQuiz = await prisma.studentCustomQuiz.findFirst({
      where: {
        id: params.customQuizId,
        classroomId: params.id,
        userId: session.user.id,
      },
      select: {
        id: true,
        questionBankId: true,
        topics: true,
        durationMinutes: true,
        questions: true,
      },
    });
    if (!customQuiz) {
      return NextResponse.json({ error: "Custom quiz not found." }, { status: 404 });
    }

    const bank = await resolveCustomQuizPool(customQuiz);
    const deliveredIds: string[] = Array.isArray(body.questionIds)
      ? body.questionIds.filter((id: unknown): id is string => typeof id === "string")
      : [];

    const deliveredQuestions = deliveredIds.length > 0
      ? deliveredIds.map((id) => bank.find((q) => q.id === id)).filter((q): q is QuizQuestion => Boolean(q))
      : bank;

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
      durationMinutes: customQuiz.durationMinutes ?? null,
      questionResults,
    };

    const attempt = await prisma.studentCustomQuizAttempt.create({
      data: {
        customQuizId: customQuiz.id,
        userId: session.user.id,
        score,
        totalQuestions: deliveredQuestions.length,
        details,
      },
      select: { id: true, score: true, totalQuestions: true, details: true, completedAt: true },
    });

    // Award tutor-configured DIY quiz completion coins (Z coins)
    let coinsEarned = 0;
    const classroom = await prisma.classroom.findUnique({
      where: { id: params.id },
      select: { leaderboardDiyQuizCoins: true },
    });
    if (classroom && classroom.leaderboardDiyQuizCoins > 0) {
      coinsEarned = classroom.leaderboardDiyQuizCoins;
      await prisma.coinTransaction.create({
        data: {
          userId: session.user.id,
          classroomId: params.id,
          source: "DIY_QUIZ",
          coins: coinsEarned,
          note: `Completed DIY quiz`,
        },
      });
    }

    return NextResponse.json({ attempt, coinsEarned });
  } catch (error) {
    console.error("Student custom quiz attempt error:", error);
    return NextResponse.json({ error: "Could not save your quiz result." }, { status: 500 });
  }
}
