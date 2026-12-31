// Change history
// - 2026-12-23: Required an active classroom membership for listing saved custom quizzes.
import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getActiveSession } from "@/lib/account-access";
import { parseBankQuestions } from "@/lib/quiz-serialization";

type Context = { params: { id: string } };

export async function GET(_request: Request, { params }: Context) {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Login required." }, { status: 401 });

  const membership = await prisma.classroomMember.findFirst({
    where: { classroomId: params.id, userId: session.user.id, status: "ACTIVE" },
    select: { id: true },
  });
  if (!membership) return NextResponse.json({ error: "Active classroom membership required." }, { status: 403 });

  const customQuizzes = await prisma.studentCustomQuiz.findMany({
    where: { userId: session.user.id, classroomId: params.id },
    orderBy: { createdAt: "desc" },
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

  return NextResponse.json({ customQuizzes });
}

export async function POST(request: Request, { params }: Context) {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Login required." }, { status: 401 });

  const membership = await prisma.classroomMember.findFirst({
    where: { classroomId: params.id, userId: session.user.id, status: "ACTIVE" },
    include: {
      classroom: {
        select: { id: true, subject: true, createdById: true },
      },
    },
  });
  if (!membership) {
    return NextResponse.json({ error: "Active classroom membership required." }, { status: 403 });
  }

  try {
    const body = await request.json();
    const questionBankId = typeof body.questionBankId === "string" ? body.questionBankId.trim() : "";
    const rawTitle = typeof body.title === "string" ? body.title.trim().slice(0, 200) : "";
    const topics: string[] = Array.isArray(body.topics)
      ? Array.from(new Set<string>(body.topics.map((t: unknown) => String(t).trim()).filter(Boolean))).slice(0, 50)
      : [];
    const requestedCount = Math.min(200, Math.max(1, Number(body.questionCount) || 10));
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
        status: "PUBLISHED",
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
    const allActive = parseBankQuestions(bank).filter((q) => q.isActive !== false);
    const matchingPool = allActive.filter((q) =>
      topicSet.has((q.topic || "General").trim().toLowerCase()),
    );

    if (matchingPool.length === 0) {
      return NextResponse.json(
        { error: "No active questions match the selected topics in this question bank." },
        { status: 400 },
      );
    }

    const title = rawTitle || `${bank.name} (${topics.slice(0, 2).join(", ")})`;
    const effectiveCount = Math.min(requestedCount, matchingPool.length);

    const created = await prisma.studentCustomQuiz.create({
      data: {
        userId: session.user.id,
        classroomId: params.id,
        questionBankId: bank.id,
        title,
        topics,
        formats: [],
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
        ...created,
        bankName: `[${bank.moduleCode}] ${bank.name}`,
      },
    }, { status: 201 });
  } catch (error) {
    console.error("Create student custom quiz error:", error);
    return NextResponse.json({ error: "Could not save your custom quiz." }, { status: 500 });
  }
}
