// Change history
// - 2026-12-23: Added a full-page student preview route for flash card decks.

import { notFound, redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import prisma from "@/lib/prisma";
import { parseBankQuestions } from "@/lib/quiz-serialization";
import type { QuizQuestion } from "@/lib/quiz-types";
import { normalizeFlashCardTimeLimitMinutes } from "@/lib/flashcard-config";
import TutorFlashCardPreviewShell from "@/components/tutor/TutorFlashCardPreviewShell";

export const dynamic = "force-dynamic";

function parseAllowedTopics(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((topic): topic is string => typeof topic === "string")
    .map((topic) => topic.trim())
    .filter(Boolean);
}

export default async function TutorFlashCardPreviewRoute({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams?: Promise<{ from?: string }>;
}) {
  const session = await getServerSession(authOptions);
  if (!session) redirect("/login");
  const role = session.user?.role?.toUpperCase();
  if (role !== "TUTOR" && role !== "ADMIN") redirect("/dashboard");

  const { id } = await params;
  const query = searchParams ? await searchParams : {};
  const isAdmin = role === "ADMIN";

  const deck = await prisma.flashCardDeck.findFirst({
    where: isAdmin ? { id } : { id, createdById: session.user.id },
    select: {
      id: true,
      title: true,
      description: true,
      topics: true,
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
  });

  if (!deck) notFound();

  const allowedTopics = parseAllowedTopics(deck.topics);
  const allowedLower = new Set(allowedTopics.map((topic) => topic.toLowerCase()));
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

  const fromEditor = query.from === "edit";

  return (
    <TutorFlashCardPreviewShell
      previewId={deck.id}
      fallback={{
        title: deck.title,
        description: deck.description ?? null,
        allowedTopics,
        timeLimitMinutes: normalizeFlashCardTimeLimitMinutes(deck.timeLimitMinutes),
        questions,
      }}
      backHref={fromEditor ? `/tutor/flashcards/${deck.id}/edit` : "/tutor/quizzes?section=flashcards"}
      backLabel={fromEditor ? "Back to Edit Flash Card" : "Back to Flash Cards"}
      editHref={`/tutor/flashcards/${deck.id}/edit`}
      editLabel="Edit Flash Card"
    />
  );
}
