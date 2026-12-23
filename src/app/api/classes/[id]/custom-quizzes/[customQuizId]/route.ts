// Change history
// - 2026-12-23: Required an active classroom membership before updating or deleting a saved custom quiz.
import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getActiveSession } from "@/lib/account-access";
import { parseBankQuestions } from "@/lib/quiz-serialization";

type Context = { params: { id: string; customQuizId: string } };

async function hasActiveMembership(classroomId: string, userId: string) {
  const membership = await prisma.classroomMember.findFirst({
    where: { classroomId, userId, status: "ACTIVE" },
    select: { id: true },
  });
  return Boolean(membership);
}

export async function PATCH(request: Request, { params }: Context) {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Login required." }, { status: 401 });
  if (!(await hasActiveMembership(params.id, session.user.id))) {
    return NextResponse.json({ error: "Active classroom membership required." }, { status: 403 });
  }

  const existing = await prisma.studentCustomQuiz.findFirst({
    where: {
      id: params.customQuizId,
      classroomId: params.id,
      userId: session.user.id,
    },
    include: {
      classroom: { select: { id: true, subject: true, createdById: true } },
    },
  });
  if (!existing) {
    return NextResponse.json({ error: "Custom quiz not found." }, { status: 404 });
  }

  try {
    const body = await request.json();
    const questionBankId = typeof body.questionBankId === "string"
      ? body.questionBankId.trim()
      : existing.questionBankId ?? "";
    const rawTitle = typeof body.title === "string" ? body.title.trim().slice(0, 200) : "";
    const topics: string[] = Array.isArray(body.topics)
      ? Array.from(new Set<string>(body.topics.map((t: unknown) => String(t).trim()).filter(Boolean))).slice(0, 50)
      : [];
    const requestedCount = Math.min(200, Math.max(1, Number(body.questionCount) || existing.questionCount));
    const rawDuration = body.durationMinutes;
    const durationMinutes =
      rawDuration === null || rawDuration === undefined || rawDuration === ""
        ? null
        : Math.min(300, Math.max(1, Math.round(Number(rawDuration) || 0)));

    if (!questionBankId) {
      return NextResponse.json({ error: "Please select a question bank." }, { status: 400 });
    }
    if (topics.length === 0) {
      return NextResponse.json({ error: "Please select at least one topic." }, { status: 400 });
    }

    const bank = await prisma.questionBank.findFirst({
      where: {
        id: questionBankId,
        OR: [
          {
            classrooms: {
              some: { classroomId: params.id, isActive: true },
            },
          },
          {
            quizzes: {
              some: {
                quiz: {
                  status: "PUBLISHED",
                  classrooms: { some: { classroomId: params.id, isActive: true } },
                },
              },
            },
          },
        ],
      },
      select: {
        id: true,
        name: true,
        moduleCode: true,
        questions: true,
        questionItems: { orderBy: { sortOrder: "asc" } },
      },
    });

    if (!bank) {
      return NextResponse.json({ error: "Selected question bank is not available in this classroom." }, { status: 404 });
    }

    const topicSet = new Set(topics.map((t) => t.toLowerCase()));
    const matchingPool = parseBankQuestions(bank)
      .filter((q) => q.isActive !== false)
      .filter((q) => topicSet.has((q.topic || "General").trim().toLowerCase()));

    if (matchingPool.length === 0) {
      return NextResponse.json(
        { error: "No active questions match the selected topics in this question bank." },
        { status: 400 },
      );
    }

    const title = rawTitle || `${bank.name} (${topics.slice(0, 2).join(", ")})`;
    const effectiveCount = Math.min(requestedCount, matchingPool.length);

    const updated = await prisma.studentCustomQuiz.update({
      where: { id: existing.id },
      data: {
        questionBankId: bank.id,
        title,
        topics,
        questionCount: effectiveCount,
        durationMinutes,
        questions: matchingPool,
      },
      select: {
        id: true,
        questionBankId: true,
        title: true,
        topics: true,
        questionCount: true,
        durationMinutes: true,
        questions: true,
        createdAt: true,
      },
    });

    return NextResponse.json({
      customQuiz: {
        ...updated,
        bankName: `[${bank.moduleCode}] ${bank.name}`,
      },
    });
  } catch (error) {
    console.error("Update student custom quiz error:", error);
    return NextResponse.json({ error: "Could not update your custom quiz." }, { status: 500 });
  }
}

export async function DELETE(_request: Request, { params }: Context) {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Login required." }, { status: 401 });
  if (!(await hasActiveMembership(params.id, session.user.id))) {
    return NextResponse.json({ error: "Active classroom membership required." }, { status: 403 });
  }

  const existing = await prisma.studentCustomQuiz.findFirst({
    where: {
      id: params.customQuizId,
      classroomId: params.id,
      userId: session.user.id,
    },
    select: { id: true },
  });
  if (!existing) {
    return NextResponse.json({ error: "Custom quiz not found." }, { status: 404 });
  }

  await prisma.studentCustomQuiz.delete({ where: { id: existing.id } });
  return NextResponse.json({ success: true });
}
