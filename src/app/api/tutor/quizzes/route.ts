// Change history
// - 2026-12-23: Added admin bypass to tutor quiz listing and classroom ownership validation so admins retain global access.
// - 2026-12-17: Quiz API now exposes duration, status, and source lessons for generated quiz drafts.
// - 2026-12-17: Added tutor quiz list/create API with classroom assignment.

import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import prisma from "@/lib/prisma";
import { getTutorSession, isAdminRole, normalizeClassroomIds, normalizeQuizQuestions, ownedClassroomIds, ownerScopedWhere } from "@/lib/tutor-classrooms";
import { normalizeTopicCounts } from "@/lib/quiz-types";
import { serializeQuiz } from "@/lib/quiz-serialization";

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

export async function GET() {
  const session = await getTutorSession();
  if (!session) return NextResponse.json({ error: "Tutor access required." }, { status: 403 });

  const quizzes = await prisma.quiz.findMany({
    where: ownerScopedWhere(session.user),
    include: quizInclude,
    orderBy: { createdAt: "desc" },
  });
  return NextResponse.json({ quizzes: quizzes.map(serializeQuiz) });
}

export async function POST(request: Request) {
  const session = await getTutorSession();
  if (!session) return NextResponse.json({ error: "Tutor access required." }, { status: 403 });

  try {
    const body = await request.json();
    const title = typeof body.title === "string" ? body.title.trim() : "";
    const description = typeof body.description === "string" ? body.description.trim() : "";
    const rawQuestions = Array.isArray(body.questions) ? body.questions : [];
    const questions = rawQuestions.length > 0 ? normalizeQuizQuestions(rawQuestions) : [];
    const questionBankIds = normalizeClassroomIds(body.questionBankIds);
    const rawAssignments = Array.isArray(body.classroomAssignments) ? body.classroomAssignments : null;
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
    const classroomIds: string[] = classroomAssignments
      ? Array.from(new Set<string>(classroomAssignments.map((a: { classroomId: string }) => a.classroomId)))
      : normalizeClassroomIds(body.classroomIds);
    const durationMinutes = body.durationMinutes === null || body.durationMinutes === "" || body.durationMinutes === undefined
      ? null
      : Math.max(1, Math.min(300, Math.floor(Number(body.durationMinutes) || 0)));
    const questionCount = body.questionCount === null || body.questionCount === "" || body.questionCount === undefined
      ? null
      : Math.max(1, Math.min(200, Math.floor(Number(body.questionCount) || 0)));
    const topicCounts = normalizeTopicCounts(body.topicCounts);

    if (!title) return NextResponse.json({ error: "Quiz title is required." }, { status: 400 });
    if (title.length > 200) return NextResponse.json({ error: "Title must be 200 characters or fewer." }, { status: 400 });
    if (rawQuestions.length > 0 && !questions) {
      return NextResponse.json({ error: "One or more inline questions are invalid." }, { status: 400 });
    }
    if (questionBankIds.length === 0 && (!questions || questions.length === 0)) {
      return NextResponse.json({ error: "Associate at least one question bank or add inline questions." }, { status: 400 });
    }

    if (questionBankIds.length > 0) {
      const foundBanks = await prisma.questionBank.findMany({
        where: session.user.role === "ADMIN" ? { id: { in: questionBankIds } } : { id: { in: questionBankIds }, createdById: session.user.id },
        select: { id: true },
      });
      if (foundBanks.length !== questionBankIds.length) {
        return NextResponse.json({ error: "One or more selected question banks were not found." }, { status: 400 });
      }
    }

    const owned = await ownedClassroomIds(session.user.id, classroomIds, { isAdmin: isAdminRole(session.user.role) });
    if (owned.length !== classroomIds.length) {
      return NextResponse.json({ error: "One or more selected classrooms were not found." }, { status: 400 });
    }

    const quizId = await prisma.$transaction(async (tx) => {
      const quiz = await tx.quiz.create({
        data: {
          title: title.slice(0, 200),
          description: description ? description.slice(0, 1000) : null,
          questions: questions ?? [],
          status: body.status === "PUBLISHED" ? "PUBLISHED" : "DRAFT",
          durationMinutes: durationMinutes && Number.isFinite(durationMinutes) ? durationMinutes : null,
          questionCount: questionCount && Number.isFinite(questionCount) ? questionCount : null,
          topicCounts: topicCounts ?? Prisma.JsonNull,
          createdById: session.user.id,
        },
        select: { id: true },
      });
      if (questionBankIds.length > 0) {
        await tx.quizQuestionBank.createMany({
          data: questionBankIds.map((questionBankId) => ({ quizId: quiz.id, questionBankId })),
        });
      }
      if (owned.length > 0) {
        await tx.classroomQuiz.createMany({
          data: classroomAssignments
            ? classroomAssignments.map((a: { classroomId: string; isActive: boolean; availableFrom: Date | null; availableUntil: Date | null }) => ({
                classroomId: a.classroomId,
                quizId: quiz.id,
                isActive: a.isActive,
                availableFrom: a.availableFrom && !Number.isNaN(a.availableFrom.getTime()) ? a.availableFrom : null,
                availableUntil: a.availableUntil && !Number.isNaN(a.availableUntil.getTime()) ? a.availableUntil : null,
              }))
            : owned.map((classroomId) => ({ classroomId, quizId: quiz.id })),
        });
      }
      return quiz.id;
    });

    const quiz = await prisma.quiz.findUniqueOrThrow({ where: { id: quizId }, include: quizInclude });
    return NextResponse.json({ quiz: serializeQuiz(quiz) }, { status: 201 });
  } catch (error) {
    console.error("Create tutor quiz error:", error);
    return NextResponse.json({ error: "Could not create quiz." }, { status: 500 });
  }
}
