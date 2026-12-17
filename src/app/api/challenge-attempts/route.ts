import { getActiveSession } from "@/lib/account-access";
import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { parseOptions } from "@/lib/brain-breaks";

export async function POST(req: Request) {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const { brainBreakId, selectedIndex } = await req.json();
    if (typeof brainBreakId !== "string" || !brainBreakId || !Number.isInteger(selectedIndex)) {
      return NextResponse.json({ error: "Challenge id and selected option are required" }, { status: 400 });
    }
    const challenge = await prisma.brainBreak.findUnique({
      where: { id: brainBreakId },
      select: { id: true, options: true, correctAnswer: true },
    });
    if (!challenge) return NextResponse.json({ error: "Challenge not found" }, { status: 404 });
    if (selectedIndex < 0 || selectedIndex >= parseOptions(challenge.options).length) {
      return NextResponse.json({ error: "Selected option is not valid" }, { status: 400 });
    }

    const attempt = await prisma.challengeAttempt.create({
      data: {
        userId: session.user.id,
        brainBreakId: challenge.id,
        selectedIndex,
        correct: selectedIndex === challenge.correctAnswer,
      },
    });
    return NextResponse.json({ attempt: { id: attempt.id, correct: attempt.correct } });
  } catch (error) {
    console.error("Save challenge attempt error:", error);
    return NextResponse.json({ error: "Could not save challenge result" }, { status: 500 });
  }
}
