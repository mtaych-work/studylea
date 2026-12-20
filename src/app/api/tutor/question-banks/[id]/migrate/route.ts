import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getTutorSession } from "@/lib/tutor-classrooms";

type Context = { params: { id: string } };

export async function POST(request: Request, { params }: Context) {
  const session = await getTutorSession();
  if (!session) return NextResponse.json({ error: "Tutor access required." }, { status: 403 });

  const isAdmin = session.user.role === "ADMIN";
  try {
    const body = await request.json();
    const targetBankId = typeof body.targetBankId === "string" ? body.targetBankId.trim() : "";
    const mode: "move" | "copy" = body.mode === "copy" ? "copy" : "move";
    const questionIds: string[] = Array.isArray(body.questionIds)
      ? Array.from(
          new Set(
            body.questionIds.filter(
              (id: unknown): id is string => typeof id === "string" && id.trim().length > 0,
            ),
          ),
        )
      : [];

    if (!targetBankId) {
      return NextResponse.json({ error: "Please select a destination question bank." }, { status: 400 });
    }
    if (targetBankId === params.id) {
      return NextResponse.json({ error: "Destination question bank must be different from the current bank." }, { status: 400 });
    }
    if (questionIds.length === 0) {
      return NextResponse.json({ error: `Select at least one question to ${mode}.` }, { status: 400 });
    }

    const [sourceBank, targetBank] = await Promise.all([
      prisma.questionBank.findFirst({
        where: isAdmin ? { id: params.id } : { id: params.id, createdById: session.user.id },
        select: { id: true, name: true },
      }),
      prisma.questionBank.findFirst({
        where: isAdmin ? { id: targetBankId } : { id: targetBankId, createdById: session.user.id },
        select: {
          id: true,
          name: true,
          moduleCode: true,
          questionItems: {
            select: { sortOrder: true },
            orderBy: { sortOrder: "desc" },
            take: 1,
          },
        },
      }),
    ]);

    if (!sourceBank) {
      return NextResponse.json({ error: "Source question bank not found." }, { status: 404 });
    }
    if (!targetBank) {
      return NextResponse.json({ error: "Destination question bank not found." }, { status: 404 });
    }

    const questionsToTransfer = await prisma.question.findMany({
      where: {
        questionBankId: sourceBank.id,
        id: { in: questionIds },
      },
      orderBy: { sortOrder: "asc" },
    });

    if (questionsToTransfer.length === 0) {
      return NextResponse.json(
        { error: `No saved questions matched your selection. Save any new questions first before ${mode === "copy" ? "copying" : "migrating"}.` },
        { status: 400 },
      );
    }

    const startOrder = (targetBank.questionItems[0]?.sortOrder ?? -1) + 1;

    if (mode === "copy") {
      await prisma.$transaction(
        questionsToTransfer.map((q, idx) =>
          prisma.question.create({
            data: {
              questionBankId: targetBank.id,
              type: q.type,
              topic: q.topic,
              isActive: q.isActive,
              status: q.status,
              prompt: q.prompt,
              options: q.options ?? undefined,
              correctAnswer: q.correctAnswer,
              correctAnswers: q.correctAnswers ?? undefined,
              blanks: q.blanks ?? undefined,
              pairs: q.pairs ?? undefined,
              expectedAnswer: q.expectedAnswer,
              acceptedKeywords: q.acceptedKeywords ?? undefined,
              code: q.code,
              language: q.language,
              diagramSvg: q.diagramSvg,
              diagramCaption: q.diagramCaption,
              explanation: q.explanation,
              sortOrder: startOrder + idx,
            },
          }),
        ),
      );

      return NextResponse.json({
        mode: "copy",
        copiedCount: questionsToTransfer.length,
        targetBank: {
          id: targetBank.id,
          name: targetBank.name,
          moduleCode: targetBank.moduleCode,
        },
      });
    }

    await prisma.$transaction(
      questionsToTransfer.map((q, idx) =>
        prisma.question.update({
          where: { id: q.id },
          data: {
            questionBankId: targetBank.id,
            sortOrder: startOrder + idx,
          },
        }),
      ),
    );

    return NextResponse.json({
      mode: "move",
      movedCount: questionsToTransfer.length,
      movedIds: questionsToTransfer.map((q) => q.id),
      targetBank: {
        id: targetBank.id,
        name: targetBank.name,
        moduleCode: targetBank.moduleCode,
      },
    });
  } catch (err) {
    console.error("Migrate questions error:", err);
    return NextResponse.json({ error: "Could not migrate questions." }, { status: 500 });
  }
}
