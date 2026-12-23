// Change history
// - 2026-12-23: Required the flash card deck to be actively assigned and published for the student's classroom before recording attempts.
import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getActiveSession } from "@/lib/account-access";
import { getUtcDayKey } from "@/lib/leaderboard";

export async function POST(request: Request) {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Login required." }, { status: 401 });

  try {
    const body = await request.json();
    const classroomId = typeof body.classroomId === "string" ? body.classroomId.trim() : "";
    const flashCardDeckId = typeof body.flashCardDeckId === "string" ? body.flashCardDeckId.trim() : "";
    const questionId = typeof body.questionId === "string" ? body.questionId.trim() : "";
    const isCorrect = body.isCorrect === true;

    if (!classroomId || !flashCardDeckId || !questionId) {
      return NextResponse.json(
        { error: "classroomId, flashCardDeckId, and questionId are required." },
        { status: 400 },
      );
    }

    // Verify active classroom membership
    const membership = await prisma.classroomMember.findFirst({
      where: { classroomId, userId: session.user.id, status: "ACTIVE" },
      select: {
        classroom: {
          select: {
            id: true,
            leaderboardFlashCardCoins: true,
            leaderboardFlashCardBatch: true,
          },
        },
      },
    });
    if (!membership) {
      return NextResponse.json({ error: "Not an active member of this classroom." }, { status: 403 });
    }

    // Verify the deck is published and currently assigned to this classroom.
    const now = new Date();
    const assignment = await prisma.classroomFlashCard.findFirst({
      where: {
        classroomId,
        flashCardDeckId,
        isActive: true,
        AND: [
          { OR: [{ availableFrom: null }, { availableFrom: { lte: now } }] },
          { OR: [{ availableUntil: null }, { availableUntil: { gte: now } }] },
        ],
        flashCardDeck: { status: "PUBLISHED" },
      },
      select: { id: true },
    });
    if (!assignment) {
      return NextResponse.json({ error: "Flash card deck is not available in this classroom." }, { status: 403 });
    }

    const dayKey = getUtcDayKey();
    const rewardCoins = Math.max(0, membership.classroom.leaderboardFlashCardCoins);
    const batchSize = Math.max(1, membership.classroom.leaderboardFlashCardBatch);

    // Check if this exact (deck, question) was already answered correctly today
    const alreadyCorrectToday = await prisma.flashCardAttempt.findFirst({
      where: {
        userId: session.user.id,
        classroomId,
        flashCardDeckId,
        questionId,
        dayKey,
        isCorrect: true,
      },
      select: { id: true },
    });

    await prisma.flashCardAttempt.create({
      data: {
        userId: session.user.id,
        classroomId,
        flashCardDeckId,
        questionId,
        isCorrect,
        dayKey,
      },
    });

    // Count unique correct (deck, question) pairs today
    const todayCorrectRows = await prisma.flashCardAttempt.findMany({
      where: {
        userId: session.user.id,
        classroomId,
        dayKey,
        isCorrect: true,
      },
      select: { flashCardDeckId: true, questionId: true },
    });
    const uniqueToday = new Set(todayCorrectRows.map((r) => `${r.flashCardDeckId}::${r.questionId}`)).size;

    let coinsEarned = 0;
    const newlyCounted = isCorrect && !alreadyCorrectToday;
    if (newlyCounted && rewardCoins > 0 && uniqueToday > 0 && uniqueToday % batchSize === 0) {
      coinsEarned = rewardCoins;
      await prisma.coinTransaction.create({
        data: {
          userId: session.user.id,
          classroomId,
          source: "FLASHCARD",
          coins: coinsEarned,
          note: `Completed ${batchSize} unique correct flash cards (${dayKey})`,
        },
      });
    }

    const coinTotal = await prisma.coinTransaction.aggregate({
      where: { userId: session.user.id, classroomId },
      _sum: { coins: true },
    });

    return NextResponse.json({
      coinsEarned,
      totalCoins: coinTotal._sum.coins ?? 0,
      uniqueCorrectToday: uniqueToday,
      batchSize,
      rewardCoins,
      progressInBatch: uniqueToday % batchSize,
      alreadyRewardedToday: Boolean(alreadyCorrectToday),
    });
  } catch (err) {
    console.error("Record flash card attempt error:", err);
    return NextResponse.json({ error: "Could not record flash card attempt." }, { status: 500 });
  }
}
