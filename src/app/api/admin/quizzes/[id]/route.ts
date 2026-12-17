// Change history
// - 2026-12-17: Added admin quiz review/edit API for question bank, duration, publish status, and deletion.

import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getActiveSession } from "@/lib/account-access";
import { normalizeQuizQuestions, type QuizQuestion } from "@/lib/teacher-classrooms";
import { serializeQuiz } from "@/lib/quiz-serialization";

type Context = { params: { id: string } };

const quizInclude = {
  classrooms: { include: { classroom: { select: { id: true, name: true } } } },
  sourceLessons: { include: { lesson: { select: { id: true, title: true } } } },
  createdBy: { select: { id: true, name: true, email: true } },
  _count: { select: { classrooms: true, attempts: true } },
} as const;

async function adminSession() {
  const session = await getActiveSession();
  return session?.user.role === "ADMIN" ? session : null;
}

export async function PATCH(request: Request, { params }: Context) {
  if (!(await adminSession())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const existing = await prisma.quiz.findUnique({ where: { id: params.id }, select: { id: true, questions: true, status: true } });
    if (!existing) return NextResponse.json({ error: "Quiz not found." }, { status: 404 });

    const body = await request.json();
    const data: {
      title?: string;
      description?: string | null;
      questions?: QuizQuestion[];
      durationMinutes?: number | null;
      status?: string;
    } = {};

    if (typeof body.title === "string") {
      const title = body.title.trim();
      if (!title) return NextResponse.json({ error: "Quiz title is required." }, { status: 400 });
      if (title.length > 200) return NextResponse.json({ error: "Title must be 200 characters or fewer." }, { status: 400 });
      data.title = title;
    }
    if (typeof body.description === "string") {
      data.description = body.description.trim().slice(0, 1000) || null;
    }
    if (Object.prototype.hasOwnProperty.call(body, "durationMinutes")) {
      if (body.durationMinutes === null || body.durationMinutes === "" || body.durationMinutes === 0) {
        data.durationMinutes = null;
      } else {
        const minutes = Number(body.durationMinutes);
        if (!Number.isInteger(minutes) || minutes < 1 || minutes > 600) {
          return NextResponse.json({ error: "Time limit must be between 1 and 600 minutes, or blank for no limit." }, { status: 400 });
        }
        data.durationMinutes = minutes;
      }
    }
    if (body.questions !== undefined) {
      if (Array.isArray(body.questions) && body.questions.length === 0) {
        data.questions = [];
      } else {
        const questions = normalizeQuizQuestions(body.questions);
        if (!questions) {
          return NextResponse.json({ error: "Each question needs a prompt, 2-6 options, and a valid correct answer (maximum 50 questions)." }, { status: 400 });
        }
        data.questions = questions;
      }
    }
    if (body.status !== undefined) {
      if (body.status !== "PUBLISHED" && body.status !== "GENERATED") {
        return NextResponse.json({ error: "Status must be GENERATED or PUBLISHED." }, { status: 400 });
      }
      data.status = body.status;
    }

    if (Object.keys(data).length === 0) {
      return NextResponse.json({ error: "No quiz changes were provided." }, { status: 400 });
    }

    const finalStatus = data.status ?? existing.status;
    const finalQuestions = data.questions ?? (Array.isArray(existing.questions) ? existing.questions : []);
    if (finalStatus === "PUBLISHED" && finalQuestions.length === 0) {
      return NextResponse.json({ error: "Add at least one valid question before publishing this quiz." }, { status: 400 });
    }

    const quiz = await prisma.quiz.update({
      where: { id: params.id },
      data,
      include: quizInclude,
    });
    return NextResponse.json({ quiz: serializeQuiz(quiz) });
  } catch (error) {
    console.error("Update admin quiz error:", error);
    return NextResponse.json({ error: "Could not update quiz." }, { status: 500 });
  }
}

export async function DELETE(_request: Request, { params }: Context) {
  if (!(await adminSession())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const existing = await prisma.quiz.findUnique({ where: { id: params.id }, select: { id: true } });
    if (!existing) return NextResponse.json({ error: "Quiz not found." }, { status: 404 });
    await prisma.quiz.delete({ where: { id: params.id } });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Delete admin quiz error:", error);
    return NextResponse.json({ error: "Could not delete quiz." }, { status: 500 });
  }
}
