import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { moveTutorFlashCardToTrash } from "@/lib/tutor-trash";
import { getTutorSession } from "@/lib/tutor-classrooms";
import { parseBankQuestions } from "@/lib/quiz-serialization";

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

export async function PATCH(request: Request, { params }: Context) {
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

  try {
    const body = await request.json();
    const data: {
      title?: string;
      description?: string | null;
      status?: string;
      topics?: string[];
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
    if (body.topics !== undefined) {
      data.topics = parseTopics(body.topics);
    }

    const questionBankIds: string[] | undefined = Array.isArray(body.questionBankIds)
      ? Array.from(new Set(body.questionBankIds.filter((id: unknown): id is string => typeof id === "string" && id.trim().length > 0)))
      : undefined;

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
