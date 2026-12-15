// Change history
// - 2026-12-15: Added teacher-only quiz creation.

import { getServerSession } from "next-auth";
import { NextResponse } from "next/server";
import { authOptions } from "@/lib/auth";
import prisma from "@/lib/prisma";

export async function POST(request: Request) {
  const session = await getServerSession(authOptions);
  if (!session || session.user.role !== "TEACHER") {
    return NextResponse.json({ error: "Teacher access required." }, { status: 403 });
  }
  const body = await request.json();
  const lesson = await prisma.lesson.findUnique({ where: { id: String(body.lessonId ?? "") } });
  if (!lesson || lesson.createdById !== session.user.id) {
    return NextResponse.json({ error: "Lesson not found." }, { status: 404 });
  }
  const title = String(body.title ?? "").trim();
  const questions = body.questions;
  if (!title || !Array.isArray(questions) || questions.length === 0) {
    return NextResponse.json({ error: "A quiz title and at least one question are required." }, { status: 400 });
  }
  const quiz = await prisma.quiz.create({ data: { lessonId: lesson.id, title, questions } });
  return NextResponse.json(quiz, { status: 201 });
}
