import { notFound, redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import prisma from "@/lib/prisma";
import { ModuleShell } from "@/components/ModuleShell";
import QuizResultReport from "@/components/QuizResultReport";
import { getActiveStudentModule } from "@/lib/student-modules";
import type { QuizAttemptDetails } from "@/lib/quiz-types";

export const dynamic = "force-dynamic";

export default async function ModuleCustomQuizAttemptReportPage({
  params,
}: {
  params: { id: string; attemptId: string };
}) {
  const session = await getServerSession(authOptions);
  if (!session) redirect("/login");

  const classroom = await getActiveStudentModule(session.user.id, params.id);
  if (!classroom) notFound();

  const attempt = await prisma.studentCustomQuizAttempt.findFirst({
    where: {
      id: params.attemptId,
      userId: session.user.id,
      customQuiz: { classroomId: params.id },
    },
    select: {
      id: true,
      customQuizId: true,
      score: true,
      totalQuestions: true,
      details: true,
      completedAt: true,
      customQuiz: { select: { title: true } },
    },
  });

  if (!attempt) notFound();

  const details =
    attempt.details && typeof attempt.details === "object"
      ? (attempt.details as unknown as QuizAttemptDetails)
      : null;

  return (
    <ModuleShell classroom={classroom} active="activity">
      <QuizResultReport
        classroomId={classroom.id}
        quizId={`custom/${attempt.customQuizId}`}
        quizTitle={attempt.customQuiz.title}
        score={attempt.score}
        totalQuestions={attempt.totalQuestions}
        completedAt={attempt.completedAt}
        details={details}
      />
    </ModuleShell>
  );
}
