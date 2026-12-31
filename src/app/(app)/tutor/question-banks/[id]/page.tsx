import { notFound, redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import prisma from "@/lib/prisma";
import { parseBankQuestions } from "@/lib/quiz-serialization";
import QuestionBankDetailManager from "@/components/tutor/QuestionBankDetailManager";

export const dynamic = "force-dynamic";

export default async function TutorQuestionBankDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await getServerSession(authOptions);
  if (!session) redirect("/login");
  const role = session.user?.role?.toUpperCase();
  if (role !== "TUTOR" && role !== "ADMIN") redirect("/dashboard");

  const { id } = await params;
  const isAdmin = role === "ADMIN";

  const [bank, classrooms, allBanks] = await Promise.all([
    prisma.questionBank.findFirst({
      where: isAdmin ? { id } : { id, createdById: session.user.id },
      select: {
        id: true,
        name: true,
        moduleCode: true,
        description: true,
        status: true,
        questions: true,
        questionItems: { orderBy: { sortOrder: "asc" } },
        quizzes: { select: { quiz: { select: { title: true } } } },
        flashCards: { select: { flashCardDeck: { select: { title: true } } } },
        classrooms: {
          orderBy: { assignedAt: "desc" },
          select: {
            id: true,
            classroomId: true,
            isActive: true,
            assignedAt: true,
            classroom: { select: { id: true, name: true, subject: true } },
          },
        },
      },
    }),
    prisma.classroom.findMany({
      where: isAdmin ? {} : { createdById: session.user.id },
      select: { id: true, name: true, subject: true },
      orderBy: { createdAt: "desc" },
    }),
    prisma.questionBank.findMany({
      where: isAdmin ? {} : { createdById: session.user.id },
      select: { id: true, name: true, moduleCode: true },
      orderBy: [{ moduleCode: "asc" }, { name: "asc" }],
    }),
  ]);

  if (!bank) notFound();

  const moduleCodes = Array.from(
    new Set([
      ...classrooms.map((c) => c.subject?.trim()).filter(Boolean),
      ...allBanks.map((b) => b.moduleCode?.trim()).filter(Boolean),
    ] as string[]),
  ).sort((a, b) => a.localeCompare(b));

  const otherBanks = allBanks.filter((b) => b.id !== bank.id);

  return (
    <QuestionBankDetailManager
      initialBank={{
        id: bank.id,
        name: bank.name,
        moduleCode: bank.moduleCode,
        description: bank.description ?? "",
        status: bank.status === "DRAFT" ? "DRAFT" : "PUBLISHED",
        questions: parseBankQuestions(bank),
      }}
      linkedItemTitles={[
        ...bank.quizzes.map((q) => q.quiz.title),
        ...bank.flashCards.map((f) => f.flashCardDeck.title),
      ]}
      moduleCodes={moduleCodes}
      otherBanks={otherBanks}
      allClassrooms={classrooms}
      initialClassroomAssignments={bank.classrooms.map((c) => ({
        id: c.id,
        classroomId: c.classroomId,
        isActive: c.isActive,
        classroom: c.classroom,
      }))}
    />
  );
}
