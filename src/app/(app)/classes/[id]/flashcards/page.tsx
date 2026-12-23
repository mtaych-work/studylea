// Change history
// - 2026-12-23: Passed tutor-configured cards-per-run and run time-limit settings to the classroom flash card player.
import { getServerSession } from "next-auth";
import { notFound, redirect } from "next/navigation";
import { authOptions } from "@/lib/auth";
import prisma from "@/lib/prisma";
import { ModuleShell } from "@/components/ModuleShell";
import FlashCardPlayer, { type FlashCardDeckOption } from "@/components/FlashCardPlayer";
import CoinBadge from "@/components/CoinBadge";
import { parseBankQuestions } from "@/lib/quiz-serialization";
import { normalizeFlashCardTimeLimitMinutes } from "@/lib/flashcard-config";
import type { QuizQuestion } from "@/lib/quiz-types";

export const dynamic = "force-dynamic";
export const metadata = { title: "Flash Cards | Studylea" };

function parseAllowedTopics(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((t): t is string => typeof t === "string").map((t) => t.trim()).filter(Boolean);
}

export default async function ModuleFlashCardsPage({ params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions);
  if (!session) redirect("/login");

  const now = new Date();
  const membership = await prisma.classroomMember.findFirst({
    where: { classroomId: params.id, userId: session.user.id, status: "ACTIVE" },
    select: {
      classroom: {
        select: {
          id: true,
          name: true,
          subject: true,
          leaderboardFlashCardCoins: true,
          leaderboardFlashCardBatch: true,
        },
      },
    },
  });

  if (!membership) notFound();
  const { classroom } = membership;

  const assignments = await prisma.classroomFlashCard.findMany({
    where: {
      classroomId: classroom.id,
      isActive: true,
      AND: [
        { OR: [{ availableFrom: null }, { availableFrom: { lte: now } }] },
        { OR: [{ availableUntil: null }, { availableUntil: { gte: now } }] },
      ],
      flashCardDeck: { status: "PUBLISHED" },
    },
    orderBy: { assignedAt: "desc" },
    select: {
      flashCardDeck: {
        select: {
          id: true,
          title: true,
          description: true,
          topics: true,
          cardsPerRun: true,
          timeLimitMinutes: true,
          questionBanks: {
            include: {
              questionBank: {
                select: {
                  id: true,
                  questions: true,
                  questionItems: { orderBy: { sortOrder: "asc" } },
                },
              },
            },
          },
        },
      },
    },
  });

  if (assignments.length === 0) notFound();

  const decks: FlashCardDeckOption[] = assignments.map(({ flashCardDeck }) => {
    const allowedTopics = parseAllowedTopics(flashCardDeck.topics);
    const allowedLower = new Set(allowedTopics.map((t) => t.toLowerCase()));
    const seen = new Set<string>();
    const questions: QuizQuestion[] = [];

    for (const link of flashCardDeck.questionBanks) {
      for (const q of parseBankQuestions(link.questionBank)) {
        if (q.isActive === false) continue;
        if (seen.has(q.id)) continue;
        if (
          allowedLower.size > 0 &&
          !allowedLower.has((q.topic.trim() || "General").toLowerCase())
        ) {
          continue;
        }
        seen.add(q.id);
        questions.push(q);
      }
    }

    return {
      id: flashCardDeck.id,
      title: flashCardDeck.title,
      description: flashCardDeck.description ?? undefined,
      allowedTopics,
      cardsPerRun: flashCardDeck.cardsPerRun ?? null,
      timeLimitMinutes: normalizeFlashCardTimeLimitMinutes(flashCardDeck.timeLimitMinutes),
      questions,
    };
  });

  return (
    <ModuleShell classroom={{ ...classroom, flashCardsEnabled: true }} active="flashcards">
      <div className="mb-6">
        <div className="flex flex-wrap items-center gap-2.5">
          <h1 className="text-3xl font-black tracking-tight text-navy dark:text-white">Flash Cards</h1>
          <CoinBadge
            title="Earn Coins in Flash Cards"
            description={`Earn ${classroom.leaderboardFlashCardCoins} coin${classroom.leaderboardFlashCardCoins === 1 ? "" : "s"} for every ${classroom.leaderboardFlashCardBatch} unique flash card${classroom.leaderboardFlashCardBatch === 1 ? "" : "s"} you answer correctly per day.`}
          />
        </div>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
          Select a flash card deck configured by your tutor to practice and test your recall.
        </p>
      </div>
      <FlashCardPlayer decks={decks} classroomId={classroom.id} />
    </ModuleShell>
  );
}
