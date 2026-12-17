// Change history
// - 2026-12-17: Quiz API now exposes duration, status, and source lessons for generated quiz drafts.
// - 2026-12-17: Added teacher quiz edit/delete API with classroom assignment updates.

import { getTeacherSession, normalizeClassroomIds, normalizeQuizQuestions, ownedClassroomIds, type QuizQuestion } from "@/lib/teacher-classrooms";
import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { serializeQuiz } from "@/lib/quiz-serialization";

type Context = { params: { id: string } };

const quizInclude = {
  classrooms: { include: { classroom: { select: { id: true, name: true } } } },
  sourceLessons: { include: { lesson: { select: { id: true, title: true } } } },
  _count: { select: { classrooms: true, attempts: true } },
} as const;

async function findOwnedQuiz(id: string, userId: string, role: string) {
  return prisma.quiz.findFirst({
    where: role === "ADMIN" ? { id } : { id, createdById: userId },
    select: { id: true },
  });
}

export async function PATCH(request: Request, { params }: Context) {
  const session = await getTeacherSession();
  if (!session) return NextResponse.json({ error: "Teacher access required." }, { status: 403 });
  if (!(await findOwnedQuiz(params.id, session.user.id, session.user.role))) {
    return NextResponse.json({ error: "Quiz not found." }, { status: 404 });
  }

  try {
    const body = await request.json();
    const data: { title?: string; description?: string | null; questions?: QuizQuestion[] } = {};
    const hasClassroomIds = Object.prototype.hasOwnProperty.call(body, "classroomIds");
    const classroomIds = hasClassroomIds ? normalizeClassroomIds(body.classroomIds) : [];

    if (typeof body.title === "string") {
      const title = body.title.trim();
      if (!title) return NextResponse.json({ error: "Quiz title is required." }, { status: 400 });
      data.title = title.slice(0, 200);
    }
    if (typeof body.description === "string") data.description = body.description.trim().slice(0, 1000) || null;
    if (body.questions !== undefined) {
      const questions = normalizeQuizQuestions(body.questions);
      if (!questions) {
        return NextResponse.json({ error: "Add at least one question with a prompt, 2-6 options, and a correct answer." }, { status: 400 });
      }
      data.questions = questions;
    }

    if (hasClassroomIds) {
      const owned = await ownedClassroomIds(session.user.id, classroomIds);
      if (owned.length !== classroomIds.length) {
        return NextResponse.json({ error: "One or more selected classrooms were not found." }, { status: 400 });
      }
    }

    if (Object.keys(data).length === 0 && !hasClassroomIds) {
      return NextResponse.json({ error: "No quiz changes were provided." }, { status: 400 });
    }

    await prisma.$transaction(async (tx) => {
      if (Object.keys(data).length > 0) {
        await tx.quiz.update({ where: { id: params.id }, data });
      }
      if (hasClassroomIds) {
        await tx.classroomQuiz.deleteMany({ where: { quizId: params.id } });
        if (classroomIds.length > 0) {
          await tx.classroomQuiz.createMany({ data: classroomIds.map((classroomId) => ({ classroomId, quizId: params.id })) });
        }
      }
    });

    const quiz = await prisma.quiz.findUniqueOrThrow({ where: { id: params.id }, include: quizInclude });
    return NextResponse.json({ quiz: serializeQuiz(quiz) });
  } catch (error) {
    console.error("Update teacher quiz error:", error);
    return NextResponse.json({ error: "Could not update quiz." }, { status: 500 });
  }
}

export async function DELETE(_request: Request, { params }: Context) {
  const session = await getTeacherSession();
  if (!session) return NextResponse.json({ error: "Teacher access required." }, { status: 403 });
  if (!(await findOwnedQuiz(params.id, session.user.id, session.user.role))) {
    return NextResponse.json({ error: "Quiz not found." }, { status: 404 });
  }

  try {
    await prisma.quiz.delete({ where: { id: params.id } });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Delete teacher quiz error:", error);
    return NextResponse.json({ error: "Could not delete quiz." }, { status: 500 });
  }
}
