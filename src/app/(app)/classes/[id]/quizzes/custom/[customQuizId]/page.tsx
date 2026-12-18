import { notFound, redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import prisma from "@/lib/prisma";
import { ModuleShell } from "@/components/ModuleShell";
import StudentQuizExperience from "@/components/StudentQuizExperience";
import { parseBankQuestions, parseStoredQuestions } from "@/lib/quiz-serialization";
import type { QuestionFormat } from "@/lib/quiz-types";

export const dynamic = "force-dynamic";

export default async function StudentCustomQuizRunnerPage({
  params,
}: {
  params: { id: string; customQuizId: string };
}) {
  const session = await getServerSession(authOptions);
  if (!session) redirect("/login");

  const membership = await prisma.classroomMember.findFirst({
    where: { classroomId: params.id, userId: session.user.id, status: "ACTIVE" },
    include: {
      classroom: true,
    },
  });
  if (!membership) notFound();

  const customQuiz = await prisma.studentCustomQuiz.findFirst({
    where: {
      id: params.customQuizId,
      classroomId: params.id,
      userId: session.user.id,
    },
  });
  if (!customQuiz) notFound();

  let pool = parseStoredQuestions(customQuiz.questions).filter((q) => q.isActive !== false);
  if (customQuiz.questionBankId) {
    const bank = await prisma.questionBank.findUnique({
      where: { id: customQuiz.questionBankId },
      select: {
        questions: true,
        questionItems: { orderBy: { sortOrder: "asc" } },
      },
    });
    if (bank) {
      const active = parseBankQuestions(bank).filter((q) => q.isActive !== false);
      const topicSet = new Set(
        (Array.isArray(customQuiz.topics) ? (customQuiz.topics as string[]) : [])
          .map((t) => String(t).trim().toLowerCase())
          .filter(Boolean),
      );
      pool = topicSet.size > 0
        ? active.filter((q) => topicSet.has((q.topic || "General").trim().toLowerCase()))
        : active;
    }
  }
  const topics = Array.isArray(customQuiz.topics)
    ? (customQuiz.topics as string[])
    : Array.from(new Set(pool.map((q) => q.topic || "General")));
  const formats = Array.from(new Set(pool.map((q) => q.type))) as QuestionFormat[];

  return (
    <ModuleShell classroom={membership.classroom} active="quizzes">
      <StudentQuizExperience
        classroomId={membership.classroom.id}
        classroomName={membership.classroom.name}
        quizId={customQuiz.id}
        title={customQuiz.title}
        description="Custom practice quiz"
        poolSize={pool.length}
        questionCount={customQuiz.questionCount}
        durationMinutes={customQuiz.durationMinutes}
        topics={topics}
        formats={formats}
        attemptEndpoint={`/api/classes/${membership.classroom.id}/custom-quizzes/${customQuiz.id}/attempt`}
        reportPathPrefix={`/classes/${membership.classroom.id}/activity/custom-quizzes`}
      />
    </ModuleShell>
  );
}
