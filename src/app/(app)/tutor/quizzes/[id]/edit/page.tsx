import { notFound, redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import prisma from "@/lib/prisma";
import { normalizeTopicCounts } from "@/lib/quiz-types";
import { parseBankQuestions, parseStoredQuestions } from "@/lib/quiz-serialization";
import TutorQuizEditPage from "@/components/tutor/TutorQuizEditPage";

export default async function TutorQuizEditRoute({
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

  const [quiz, banks, classrooms] = await Promise.all([
    prisma.quiz.findFirst({
      where: isAdmin ? { id } : { id, createdById: session.user.id },
      include: {
        questionBanks: { select: { questionBankId: true } },
        classrooms: {
          select: {
            classroomId: true,
            isActive: true,
            availableFrom: true,
            availableUntil: true,
          },
        },
      },
    }),
    prisma.questionBank.findMany({
      where: isAdmin ? {} : { createdById: session.user.id },
      select: {
        id: true,
        name: true,
        moduleCode: true,
        status: true,
        questions: true,
        questionItems: { orderBy: { sortOrder: "asc" } },
      },
      orderBy: [{ moduleCode: "asc" }, { name: "asc" }],
    }),
    prisma.classroom.findMany({
      where: isAdmin ? {} : { createdById: session.user.id },
      select: { id: true, name: true, subject: true },
      orderBy: { createdAt: "desc" },
    }),
  ]);

  if (!quiz) notFound();

  const assignmentsMap: Record<string, { isActive: boolean; availableFrom: string; availableUntil: string }> = {};
  for (const a of quiz.classrooms) {
    assignmentsMap[a.classroomId] = {
      isActive: a.isActive,
      availableFrom: a.availableFrom ? a.availableFrom.toISOString() : "",
      availableUntil: a.availableUntil ? a.availableUntil.toISOString() : "",
    };
  }

  return (
    <TutorQuizEditPage
      initialQuiz={{
        id: quiz.id,
        title: quiz.title,
        description: quiz.description ?? "",
        durationMinutes: quiz.durationMinutes,
        questionCount: quiz.questionCount,
        topicCounts: normalizeTopicCounts(quiz.topicCounts),
        questionBankIds: quiz.questionBanks.map((b) => b.questionBankId),
        inlineQuestions: parseStoredQuestions(quiz.questions),
        classroomAssignments: assignmentsMap,
      }}
      banks={banks.map((b) => ({
        id: b.id,
        name: b.name,
        moduleCode: b.moduleCode,
        status: b.status === "DRAFT" ? "DRAFT" : "PUBLISHED",
        questions: parseBankQuestions(b),
      }))}
      classrooms={classrooms}
    />
  );
}
