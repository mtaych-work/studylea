import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getActiveSession } from "@/lib/account-access";
import { normalizeRole } from "@/lib/tutor-classrooms";
import { resolveQuizQuestionPool } from "@/lib/quiz-serialization";
import { normalizeTopicCounts, pickAndShuffleQuizQuestions } from "@/lib/quiz-types";
import { buildQuizExportHtml, slugifyQuizFilename } from "@/lib/quiz-html-export";

type Context = { params: { id: string } };

export async function GET(_request: Request, { params }: Context) {
  const session = await getActiveSession();
  if (!session || normalizeRole(session.user.role) !== "TUTOR") {
    return NextResponse.json({ error: "Tutor access required." }, { status: 403 });
  }

  const quiz = await prisma.quiz.findFirst({
    where: { id: params.id, createdById: session.user.id },
    select: {
      id: true,
      title: true,
      description: true,
      questions: true,
      durationMinutes: true,
      questionCount: true,
      topicCounts: true,
      questionBanks: {
        include: {
          questionBank: {
            select: {
              id: true,
              questions: true,
              questionItems: { orderBy: { sortOrder: "asc" } },
            },
          },
        },
      },
    },
  });

  if (!quiz) {
    return NextResponse.json({ error: "Quiz not found." }, { status: 404 });
  }

  const pool = resolveQuizQuestionPool(quiz);
  const selectedQuestions = pickAndShuffleQuizQuestions(
    pool,
    quiz.questionCount,
    normalizeTopicCounts(quiz.topicCounts),
  );

  if (selectedQuestions.length === 0) {
    return NextResponse.json(
      { error: "This quiz has no active questions to export." },
      { status: 400 },
    );
  }

  const html = buildQuizExportHtml({
    title: quiz.title,
    description: quiz.description,
    durationMinutes: quiz.durationMinutes,
    questions: selectedQuestions,
  });

  const fileName = `quiz-${slugifyQuizFilename(quiz.title)}.html`;

  return new NextResponse(html, {
    status: 200,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Content-Disposition": `attachment; filename="${fileName}"`,
      "Cache-Control": "no-store",
    },
  });
}
