import { notFound, redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import prisma from "@/lib/prisma";
import { ModuleShell } from "@/components/ModuleShell";
import StudentQuizExperience from "@/components/StudentQuizExperience";
import { resolveQuizQuestionPool } from "@/lib/quiz-serialization";
import type { QuestionFormat } from "@/lib/quiz-types";

export const dynamic = "force-dynamic";

export default async function StudentQuizRunnerPage({
  params,
}: {
  params: { id: string; quizId: string };
}) {
  const session = await getServerSession(authOptions);
  if (!session) redirect("/login");

  const now = new Date();
  const membership = await prisma.classroomMember.findFirst({
    where: { classroomId: params.id, userId: session.user.id, status: "ACTIVE" },
    include: {
      classroom: {
        include: {
          quizzes: {
            where: {
              quizId: params.quizId,
              isActive: true,
              AND: [
                { OR: [{ availableFrom: null }, { availableFrom: { lte: now } }] },
                { OR: [{ availableUntil: null }, { availableUntil: { gte: now } }] },
              ],
              quiz: { status: "PUBLISHED" },
            },
            include: {
              quiz: {
                select: {
                  id: true,
                  title: true,
                  description: true,
                  questions: true,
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
                  durationMinutes: true,
                  questionCount: true,
                },
              },
            },
          },
        },
      },
    },
  });

  if (!membership || membership.classroom.quizzes.length === 0) notFound();

  const { classroom } = membership;
  const { quiz } = classroom.quizzes[0];
  const pool = resolveQuizQuestionPool(quiz).filter((q) => q.isActive !== false);
  const topics = Array.from(new Set(pool.map((q) => q.topic.trim() || "General"))).sort((a, b) => a.localeCompare(b));
  const formats = Array.from(new Set(pool.map((q) => q.type))) as QuestionFormat[];

  return (
    <ModuleShell classroom={classroom} active="quizzes">
      <StudentQuizExperience
        classroomId={classroom.id}
        classroomName={classroom.name}
        quizId={quiz.id}
        title={quiz.title}
        description={quiz.description}
        poolSize={pool.length}
        questionCount={quiz.questionCount}
        durationMinutes={quiz.durationMinutes}
        topics={topics}
        formats={formats}
      />
    </ModuleShell>
  );
}
