// Change history
// - 2026-12-23: Restricted lesson quiz attempts to lessons visible to the signed-in role.
import { getActiveSession } from "@/lib/account-access";
import { visibleLessonsWhereForSession } from "@/lib/tutor-classrooms";
import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";

type QuizQuestion = { id: string; correctAnswer: number };

// Only quiz rows that parse as JSON count as questions, matching the lesson page.
function parseQuizQuestions(contents: { id: string; content: string }[]): QuizQuestion[] {
  return contents.flatMap((item) => {
    try {
      const parsed = JSON.parse(item.content);
      return typeof parsed?.correctAnswer === "number" ? [{ id: item.id, correctAnswer: parsed.correctAnswer }] : [];
    } catch {
      return [];
    }
  });
}

export async function POST(req: Request) {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const { lessonId, answers } = await req.json();
    if (typeof lessonId !== "string" || !lessonId || !answers || typeof answers !== "object") {
      return NextResponse.json({ error: "Lesson id and answers are required" }, { status: 400 });
    }
    const lesson = await prisma.lesson.findFirst({
      where: { id: lessonId, ...visibleLessonsWhereForSession(session) },
      select: { id: true, contents: { where: { type: "quiz" }, orderBy: { order: "asc" }, select: { id: true, content: true } } },
    });
    if (!lesson) return NextResponse.json({ error: "Lesson not found" }, { status: 404 });

    const questions = parseQuizQuestions(lesson.contents);
    if (questions.length === 0) return NextResponse.json({ error: "This lesson has no quiz" }, { status: 400 });
    if (questions.some((question) => typeof answers[question.id] !== "number")) {
      return NextResponse.json({ error: "Answer every question before submitting" }, { status: 400 });
    }

    // Grade on the server against the stored correct answers so the reported score cannot be inflated by the client.
    const score = questions.filter((question) => answers[question.id] === question.correctAnswer).length;
    const attempt = await prisma.quizAttempt.create({
      data: { userId: session.user.id, lessonId, score, totalQuestions: questions.length },
    });
    return NextResponse.json({ attempt });
  } catch (error) {
    console.error("Save quiz attempt error:", error);
    return NextResponse.json({ error: "Could not save quiz result" }, { status: 500 });
  }
}
