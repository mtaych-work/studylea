import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getTutorSession } from "@/lib/tutor-classrooms";
import { normalizeQuizQuestion, type QuizQuestion } from "@/lib/quiz-types";

type Context = { params: { id: string } };

export async function PATCH(request: Request, { params }: Context) {
  const session = await getTutorSession();
  if (!session) return NextResponse.json({ error: "Tutor access required." }, { status: 403 });

  const draft = await prisma.questionGenerationDraft.findFirst({
    where: { id: params.id, createdById: session.user.id },
  });
  if (!draft) return NextResponse.json({ error: "Draft not found." }, { status: 404 });

  try {
    const body = await request.json();
    const rawItems: unknown[] = Array.isArray(body.reviewItems) ? body.reviewItems : [];
    const cleaned = rawItems
      .map((q, idx) => normalizeQuizQuestion(q, idx))
      .filter((q): q is QuizQuestion => Boolean(q));

    const nextStatus =
      cleaned.length === 0 && draft.status === "READY_FOR_REVIEW"
        ? "COMPLETED"
        : draft.status;

    const updated = await prisma.questionGenerationDraft.update({
      where: { id: draft.id },
      data: {
        reviewItems: cleaned,
        status: nextStatus,
        ...(typeof body.questionBankId === "string" && body.questionBankId ? { questionBankId: body.questionBankId } : {}),
      },
    });

    return NextResponse.json({ draft: { id: updated.id, status: updated.status, remaining: cleaned.length } });
  } catch (error) {
    console.error("Update question generation draft error:", error);
    return NextResponse.json({ error: "Could not update review queue." }, { status: 500 });
  }
}

export async function DELETE(_request: Request, { params }: Context) {
  const session = await getTutorSession();
  if (!session) return NextResponse.json({ error: "Tutor access required." }, { status: 403 });

  await prisma.questionGenerationDraft.deleteMany({
    where: { id: params.id, createdById: session.user.id },
  });

  return NextResponse.json({ success: true });
}
