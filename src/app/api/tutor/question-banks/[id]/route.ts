import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { moveTutorQuestionBankToTrash } from "@/lib/tutor-trash";
import { getTutorSession, normalizeQuizQuestions, type QuizQuestion } from "@/lib/tutor-classrooms";
import { serializeQuestionBank, parseBankQuestions, quizQuestionToRowData } from "@/lib/quiz-serialization";

type Context = { params: { id: string } };

const bankInclude = {
  _count: { select: { quizzes: true } },
  questionItems: { orderBy: { sortOrder: "asc" as const } },
} as const;

async function findOwnedBank(id: string, userId: string, role: string) {
  return prisma.questionBank.findFirst({
    where: role === "ADMIN" ? { id } : { id, createdById: userId },
    select: {
      id: true,
      questions: true,
      questionItems: { orderBy: { sortOrder: "asc" } },
    },
  });
}

export async function GET(_request: Request, { params }: Context) {
  const session = await getTutorSession();
  if (!session) return NextResponse.json({ error: "Tutor access required." }, { status: 403 });

  const bank = await prisma.questionBank.findFirst({
    where: session.user.role === "ADMIN" ? { id: params.id } : { id: params.id, createdById: session.user.id },
    include: bankInclude,
  });
  if (!bank) {
    return NextResponse.json({ error: "Question bank not found." }, { status: 404 });
  }

  return NextResponse.json(
    { questionBank: serializeQuestionBank(bank) },
    { headers: { "Cache-Control": "no-store" } },
  );
}

export async function PATCH(request: Request, { params }: Context) {
  const session = await getTutorSession();
  if (!session) return NextResponse.json({ error: "Tutor access required." }, { status: 403 });
  const existingBank = await findOwnedBank(params.id, session.user.id, session.user.role);
  if (!existingBank) {
    return NextResponse.json({ error: "Question bank not found." }, { status: 404 });
  }

  try {
    const body = await request.json();
    const data: {
      name?: string;
      moduleCode?: string;
      description?: string | null;
      status?: string;
      questions?: QuizQuestion[];
    } = {};

    if (typeof body.name === "string") {
      const name = body.name.trim();
      if (!name) return NextResponse.json({ error: "Question bank name is required." }, { status: 400 });
      data.name = name.slice(0, 200);
    }
    if (typeof body.moduleCode === "string") {
      const moduleCode = body.moduleCode.trim();
      if (!moduleCode) return NextResponse.json({ error: "Module code is required." }, { status: 400 });
      data.moduleCode = moduleCode.slice(0, 100);
    }
    if (typeof body.description === "string") {
      data.description = body.description.trim().slice(0, 1000) || null;
    }
    if (body.status === "PUBLISHED" || body.status === "DRAFT") {
      data.status = body.status;
    } else if (body.status !== undefined) {
      return NextResponse.json({ error: "Status must be PUBLISHED or DRAFT." }, { status: 400 });
    }
    let nextQuestions: QuizQuestion[] | undefined;
    if (body.questions !== undefined) {
      if (Array.isArray(body.questions) && body.questions.length === 0) {
        nextQuestions = [];
      } else {
        const questions = normalizeQuizQuestions(body.questions);
        if (!questions) {
          return NextResponse.json({ error: "One or more questions are invalid." }, { status: 400 });
        }
        nextQuestions = questions;
      }

      // Check if any existing questions were removed; block deletion if the bank
      // is associated with an active quiz or has student quiz attempts/activities.
      const prevQuestions = parseBankQuestions(existingBank);
      const nextIds = new Set(nextQuestions.map((q) => q.id));
      const deletedQuestions = prevQuestions.filter((q) => !nextIds.has(q.id));
      if (deletedQuestions.length > 0) {
        const links = await prisma.quizQuestionBank.findMany({
          where: { questionBankId: params.id },
          include: {
            quiz: {
              select: {
                id: true,
                title: true,
                status: true,
                classrooms: { where: { isActive: true }, select: { id: true } },
                _count: { select: { attempts: true } },
              },
            },
          },
        });
        const blockingQuiz = links.find((l) => l.quiz._count.attempts > 0);
        if (blockingQuiz) {
          return NextResponse.json({
            error: `Cannot delete questions while this question bank has student quiz attempts in "${blockingQuiz.quiz.title}". Disable the question to Draft instead.`,
          }, { status: 400 });
        }
      }
      data.questions = [];
    }

    if (Object.keys(data).length === 0 && nextQuestions === undefined) {
      return NextResponse.json({ error: "No question bank changes were provided." }, { status: 400 });
    }

    const existingRowIds = new Set(existingBank.questionItems.map((item) => item.id));
    const updated = await prisma.$transaction(async (tx) => {
      if (nextQuestions !== undefined) {
        await tx.question.deleteMany({ where: { questionBankId: params.id } });
        if (nextQuestions.length > 0) {
          await tx.question.createMany({
            data: nextQuestions.map((q, idx) => ({
              ...quizQuestionToRowData(q, idx, existingRowIds.has(q.id) ? q.id : undefined),
              questionBankId: params.id,
            })),
          });
        }
      }
      return tx.questionBank.update({
        where: { id: params.id },
        data,
        include: bankInclude,
      });
    });

    return NextResponse.json({ questionBank: serializeQuestionBank(updated) });
  } catch (error) {
    console.error("Update question bank error:", error);
    return NextResponse.json({ error: "Could not update question bank." }, { status: 500 });
  }
}

export async function DELETE(_request: Request, { params }: Context) {
  const session = await getTutorSession();
  if (!session) return NextResponse.json({ error: "Tutor access required." }, { status: 403 });
  if (!(await findOwnedBank(params.id, session.user.id, session.user.role))) {
    return NextResponse.json({ error: "Question bank not found." }, { status: 404 });
  }

  try {
    const moved = await moveTutorQuestionBankToTrash(params.id, session.user.id);
    if (!moved) return NextResponse.json({ error: "Question bank not found." }, { status: 404 });
    return NextResponse.json({ success: true, trashed: true });
  } catch (error) {
    console.error("Delete question bank error:", error);
    return NextResponse.json({ error: "Could not delete question bank." }, { status: 500 });
  }
}
