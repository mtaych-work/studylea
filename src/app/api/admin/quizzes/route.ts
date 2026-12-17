// Change history
// - 2026-12-17: Added admin quiz list API to review generated quizzes, question banks, and time limits.

import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getActiveSession } from "@/lib/account-access";
import { serializeQuiz } from "@/lib/quiz-serialization";

async function adminSession() {
  const session = await getActiveSession();
  return session?.user.role === "ADMIN" ? session : null;
}

const adminQuizInclude = {
  classrooms: { include: { classroom: { select: { id: true, name: true } } } },
  sourceLessons: { include: { lesson: { select: { id: true, title: true } } } },
  createdBy: { select: { id: true, name: true, email: true } },
  _count: { select: { classrooms: true, attempts: true } },
} as const;

export async function GET() {
  if (!(await adminSession())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const quizzes = await prisma.quiz.findMany({
    include: adminQuizInclude,
    orderBy: [{ status: "asc" }, { createdAt: "desc" }],
  });
  return NextResponse.json({ quizzes: quizzes.map(serializeQuiz) });
}
