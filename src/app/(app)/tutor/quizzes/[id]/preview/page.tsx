// Change history
// - 2026-12-23: Added full-page student preview route for quizzes.

import { notFound, redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import prisma from "@/lib/prisma";
import { normalizeTopicCounts } from "@/lib/quiz-types";
import { resolveQuizQuestionPool } from "@/lib/quiz-serialization";
import TutorQuizPreviewShell from "@/components/tutor/TutorQuizPreviewShell";

export const dynamic = "force-dynamic";

export default async function TutorQuizPreviewRoute({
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

  const quiz = await prisma.quiz.findFirst({
    where: isAdmin ? { id } : { id, createdById: session.user.id },
    select: {
      id: true,
      title: true,
      description: true,
      questions: true,
      durationMinutes: true,
      questionCount: true,
      topicCounts: true,
      questionBanks: {
        include: {
          questionBank: {
            select: {
              questions: true,
              questionItems: { orderBy: { sortOrder: "asc" } },
            },
          },
        },
      },
    },
  });

  if (!quiz) notFound();

  const fromEditor = query.from === "edit";

  return (
    <TutorQuizPreviewShell
      kind="quiz"
      previewId={quiz.id}
      fallback={{
        title: quiz.title,
        description: quiz.description ?? "",
        questions: resolveQuizQuestionPool(quiz),
        durationMinutes: quiz.durationMinutes,
        questionCount: quiz.questionCount,
        topicCounts: normalizeTopicCounts(quiz.topicCounts),
      }}
      backHref={fromEditor ? `/tutor/quizzes/${quiz.id}/edit` : "/tutor/quizzes?section=quizzes"}
      backLabel={fromEditor ? "Back to Edit Quiz" : "Back to Quizzes"}
      editHref={`/tutor/quizzes/${quiz.id}/edit`}
      editLabel="Edit Quiz"
    />
  );
}
