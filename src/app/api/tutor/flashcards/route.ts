// Change history
// - 2026-12-23: Added tutor-configured cards per run (1 to all available) and 1-60 minute run time limit to flash card deck create/list responses.
// - 2026-12-23: Simplified the cards-per-run validation message for the direct numeric limit control.
import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getTutorSession } from "@/lib/tutor-classrooms";
import { parseBankQuestions } from "@/lib/quiz-serialization";
import {
  countAvailableFlashCardQuestions,
  FLASH_CARD_TIME_LIMIT_DEFAULT_MINUTES,
  FLASH_CARD_TIME_LIMIT_MAX_MINUTES,
  FLASH_CARD_TIME_LIMIT_MIN_MINUTES,
} from "@/lib/flashcard-config";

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

function parseCardsPerRun(value: unknown): { ok: true; value: number | null } | { ok: false; error: string } {
  if (value === null || value === undefined || value === "") {
    return { ok: true, value: null };
  }
  const parsed = typeof value === "number" ? value : Number(value);
  if (!Number.isInteger(parsed) || parsed < 1) {
    return { ok: false, error: "Cards per run must be a whole number of at least 1." };
  }
  return { ok: true, value: parsed };
}

function parseTimeLimitMinutes(value: unknown): { ok: true; value: number } | { ok: false; error: string } {
  if (value === null || value === undefined || value === "") {
    return { ok: true, value: FLASH_CARD_TIME_LIMIT_DEFAULT_MINUTES };
  }
  const parsed = typeof value === "number" ? value : Number(value);
  if (
    !Number.isInteger(parsed) ||
    parsed < FLASH_CARD_TIME_LIMIT_MIN_MINUTES ||
    parsed > FLASH_CARD_TIME_LIMIT_MAX_MINUTES
  ) {
    return {
      ok: false,
      error: `Time limit must be a whole number from ${FLASH_CARD_TIME_LIMIT_MIN_MINUTES} to ${FLASH_CARD_TIME_LIMIT_MAX_MINUTES} minutes.`,
    };
  }
  return { ok: true, value: parsed };
}

function serializeDeck(deck: {
  id: string;
  title: string;
  description: string | null;
  status: string;
  topics: unknown;
  cardsPerRun: number | null;
  timeLimitMinutes: number;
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
    cardsPerRun: deck.cardsPerRun ?? null,
    timeLimitMinutes: deck.timeLimitMinutes,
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
    const cardsPerRunResult = parseCardsPerRun(body.cardsPerRun);
    if (!cardsPerRunResult.ok) {
      return NextResponse.json({ error: cardsPerRunResult.error }, { status: 400 });
    }
    const timeLimitResult = parseTimeLimitMinutes(body.timeLimitMinutes);
    if (!timeLimitResult.ok) {
      return NextResponse.json({ error: timeLimitResult.error }, { status: 400 });
    }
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
      select: {
        id: true,
        questions: true,
        questionItems: { orderBy: { sortOrder: "asc" as const } },
      },
    });
    const validBankIds = ownedBanks.map((b) => b.id);
    if (validBankIds.length === 0) {
      return NextResponse.json({ error: "No valid question banks selected." }, { status: 400 });
    }

    const availableCardCount = countAvailableFlashCardQuestions(
      ownedBanks,
      validBankIds,
      topics,
    );
    if (
      cardsPerRunResult.value !== null &&
      cardsPerRunResult.value > availableCardCount
    ) {
      return NextResponse.json(
        {
          error:
            availableCardCount > 0
              ? `Cards per run cannot exceed the ${availableCardCount} available active card${availableCardCount === 1 ? "" : "s"} in this deck.`
              : "Select question banks with active cards before setting a cards-per-run limit.",
        },
        { status: 400 },
      );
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
        cardsPerRun: cardsPerRunResult.value,
        timeLimitMinutes: timeLimitResult.value,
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
