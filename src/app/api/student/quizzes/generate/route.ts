// Change history
// - 2026-12-23: Scoped practice-quiz source lessons to the signed-in role's visible lessons.
import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getActiveSession } from "@/lib/account-access";
import { visibleLessonsWhereForSession } from "@/lib/tutor-classrooms";
import { generateQuizQuestionsWithLLM, type QuizSourceLesson } from "@/lib/quiz-generation";
import { isQuestionFormat, shuffleQuestionOptions, type QuestionFormat } from "@/lib/quiz-types";

export async function POST(request: Request) {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Login required." }, { status: 401 });

  try {
    const body = await request.json();
    const topic = typeof body.topic === "string" ? body.topic.trim().slice(0, 100) : "";
    if (!topic) {
      return NextResponse.json({ error: "Select or enter a topic for your practice quiz." }, { status: 400 });
    }

    const count = Math.max(1, Math.min(20, Math.floor(Number(body.questionCount) || 5)));
    const rawFormats: unknown[] = Array.isArray(body.formats) ? body.formats : [];
    const formats = rawFormats.filter(isQuestionFormat) as QuestionFormat[];

    const lessons = await prisma.lesson.findMany({
      where: {
        ...visibleLessonsWhereForSession(session),
        OR: [
          { category: { name: { equals: topic, mode: "insensitive" } } },
          { title: { contains: topic, mode: "insensitive" } },
        ],
      },
      take: 6,
      select: {
        id: true,
        title: true,
        summary: true,
        content: true,
        category: { select: { name: true } },
        contents: { orderBy: { order: "asc" }, select: { type: true, content: true, order: true } },
      },
    });

    const { questions, usedLLM, warning } = await generateQuizQuestionsWithLLM({
      topic,
      count,
      formats: formats.length > 0 ? formats : ["MCQ_SINGLE", "MCQ_MULTI", "FILL_BLANK"],
      lessons: lessons as QuizSourceLesson[],
    });

    if (questions.length === 0) {
      return NextResponse.json({
        error: warning || `Could not generate practice questions for "${topic}".`,
      }, { status: 400 });
    }

    return NextResponse.json({
      quiz: {
        title: `Practice Quiz: ${topic}`,
        topic,
        questions: questions.map(shuffleQuestionOptions),
        usedLLM,
      },
    });
  } catch (error) {
    console.error("Student practice quiz generation error:", error);
    return NextResponse.json({ error: "Could not generate practice quiz." }, { status: 500 });
  }
}
