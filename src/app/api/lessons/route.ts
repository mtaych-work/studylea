// Change history
// - 2026-12-15: Added teacher-only lesson creation and role-aware lesson listing.

import { getServerSession } from "next-auth";
import { NextResponse } from "next/server";
import { authOptions } from "@/lib/auth";
import prisma from "@/lib/prisma";

export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "Login required." }, { status: 401 });
  const lessons = await prisma.lesson.findMany({
    where: session.user.role === "TEACHER" ? { createdById: session.user.id } : { isPublished: true },
    include: { quizzes: true },
    orderBy: { createdAt: "desc" }
  });
  return NextResponse.json(lessons);
}

export async function POST(request: Request) {
  const session = await getServerSession(authOptions);
  if (!session || session.user.role !== "TEACHER") {
    return NextResponse.json({ error: "Teacher access required." }, { status: 403 });
  }
  const body = await request.json();
  const title = String(body.title ?? "").trim();
  const subject = String(body.subject ?? "").trim();
  const summary = String(body.summary ?? "").trim();
  const content = String(body.content ?? "").trim();
  if (!title || !subject || !summary || !content) {
    return NextResponse.json({ error: "Title, subject, summary, and lesson content are required." }, { status: 400 });
  }
  const lesson = await prisma.lesson.create({
    data: {
      title,
      subject,
      summary,
      content,
      difficulty: String(body.difficulty ?? "Beginner"),
      isPublished: body.isPublished === true,
      createdById: session.user.id
    }
  });
  return NextResponse.json(lesson, { status: 201 });
}
