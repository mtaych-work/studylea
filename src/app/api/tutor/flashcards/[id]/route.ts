// Change history
// - 2026-12-23: Added tutor-configured cards per run (1 to all available) and 1-60 minute run time limit to flash card deck updates.
// - 2026-12-23: Simplified the cards-per-run validation message for the direct numeric limit control.
import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { moveTutorFlashCardToTrash } from "@/lib/tutor-trash";
import { getTutorSession } from "@/lib/tutor-classrooms";
import { parseBankQuestions } from "@/lib/quiz-serialization";
import {
  countAvailableFlashCardQuestions,
  FLASH_CARD_TIME_LIMIT_MAX_MINUTES,
  FLASH_CARD_TIME_LIMIT_MIN_MINUTES,
} from "@/lib/flashcard-config";

type Context = { params: { id: string } };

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

export async function PATCH(request: Request, { params }: Context) {
  const session = await getTutorSession();
  if (!session) return NextResponse.json({ error: "Tutor access required." }, { status: 403 });

  const isAdmin = session.user.role === "ADMIN";
  const existing = await prisma.flashCardDeck.findFirst({
    where: isAdmin ? { id: params.id } : { id: params.id, createdById: session.user.id },
    select: {
      id: true,
      topics: true,
      cardsPerRun: true,
      questionBanks: { select: { questionBank: { select: { id: true } } } },
    },
  });
  if (!existing) {
    return NextResponse.json({ error: "Flash card deck not found." }, { status: 404 });
  }

  try {
    const body = await request.json();
    const data: {
      title?: string;
      description?: string | null;
      status?: string;
      topics?: string[];
      cardsPerRun?: number | null;
      timeLimitMinutes?: number;
    } = {};

    if (typeof body.title === "string") {
      const title = body.title.trim().slice(0, 200);
      if (!title) return NextResponse.json({ error: "Flash card title is required." }, { status: 400 });
      data.title = title;
    }
    if (typeof body.description === "string") {
      data.description = body.description.trim().slice(0, 1000) || null;
    }
    if (body.status === "DRAFT" || body.status === "PUBLISHED") {
      data.status = body.status;
    }
    let finalTopics = parseTopics(existing.topics);
    if (body.topics !== undefined) {
      finalTopics = parseTopics(body.topics);
      data.topics = finalTopics;
    }
    if (Object.prototype.hasOwnProperty.call(body, "cardsPerRun")) {
      const parsedCardsPerRun = parseCardsPerRun(body.cardsPerRun);
      if (!parsedCardsPerRun.ok) {
        return NextResponse.json({ error: parsedCardsPerRun.error }, { status: 400 });
      }
      data.cardsPerRun = parsedCardsPerRun.value;
    }
    if (Object.prototype.hasOwnProperty.call(body, "timeLimitMinutes")) {
      const parsedTimeLimit = parseTimeLimitMinutes(body.timeLimitMinutes);
      if (!parsedTimeLimit.ok) {
        return NextResponse.json({ error: parsedTimeLimit.error }, { status: 400 });
      }
      data.timeLimitMinutes = parsedTimeLimit.value;
    }

    const questionBankIds: string[] | undefined = Array.isArray(body.questionBankIds)
      ? Array.from(new Set(body.questionBankIds.filter((id: unknown): id is string => typeof id === "string" && id.trim().length > 0)))
      : undefined;

    const finalCardsPerRun =
      data.cardsPerRun !== undefined ? data.cardsPerRun : existing.cardsPerRun;
    if (finalCardsPerRun !== null) {
      const finalBankIds =
        questionBankIds !== undefined
          ? questionBankIds
          : existing.questionBanks.map((link) => link.questionBank.id);
      const banksForCount = await prisma.questionBank.findMany({
        where: {
          id: { in: finalBankIds },
          ...(isAdmin ? {} : { createdById: session.user.id }),
        },
        select: {
          id: true,
          questions: true,
          questionItems: { orderBy: { sortOrder: "asc" as const } },
        },
      });
      const availableCardCount = countAvailableFlashCardQuestions(
        banksForCount,
        banksForCount.map((bank) => bank.id),
        finalTopics,
      );
      if (finalCardsPerRun > availableCardCount) {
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
    }

    const classroomAssignments: ClassroomAssignmentInput[] | undefined = Array.isArray(body.classroomAssignments)
      ? body.classroomAssignments.filter((c: unknown): c is ClassroomAssignmentInput => Boolean(c && typeof c === "object" && typeof (c as ClassroomAssignmentInput).classroomId === "string"))
      : undefined;

    const updatedId = await prisma.$transaction(
      async (tx) => {
        if (questionBankIds !== undefined) {
          const ownedBanks = await tx.questionBank.findMany({
            where: {
              id: { in: questionBankIds },
              ...(isAdmin ? {} : { createdById: session.user.id }),
            },
            select: { id: true },
          });
          const validBankIds = ownedBanks.map((b) => b.id);
          await tx.flashCardQuestionBank.deleteMany({ where: { flashCardDeckId: params.id } });
          if (validBankIds.length > 0) {
            await tx.flashCardQuestionBank.createMany({
              data: validBankIds.map((questionBankId) => ({
                flashCardDeckId: params.id,
                questionBankId,
              })),
            });
          }
        }

        if (classroomAssignments !== undefined) {
          const ownedClassrooms =
            classroomAssignments.length > 0
              ? await tx.classroom.findMany({
                  where: {
                    id: { in: classroomAssignments.map((c) => c.classroomId) },
                    ...(isAdmin ? {} : { createdById: session.user.id }),
                  },
                  select: { id: true },
                })
              : [];
          const validClassroomSet = new Set(ownedClassrooms.map((c) => c.id));
          await tx.classroomFlashCard.deleteMany({ where: { flashCardDeckId: params.id } });
          const toCreate = classroomAssignments
            .filter((a) => validClassroomSet.has(a.classroomId))
            .map((a) => ({
              flashCardDeckId: params.id,
              classroomId: a.classroomId,
              isActive: a.isActive !== false,
              availableFrom: parseDateOrNull(a.availableFrom),
              availableUntil: parseDateOrNull(a.availableUntil),
            }));
          if (toCreate.length > 0) {
            await tx.classroomFlashCard.createMany({ data: toCreate });
          }
        }

        if (Object.keys(data).length > 0) {
          await tx.flashCardDeck.update({
            where: { id: params.id },
            data,
            select: { id: true },
          });
        }
        return params.id;
      },
      { timeout: 20000 },
    );

    // Fetch full details outside the transaction so large question banks cannot cause a TX timeout.
    const updated = await prisma.flashCardDeck.findUnique({
      where: { id: updatedId },
      include: deckInclude,
    });
    if (!updated) {
      return NextResponse.json({ error: "Flash card deck not found." }, { status: 404 });
    }

    return NextResponse.json({
      flashCardDeck: {
        id: updated.id,
        title: updated.title,
        description: updated.description ?? "",
        status: updated.status,
        topics: parseTopics(updated.topics),
        cardsPerRun: updated.cardsPerRun ?? null,
        timeLimitMinutes: updated.timeLimitMinutes,
        questionBanks: updated.questionBanks.map((link) => ({
          id: link.questionBank.id,
          name: link.questionBank.name,
          moduleCode: link.questionBank.moduleCode,
          activeQuestionCount: parseBankQuestions(link.questionBank).filter((q) => q.isActive !== false).length,
        })),
        classrooms: updated.classrooms.map((c) => ({
          id: c.id,
          classroomId: c.classroomId,
          isActive: c.isActive,
          availableFrom: c.availableFrom?.toISOString() ?? null,
          availableUntil: c.availableUntil?.toISOString() ?? null,
          classroom: c.classroom,
        })),
      },
    });
  } catch (err) {
    console.error("Update flash card deck error:", err);
    const detail = err instanceof Error ? err.message : "";
    return NextResponse.json(
      { error: detail ? `Could not update flash card deck: ${detail}` : "Could not update flash card deck." },
      { status: 500 },
    );
  }
}

export async function DELETE(_request: Request, { params }: Context) {
  const session = await getTutorSession();
  if (!session) return NextResponse.json({ error: "Tutor access required." }, { status: 403 });

  const isAdmin = session.user.role === "ADMIN";
  const existing = await prisma.flashCardDeck.findFirst({
    where: isAdmin ? { id: params.id } : { id: params.id, createdById: session.user.id },
    select: { id: true },
  });
  if (!existing) {
    return NextResponse.json({ error: "Flash card deck not found." }, { status: 404 });
  }

  const moved = await moveTutorFlashCardToTrash(params.id, session.user.id);
  if (!moved) return NextResponse.json({ error: "Flash card deck not found." }, { status: 404 });
  return NextResponse.json({ success: true, trashed: true });
}
