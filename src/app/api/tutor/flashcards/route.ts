import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getTutorSession } from "@/lib/tutor-classrooms";
import { parseBankQuestions } from "@/lib/quiz-serialization";

const deckInclude = {
  questionBanks: {
    include: {
      questionBank: {
        select: {
          id: true,
          name: true,
          moduleCode: true,
          questions: true,
          questionItems: { orderBy: { sortOrder: "asc" as const } },
        },
      },
    },
  },
  classrooms: {
    include: {
      classroom: { select: { id: true, name: true, subject: true } },
    },
  },
} as const;

type ClassroomAssignmentInput = {
  classroomId: string;
  isActive?: boolean;
  availableFrom?: string | null;
  availableUntil?: string | null;
};

function parseTopics(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return Array.from(
    new Set(
      value
        .filter((t): t is string => typeof t === "string")
        .map((t) => t.trim())
        .filter(Boolean)
        .slice(0, 100),
    ),
  );
}

function parseDateOrNull(value: unknown): Date | null {
  if (typeof value !== "string" || !value.trim()) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

function serializeDeck(deck: {
  id: string;
  title: string;
  description: string | null;
  status: string;
  topics: unknown;
  createdAt: Date;
  updatedAt: Date;
  questionBanks: Array<{
    questionBank: {
      id: string;
      name: string;
      moduleCode: string;
      questions: unknown;
      questionItems: Array<{
        id: string;
        type: string;
        topic: string;
        isActive: boolean;
        status: string;
        prompt: string;
        options?: unknown;
        correctAnswer?: number | null;
        correctAnswers?: unknown;
        blanks?: unknown;
        pairs?: unknown;
        expectedAnswer?: string | null;
        acceptedKeywords?: unknown;
        code?: string | null;
        language?: string | null;
        diagramSvg?: string | null;
        diagramCaption?: string | null;
        explanation?: string | null;
        sortOrder?: number;
      }>;
    };
  }>;
  classrooms: Array<{
    id: string;
    classroomId: string;
    isActive: boolean;
    availableFrom: Date | null;
    availableUntil: Date | null;
    classroom: { id: string; name: string; subject: string };
  }>;
}) {
  const topics = parseTopics(deck.topics);
  const banks = deck.questionBanks.map((link) => {
    const activeCount = parseBankQuestions(link.questionBank).filter((q) => q.isActive !== false).length;
    return {
      id: link.questionBank.id,
      name: link.questionBank.name,
      moduleCode: link.questionBank.moduleCode,
      activeQuestionCount: activeCount,
    };
  });
  return {
    id: deck.id,
    title: deck.title,
    description: deck.description ?? "",
    status: deck.status,
    topics,
    questionBanks: banks,
    classrooms: deck.classrooms.map((c) => ({
      id: c.id,
      classroomId: c.classroomId,
      isActive: c.isActive,
      availableFrom: c.availableFrom?.toISOString() ?? null,
      availableUntil: c.availableUntil?.toISOString() ?? null,
      classroom: c.classroom,
    })),
    createdAt: deck.createdAt.toISOString(),
    updatedAt: deck.updatedAt.toISOString(),
  };
}

export async function GET() {
  const session = await getTutorSession();
  if (!session) return NextResponse.json({ error: "Tutor access required." }, { status: 403 });

  const isAdmin = session.user.role === "ADMIN";
  const decks = await prisma.flashCardDeck.findMany({
    where: isAdmin ? {} : { createdById: session.user.id },
    include: deckInclude,
    orderBy: { createdAt: "desc" },
  });

  return NextResponse.json({ flashCardDecks: decks.map(serializeDeck) });
}

export async function POST(request: Request) {
  const session = await getTutorSession();
  if (!session) return NextResponse.json({ error: "Tutor access required." }, { status: 403 });

  try {
    const body = await request.json();
    const title = typeof body.title === "string" ? body.title.trim().slice(0, 200) : "";
    const description = typeof body.description === "string" ? body.description.trim().slice(0, 1000) : "";
    const status = body.status === "PUBLISHED" ? "PUBLISHED" : "DRAFT";
    const topics = parseTopics(body.topics);
    const questionBankIds: string[] = Array.isArray(body.questionBankIds)
      ? Array.from(new Set(body.questionBankIds.filter((id: unknown): id is string => typeof id === "string" && id.trim().length > 0)))
      : [];
    const classroomAssignments: ClassroomAssignmentInput[] = Array.isArray(body.classroomAssignments)
      ? body.classroomAssignments.filter((c: unknown): c is ClassroomAssignmentInput => Boolean(c && typeof c === "object" && typeof (c as ClassroomAssignmentInput).classroomId === "string"))
      : [];

    if (!title) {
      return NextResponse.json({ error: "Flash card title is required." }, { status: 400 });
    }
    if (questionBankIds.length === 0) {
      return NextResponse.json({ error: "Select at least one question bank." }, { status: 400 });
    }

    const isAdmin = session.user.role === "ADMIN";
    const ownedBanks = await prisma.questionBank.findMany({
      where: {
        id: { in: questionBankIds },
        ...(isAdmin ? {} : { createdById: session.user.id }),
      },
      select: { id: true },
    });
    const validBankIds = ownedBanks.map((b) => b.id);
    if (validBankIds.length === 0) {
      return NextResponse.json({ error: "No valid question banks selected." }, { status: 400 });
    }

    const ownedClassrooms =
      classroomAssignments.length > 0
        ? await prisma.classroom.findMany({
            where: {
              id: { in: classroomAssignments.map((c) => c.classroomId) },
              ...(isAdmin ? {} : { createdById: session.user.id }),
            },
            select: { id: true },
          })
        : [];
    const validClassroomSet = new Set(ownedClassrooms.map((c) => c.id));

    const validAssignments = classroomAssignments.filter((a) => validClassroomSet.has(a.classroomId));
    // Auto-publish when creating a new flash card deck that is assigned to at least one classroom.
    const effectiveStatus = validAssignments.length > 0 ? "PUBLISHED" : status;

    const created = await prisma.flashCardDeck.create({
      data: {
        title,
        description: description || null,
        status: effectiveStatus,
        topics: topics.length > 0 ? topics : [],
        createdById: session.user.id,
        questionBanks: {
          create: validBankIds.map((questionBankId) => ({ questionBankId })),
        },
        classrooms: {
          create: validAssignments.map((a) => ({
            classroomId: a.classroomId,
            isActive: a.isActive !== false,
            availableFrom: parseDateOrNull(a.availableFrom),
            availableUntil: parseDateOrNull(a.availableUntil),
          })),
        },
      },
      include: deckInclude,
    });

    return NextResponse.json({ flashCardDeck: serializeDeck(created) }, { status: 201 });
  } catch (err) {
    console.error("Create flash card deck error:", err);
    return NextResponse.json({ error: "Could not create flash card deck." }, { status: 500 });
  }
}
