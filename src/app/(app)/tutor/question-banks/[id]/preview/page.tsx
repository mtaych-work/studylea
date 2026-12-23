// Change history
// - 2026-12-23: Added full-page student preview route for question banks.

import { notFound, redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import prisma from "@/lib/prisma";
import { parseBankQuestions } from "@/lib/quiz-serialization";
import TutorQuizPreviewShell from "@/components/tutor/TutorQuizPreviewShell";

export const dynamic = "force-dynamic";

export default async function TutorQuestionBankPreviewRoute({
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

  const bank = await prisma.questionBank.findFirst({
    where: isAdmin ? { id } : { id, createdById: session.user.id },
    select: {
      id: true,
      name: true,
      moduleCode: true,
      description: true,
      questions: true,
      questionItems: { orderBy: { sortOrder: "asc" } },
    },
  });

  if (!bank) notFound();

  const fromEditor = query.from === "edit";

  return (
    <TutorQuizPreviewShell
      kind="bank"
      previewId={bank.id}
      fallback={{
        title: `[${bank.moduleCode}] ${bank.name}`,
        description: bank.description ?? "",
        questions: parseBankQuestions(bank),
      }}
      backHref={fromEditor ? `/tutor/question-banks/${bank.id}` : "/tutor/quizzes?section=banks"}
      backLabel={fromEditor ? "Back to Question Bank" : "Back to Question Banks"}
      editHref={`/tutor/question-banks/${bank.id}`}
      editLabel="Edit Bank"
    />
  );
}
