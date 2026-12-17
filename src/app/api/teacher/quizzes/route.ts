// Change history
// - 2026-12-17: Added teacher quiz list/create API with classroom assignment.

import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getTeacherSession, normalizeClassroomIds, normalizeQuizQuestions, ownedClassroomIds } from "@/lib/teacher-classrooms";

const quizInclude = {
  classrooms: { include: { classroom: { select: { id: true, name: true } } } },
  _count: { select: { classrooms: true, attempts: true } },
};

function parseQuestions(value: unknown) {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    if (!item || typeof item !== "object") return [];
    const raw = item as Record<string, unknown>;
    if (typeof raw.prompt !== "string" || !Array.isArray(raw.options) || typeof raw.correctAnswer !== "number") return [];
    return [{
      prompt: raw.prompt,
      options: raw.options.filter((option): option is string => typeof option === "string"),
      correctAnswer: raw.correctAnswer,
    }];
  });
}

function serializeQuiz(quiz: {
  id: string;
  title: string;
  description: string | null;
  questions: unknown;
  classrooms: { classroom: { id: string; name: string } }[];
  _count?: { classrooms: number; attempts: number };
  updatedAt: Date;
}) {
  return {
    id: quiz.id,
    title: quiz.title,
    description: quiz.description ?? "",
    questions: parseQuestions(quiz.questions),
    classrooms: quiz.classrooms.map((item) => item.classroom),
    attemptCount: quiz._count?.attempts ?? 0,
    updatedAt: quiz.updatedAt,
  };
}

export async function GET() {
  const session = await getTeacherSession();
  if (!session) return NextResponse.json({ error: "Teacher access required." }, { status: 403 });

  const quizzes = await prisma.quiz.findMany({
    where: { createdById: session.user.id },
    include: quizInclude,
    orderBy: { createdAt: "desc" },
  });
  return NextResponse.json({ quizzes: quizzes.map(serializeQuiz) });
}

export async function POST(request: Request) {
  const session = await getTeacherSession();
  if (!session) return NextResponse.json({ error: "Teacher access required." }, { status: 403 });

  try {
    const body = await request.json();
    const title = typeof body.title === "string" ? body.title.trim() : "";
    const description = typeof body.description === "string" ? body.description.trim() : "";
    const questions = normalizeQuizQuestions(body.questions);
    const classroomIds = normalizeClassroomIds(body.classroomIds);

    if (!title) return NextResponse.json({ error: "Quiz title is required." }, { status: 400 });
    if (title.length > 200) return NextResponse.json({ error: "Title must be 200 characters or fewer." }, { status: 400 });
    if (!questions) {
      return NextResponse.json({ error: "Add at least one question with a prompt, 2-6 options, and a correct answer." }, { status: 400 });
    }

    const owned = await ownedClassroomIds(session.user.id, classroomIds);
    if (owned.length !== classroomIds.length) {
      return NextResponse.json({ error: "One or more selected classrooms were not found." }, { status: 400 });
    }

    const quizId = await prisma.$transaction(async (tx) => {
      const quiz = await tx.quiz.create({
        data: {
          title: title.slice(0, 200),
          description: description ? description.slice(0, 1000) : null,
          questions,
          createdById: session.user.id,
        },
        select: { id: true },
      });
      if (owned.length > 0) {
        await tx.classroomQuiz.createMany({ data: owned.map((classroomId) => ({ classroomId, quizId: quiz.id })) });
      }
      return quiz.id;
    });

    const quiz = await prisma.quiz.findUniqueOrThrow({ where: { id: quizId }, include: quizInclude });
    return NextResponse.json({ quiz: serializeQuiz(quiz) }, { status: 201 });
  } catch (error) {
    console.error("Create teacher quiz error:", error);
    return NextResponse.json({ error: "Could not create quiz." }, { status: 500 });
  }
}
