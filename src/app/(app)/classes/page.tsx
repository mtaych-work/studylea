// Change history
// - 2026-12-23: Counted only published lessons on student module cards so draft lessons are not exposed.
// - 2026-12-17: Changed the student classes page into a module directory whose cards link to each module's detail page instead of expanding lessons and quizzes inline.
// - 2026-12-17: Classroom quiz list only shows published quizzes and passes the admin-configured time limit to the quiz player.
// - 2026-12-17: Added student class page showing lessons and quizzes assigned to the student's active classrooms.

import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { redirect } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, ArrowRight, School } from "lucide-react";
import prisma from "@/lib/prisma";
import ThemeToggle from "@/components/ThemeToggle";

/**
 * Lists every active module (classroom) the signed-in student is registered in.
 * Each module card links to /classes/[id], where lessons, quizzes, and other resources are shown.
 */
export default async function ClassesPage() {
  const session = await getServerSession(authOptions);
  if (!session) redirect("/login");

  // Fetch active memberships only; blocked or removed members must not see the module.
  const memberships = await prisma.classroomMember.findMany({
    where: { userId: session.user.id, status: "ACTIVE" },
    include: {
      classroom: {
        include: {
          _count: {
            select: {
              lessons: { where: { lesson: { isPublished: true } } },
            },
          },
          // Only active, available, published quizzes are visible to students, so count those only.
          quizzes: {
            where: {
              isActive: true,
              AND: [
                { OR: [{ availableFrom: null }, { availableFrom: { lte: new Date() } }] },
                { OR: [{ availableUntil: null }, { availableUntil: { gte: new Date() } }] },
              ],
              quiz: { status: "PUBLISHED" },
            },
            select: { id: true },
          },
        },
      },
    },
    orderBy: { joinedAt: "desc" },
  });

  return (
    <main className="min-h-screen bg-[#f5f7f2] dark:bg-[#101a1a]">
      <header className="sticky top-0 z-20 border-b border-gray-200 bg-white/85 backdrop-blur-xl dark:border-white/10 dark:bg-[#172625]/90">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Link href="/dashboard" className="inline-flex items-center gap-2 text-sm font-semibold text-gray-600 hover:text-teal-700 dark:text-slate-300 dark:hover:text-teal-300">
            <ArrowLeft className="h-4 w-4" /> Dashboard
          </Link>
          <span className="font-bold text-gray-900 dark:text-white">My modules</span>
          <ThemeToggle />
        </div>
      </header>

      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        <div className="mb-6">
          <p className="inline-flex items-center gap-2 text-xs font-extrabold uppercase tracking-[.14em] text-teal-700 dark:text-aqua">
            <School className="h-4 w-4" /> Registered modules
          </p>
          <h1 className="mt-2 text-3xl font-black tracking-tight text-navy dark:text-white">My modules</h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">Select a module to see its lessons, quizzes, and resources.</p>
        </div>

        {memberships.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-600 dark:border-white/10 dark:bg-slate-800 dark:text-slate-300">
            You are not registered in any modules yet. Your tutor will add you to a module.
          </p>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            {memberships.map(({ classroom }) => {
              const lessonCount = classroom._count.lessons;
              const quizCount = classroom.quizzes.length;
              return (
                <Link
                  key={classroom.id}
                  href={`/classes/${classroom.id}`}
                  className="group flex min-h-40 flex-col justify-between rounded-2xl border border-emerald-400 bg-white p-5 shadow-sm transition hover:-translate-y-1 hover:border-teal-400 hover:shadow-lg dark:border-white/10 dark:bg-slate-800 dark:hover:border-teal-300/30 sm:p-6"
                >
                  <span className="block">
                    <span className="flex items-start justify-between gap-3">
                      <span className="min-w-0">
                        <span className="block text-xs font-extrabold uppercase tracking-[.12em] text-teal-700 dark:text-aqua">Module Code: {classroom.subject}</span>
                        <span className="mt-1 block text-xl font-black text-navy dark:text-white">{classroom.name}</span>
                      </span>
                      <ArrowRight className="h-4 w-4 shrink-0 text-slate-500 transition group-hover:translate-x-1 group-hover:text-teal-700 dark:text-slate-400 dark:group-hover:text-teal-300" />
                    </span>
                    {classroom.description && <span className="mt-2 block line-clamp-2 text-sm text-slate-600 dark:text-slate-300">{classroom.description}</span>}
                  </span>
                  <span className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm font-bold text-slate-600 dark:text-slate-400">
                    <span>{lessonCount} {lessonCount === 1 ? "lesson" : "lessons"}</span>
                    <span>{quizCount} {quizCount === 1 ? "quiz" : "quizzes"}</span>
                  </span>
                </Link>
              );
            })}
          </div>
        )}
      </div>
    </main>
  );
}
