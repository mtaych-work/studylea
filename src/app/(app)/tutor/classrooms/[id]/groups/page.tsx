import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { ArrowLeft, Users } from "lucide-react";
import { authOptions } from "@/lib/auth";
import prisma from "@/lib/prisma";
import ThemeToggle from "@/components/ThemeToggle";
import ChallengeGroupsView from "@/components/ChallengeGroupsView";

export const dynamic = "force-dynamic";
export const metadata = { title: "Manage Challenge Groups | Studylea" };

export default async function TutorChallengeGroupsPage({ params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions);
  if (!session) redirect("/login");
  const role = session.user?.role?.toUpperCase();
  if (role !== "TUTOR" && role !== "ADMIN") redirect("/dashboard");

  const isAdmin = role === "ADMIN";
  const classroom = await prisma.classroom.findFirst({
    where: isAdmin ? { id: params.id } : { id: params.id, createdById: session.user.id },
    select: { id: true, name: true, subject: true },
  });
  if (!classroom) notFound();

  return (
    <main className="min-h-screen bg-[#f5f7f2] dark:bg-[#101a1a]">
      <header className="sticky top-0 z-20 border-b border-gray-200 bg-white/85 backdrop-blur-xl dark:border-white/10 dark:bg-[#172625]/90">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
          <Link
            href="/tutor/settings"
            className="inline-flex shrink-0 items-center gap-2 text-sm font-semibold text-gray-600 hover:text-teal-700 dark:text-slate-300 dark:hover:text-teal-300"
          >
            <ArrowLeft className="h-4 w-4" /> <span className="hidden sm:inline">Tutor Settings</span>
          </Link>
          <span className="flex min-w-0 items-center gap-2 text-sm font-bold text-gray-900 dark:text-white sm:text-base">
            <Users className="h-4 w-4 shrink-0 text-teal-700 dark:text-teal-300" />
            <span className="truncate">{classroom.name}</span>
          </span>
          <div className="shrink-0"><ThemeToggle /></div>
        </div>
      </header>
      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        <section className="mb-6 rounded-3xl border border-teal-400 bg-gradient-to-br from-teal-100 via-white to-cyan-100 p-6 dark:border-teal-300/15 dark:from-[#153d37] dark:via-slate-800 dark:to-[#153444]">
          <p className="text-xs font-extrabold uppercase tracking-[.16em] text-teal-900 dark:text-teal-300">
            Tutor View · {classroom.subject || "Classroom"}
          </p>
          <h1 className="mt-1 break-words text-2xl font-black tracking-tight text-gray-900 dark:text-white sm:text-3xl">
            {classroom.name} Challenge Groups
          </h1>
          <p className="mt-1 text-sm text-gray-700 dark:text-slate-300">
            Create, edit, delete, or assign students to challenge groups (max 5 groups per classroom).
          </p>
        </section>
        <ChallengeGroupsView
          classroomId={classroom.id}
          leaderboardHref={`/tutor/classrooms/${classroom.id}/leaderboard`}
        />
      </div>
    </main>
  );
}
