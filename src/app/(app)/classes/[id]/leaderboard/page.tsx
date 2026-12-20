import { getServerSession } from "next-auth";
import { notFound, redirect } from "next/navigation";
import { authOptions } from "@/lib/auth";
import prisma from "@/lib/prisma";
import { ModuleShell } from "@/components/ModuleShell";
import LeaderboardView from "@/components/LeaderboardView";

export const dynamic = "force-dynamic";
export const metadata = { title: "Leaderboard | Studylea" };

export default async function StudentLeaderboardPage({ params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions);
  if (!session) redirect("/login");

  const membership = await prisma.classroomMember.findFirst({
    where: { classroomId: params.id, userId: session.user.id, status: "ACTIVE" },
    select: {
      classroom: {
        select: { id: true, name: true, subject: true },
      },
    },
  });
  if (!membership) notFound();

  const now = new Date();
  const activeFlashCardCount = await prisma.classroomFlashCard.count({
    where: {
      classroomId: membership.classroom.id,
      isActive: true,
      AND: [
        { OR: [{ availableFrom: null }, { availableFrom: { lte: now } }] },
        { OR: [{ availableUntil: null }, { availableUntil: { gte: now } }] },
      ],
      flashCardDeck: { status: "PUBLISHED" },
    },
  });

  return (
    <ModuleShell
      classroom={{ ...membership.classroom, flashCardsEnabled: activeFlashCardCount > 0 }}
      active="leaderboard"
    >
      <div className="mb-6">
        <h1 className="text-3xl font-black tracking-tight text-navy dark:text-white">Leaderboard</h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
          Earn coins from flash cards and DIY quizzes, and boost your score with tutor-assigned quizzes.
        </p>
      </div>
      <LeaderboardView classroomId={membership.classroom.id} />
    </ModuleShell>
  );
}
