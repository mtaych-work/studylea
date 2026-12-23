// Change history
// - 2026-12-23: Made classroom ownership validation admin-aware.
// - 2026-12-17: Quiz API now exposes duration, status, and source lessons for generated quiz drafts.
// - 2026-12-17: Added tutor quiz edit/delete API with classroom assignment updates.

import { getTutorSession, isAdminRole, normalizeClassroomIds, normalizeQuizQuestions, ownedClassroomIds, type QuizQuestion } from "@/lib/tutor-classrooms";
import { normalizeTopicCounts } from "@/lib/quiz-types";
import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import prisma from "@/lib/prisma";
import { moveTutorQuizToTrash } from "@/lib/tutor-trash";
import { serializeQuiz } from "@/lib/quiz-serialization";

type Context = { params: { id: string } };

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
  questionBanks: {
    include: {
      questionBank: {
        select: {
          id: true,
          name: true,
          moduleCode: true,
          description: true,
          questions: true,
          questionItems: { orderBy: { sortOrder: "asc" } },
        },
      },
    },
  },
  _count: { select: { classrooms: true, attempts: true } },
} as const;

async function findOwnedQuiz(id: string, userId: string, role: string) {
  return prisma.quiz.findFirst({
    where: role === "ADMIN" ? { id } : { id, createdById: userId },
    select: { id: true },
  });
}

export async function PATCH(request: Request, { params }: Context) {
  const session = await getTutorSession();
  if (!session) return NextResponse.json({ error: "Tutor access required." }, { status: 403 });
  if (!(await findOwnedQuiz(params.id, session.user.id, session.user.role))) {
    return NextResponse.json({ error: "Quiz not found." }, { status: 404 });
  }

  try {
    const body = await request.json();
    const data: {
      title?: string;
      description?: string | null;
      questions?: QuizQuestion[];
      durationMinutes?: number | null;
      questionCount?: number | null;
      topicCounts?: Prisma.InputJsonValue | Prisma.NullableJsonNullValueInput;
      status?: string;
    } = {};
    const hasAssignments = Object.prototype.hasOwnProperty.call(body, "classroomAssignments");
    const rawAssignments = hasAssignments && Array.isArray(body.classroomAssignments) ? body.classroomAssignments : null;
    const classroomAssignments = rawAssignments
      ? rawAssignments
          .filter((a: unknown): a is Record<string, unknown> => Boolean(a && typeof a === "object" && typeof (a as Record<string, unknown>).classroomId === "string"))
          .map((a: Record<string, unknown>) => ({
            classroomId: String(a.classroomId).trim(),
            isActive: typeof a.isActive === "boolean" ? a.isActive : true,
            availableFrom: typeof a.availableFrom === "string" && a.availableFrom ? new Date(a.availableFrom) : null,
            availableUntil: typeof a.availableUntil === "string" && a.availableUntil ? new Date(a.availableUntil) : null,
          }))
          .filter((a: { classroomId: string }) => Boolean(a.classroomId))
      : null;
    const hasClassroomIds = hasAssignments || Object.prototype.hasOwnProperty.call(body, "classroomIds");
    const classroomIds: string[] = classroomAssignments
      ? Array.from(new Set<string>(classroomAssignments.map((a: { classroomId: string }) => a.classroomId)))
      : hasClassroomIds
        ? normalizeClassroomIds(body.classroomIds)
        : [];
    const hasQuestionBankIds = Object.prototype.hasOwnProperty.call(body, "questionBankIds");
    const questionBankIds = hasQuestionBankIds ? normalizeClassroomIds(body.questionBankIds) : [];

    if (typeof body.title === "string") {
      const title = body.title.trim();
      if (!title) return NextResponse.json({ error: "Quiz title is required." }, { status: 400 });
      data.title = title.slice(0, 200);
    }
    if (typeof body.description === "string") data.description = body.description.trim().slice(0, 1000) || null;
    if (body.questions !== undefined) {
      if (Array.isArray(body.questions) && body.questions.length === 0) {
        data.questions = [];
      } else {
        const questions = normalizeQuizQuestions(body.questions);
        if (!questions) {
          return NextResponse.json({ error: "One or more inline questions are invalid." }, { status: 400 });
        }
        data.questions = questions;
      }
    }
    if (Object.prototype.hasOwnProperty.call(body, "durationMinutes")) {
      if (body.durationMinutes === null || body.durationMinutes === "") {
        data.durationMinutes = null;
      } else {
        const parsed = Math.floor(Number(body.durationMinutes));
        if (!Number.isFinite(parsed) || parsed < 1 || parsed > 300) {
          return NextResponse.json({ error: "Time duration must be between 1 and 300 minutes." }, { status: 400 });
        }
        data.durationMinutes = parsed;
      }
    }
    if (Object.prototype.hasOwnProperty.call(body, "questionCount")) {
      if (body.questionCount === null || body.questionCount === "") {
        data.questionCount = null;
      } else {
        const parsed = Math.floor(Number(body.questionCount));
        if (!Number.isFinite(parsed) || parsed < 1 || parsed > 200) {
          return NextResponse.json({ error: "Question count must be between 1 and 200." }, { status: 400 });
        }
        data.questionCount = parsed;
      }
    }
    if (Object.prototype.hasOwnProperty.call(body, "topicCounts")) {
      data.topicCounts = normalizeTopicCounts(body.topicCounts) ?? Prisma.JsonNull;
    }
    if (body.status === "PUBLISHED" || body.status === "GENERATED") {
      data.status = body.status;
    } else if (classroomIds.length > 0) {
      data.status = "PUBLISHED";
    }

    if (hasClassroomIds) {
      const owned = await ownedClassroomIds(session.user.id, classroomIds, { isAdmin: isAdminRole(session.user.role) });
      if (owned.length !== classroomIds.length) {
        return NextResponse.json({ error: "One or more selected classrooms were not found." }, { status: 400 });
      }
    }

    if (hasQuestionBankIds && questionBankIds.length > 0) {
      const foundBanks = await prisma.questionBank.findMany({
        where: session.user.role === "ADMIN" ? { id: { in: questionBankIds } } : { id: { in: questionBankIds }, createdById: session.user.id },
        select: { id: true },
      });
      if (foundBanks.length !== questionBankIds.length) {
        return NextResponse.json({ error: "One or more selected question banks were not found." }, { status: 400 });
      }
    }

    if (Object.keys(data).length === 0 && !hasClassroomIds && !hasQuestionBankIds) {
      return NextResponse.json({ error: "No quiz changes were provided." }, { status: 400 });
    }

    await prisma.$transaction(async (tx) => {
      if (Object.keys(data).length > 0) {
        await tx.quiz.update({ where: { id: params.id }, data });
      }
      if (hasQuestionBankIds) {
        await tx.quizQuestionBank.deleteMany({ where: { quizId: params.id } });
        if (questionBankIds.length > 0) {
          await tx.quizQuestionBank.createMany({
            data: questionBankIds.map((questionBankId) => ({ quizId: params.id, questionBankId })),
          });
        }
      }
      if (hasClassroomIds) {
        await tx.classroomQuiz.deleteMany({ where: { quizId: params.id } });
        if (classroomIds.length > 0) {
          await tx.classroomQuiz.createMany({
            data: classroomAssignments
              ? classroomAssignments.map((a: { classroomId: string; isActive: boolean; availableFrom: Date | null; availableUntil: Date | null }) => ({
                  classroomId: a.classroomId,
                  quizId: params.id,
                  isActive: a.isActive,
                  availableFrom: a.availableFrom && !Number.isNaN(a.availableFrom.getTime()) ? a.availableFrom : null,
                  availableUntil: a.availableUntil && !Number.isNaN(a.availableUntil.getTime()) ? a.availableUntil : null,
                }))
              : classroomIds.map((classroomId) => ({ classroomId, quizId: params.id })),
          });
        }
      }
    });

    const quiz = await prisma.quiz.findUniqueOrThrow({ where: { id: params.id }, include: quizInclude });
    return NextResponse.json({ quiz: serializeQuiz(quiz) });
  } catch (error) {
    console.error("Update tutor quiz error:", error);
    return NextResponse.json({ error: "Could not update quiz." }, { status: 500 });
  }
}

export async function DELETE(_request: Request, { params }: Context) {
  const session = await getTutorSession();
  if (!session) return NextResponse.json({ error: "Tutor access required." }, { status: 403 });
  if (!(await findOwnedQuiz(params.id, session.user.id, session.user.role))) {
    return NextResponse.json({ error: "Quiz not found." }, { status: 404 });
  }

  try {
    const moved = await moveTutorQuizToTrash(params.id, session.user.id);
    if (!moved) return NextResponse.json({ error: "Quiz not found." }, { status: 404 });
    return NextResponse.json({ success: true, trashed: true });
  } catch (error) {
    console.error("Delete tutor quiz error:", error);
    return NextResponse.json({ error: "Could not delete quiz." }, { status: 500 });
  }
}
