// Change history
// - 2026-12-23: Scoped flash cards by role: students only see active-classroom assignments, tutors only see decks they created, and admins keep global access.
// - 2026-12-23: Passed tutor-configured cards-per-run and run time-limit settings to the flash card player.

import Link from "next/link";
import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { ArrowLeft, Layers, School } from "lucide-react";
import { authOptions } from "@/lib/auth";
import prisma from "@/lib/prisma";
import ThemeToggle from "@/components/ThemeToggle";
import FlashCardPlayer, { type FlashCardDeckOption } from "@/components/FlashCardPlayer";
import { parseBankQuestions } from "@/lib/quiz-serialization";
import { isAdminRole, normalizeRole } from "@/lib/tutor-classrooms";
import { normalizeFlashCardTimeLimitMinutes } from "@/lib/flashcard-config";
import type { QuizQuestion } from "@/lib/quiz-types";

export const dynamic = "force-dynamic";
export const metadata = { title: "Flash Cards | Studylea" };

type FlashCardDeckSource = {
  id: string;
  title: string;
  description: string | null;
  topics: unknown;
  cardsPerRun: number | null;
  timeLimitMinutes: number;
  questionBanks: { questionBank: Parameters<typeof parseBankQuestions>[0] }[];
};

const deckContentSelect = {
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
          questionItems: { orderBy: { sortOrder: "asc" as const } },
        },
      },
    },
  },
} as const;

function parseAllowedTopics(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((t): t is string => typeof t === "string").map((t) => t.trim()).filter(Boolean);
}

function buildDeckOption(deck: FlashCardDeckSource): FlashCardDeckOption {
  const allowedTopics = parseAllowedTopics(deck.topics);
  const allowedLower = new Set(allowedTopics.map((t) => t.toLowerCase()));
  const seen = new Set<string>();
  const questions: QuizQuestion[] = [];
  for (const link of deck.questionBanks) {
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
    id: deck.id,
    title: deck.title,
    description: deck.description ?? undefined,
    allowedTopics,
    cardsPerRun: deck.cardsPerRun ?? null,
    timeLimitMinutes: normalizeFlashCardTimeLimitMinutes(deck.timeLimitMinutes),
    questions,
  };
}

export default async function AllFlashCardsPage() {
  const session = await getServerSession(authOptions);
  if (!session) redirect("/login");

  const role = normalizeRole(session.user.role);
  const isStudent = role === "STUDENT";
  const isAdmin = isAdminRole(role);
  const now = new Date();

  const deckMap = new Map<string, FlashCardDeckOption>();
  let classroomSummaries: { id: string; name: string; subject: string; deckCount: number }[] = [];

  if (isStudent) {
    const memberships = await prisma.classroomMember.findMany({
      where: {
        userId: session.user.id,
        status: "ACTIVE",
      },
      select: {
        classroom: {
          select: {
            id: true,
            name: true,
            subject: true,
            flashCards: {
              where: {
                isActive: true,
                AND: [
                  { OR: [{ availableFrom: null }, { availableFrom: { lte: now } }] },
                  { OR: [{ availableUntil: null }, { availableUntil: { gte: now } }] },
                ],
                flashCardDeck: { status: "PUBLISHED" },
              },
              orderBy: { assignedAt: "desc" },
              select: {
                flashCardDeck: { select: deckContentSelect },
              },
            },
          },
        },
      },
      orderBy: { joinedAt: "desc" },
    });

    classroomSummaries = memberships
      .filter(({ classroom }) => classroom.flashCards.length > 0)
      .map(({ classroom }) => {
        for (const { flashCardDeck } of classroom.flashCards) {
          if (deckMap.has(flashCardDeck.id)) continue;
          deckMap.set(flashCardDeck.id, buildDeckOption(flashCardDeck));
        }
        return {
          id: classroom.id,
          name: classroom.name,
          subject: classroom.subject,
          deckCount: classroom.flashCards.length,
        };
      });
  } else {
    const decks = await prisma.flashCardDeck.findMany({
      where: {
        status: "PUBLISHED",
        ...(isAdmin ? {} : { createdById: session.user.id }),
      },
      orderBy: { createdAt: "desc" },
      select: deckContentSelect,
    });
    for (const deck of decks) {
      deckMap.set(deck.id, buildDeckOption(deck));
    }
  }

  return (
    <main className="min-h-screen bg-[#f5f7f2] dark:bg-[#101a1a]">
      <header className="sticky top-0 z-20 border-b border-gray-200 bg-white/85 backdrop-blur-xl dark:border-white/10 dark:bg-[#172625]/90">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
          <Link
            href="/dashboard"
            className="inline-flex shrink-0 items-center gap-2 text-sm font-semibold text-gray-600 hover:text-teal-700 dark:text-slate-300 dark:hover:text-teal-300"
          >
            <ArrowLeft className="h-4 w-4" /> <span className="hidden sm:inline">Dashboard</span>
          </Link>
          <span className="min-w-0 truncate text-sm font-bold text-gray-900 dark:text-white sm:text-base">Flash Cards</span>
          <div className="shrink-0"><ThemeToggle /></div>
        </div>
      </header>

      <div className="mx-auto max-w-6xl space-y-8 px-4 py-8 sm:px-6">
        <div>
          <h1 className="flex items-center gap-2 text-3xl font-black tracking-tight text-navy dark:text-white">
            <Layers className="h-7 w-7 text-teal-700 dark:text-teal-300" /> All Available Flash Cards
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
            {isStudent
              ? "Practice across every classroom with published flash cards, or open a specific classroom below."
              : "Practice with the published flash card decks available to your account."}
          </p>
        </div>

        {classroomSummaries.length > 0 && (
          <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {classroomSummaries.map((cls) => (
              <Link
                key={cls.id}
                href={`/classes/${cls.id}/flashcards`}
                className="group flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition hover:-translate-y-0.5 hover:border-teal-400 hover:shadow-md dark:border-white/10 dark:bg-slate-800 dark:hover:border-teal-300/40"
              >
                <div className="min-w-0">
                  <p className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-teal-700 dark:text-teal-300">
                    <School className="h-3.5 w-3.5" /> {cls.subject || "Classroom"}
                  </p>
                  <p className="mt-0.5 truncate text-base font-black text-navy dark:text-white">
                    {cls.name}
                  </p>
                  <p className="mt-0.5 text-xs font-semibold text-slate-500 dark:text-slate-400">
                    {cls.deckCount} {cls.deckCount === 1 ? "deck" : "decks"} available
                  </p>
                </div>
                <span aria-hidden="true" className="text-slate-400 transition group-hover:translate-x-1 group-hover:text-teal-600 dark:group-hover:text-teal-300">
                  →
                </span>
              </Link>
            ))}
          </section>
        )}

        <FlashCardPlayer decks={Array.from(deckMap.values())} />
      </div>
    </main>
  );
}
