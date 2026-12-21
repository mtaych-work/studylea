// Change history
// - 2026-12-17: Created module-scoped Explore lessons page replicating the student learning feed inside one module.

import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { Sparkles } from "lucide-react";
import prisma from "@/lib/prisma";
import LessonCard from "@/components/LessonCard";
import LessonExplorer from "@/components/LessonExplorer";
import { ModuleShell } from "@/components/ModuleShell";
import { getActiveStudentModule, getModuleLessonCards, moduleLessonsWhere } from "@/lib/student-modules";

/**
 * Module-scoped Explore lessons space.
 * Shows recommendations and searchable lesson cards for lessons assigned to this module only.
 */
export default async function ModuleLearnPage({ params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions);
  if (!session) redirect("/login");

  const classroom = await getActiveStudentModule(session.user.id, params.id);
  if (!classroom) notFound();

  const [moduleLessons, user, completedProgress] = await Promise.all([
    getModuleLessonCards(params.id),
    prisma.user.findUnique({ where: { id: session.user.id }, select: { interests: true, recommendationMode: true } }),
    prisma.progress.findMany({
      where: { userId: session.user.id, completed: true, lesson: moduleLessonsWhere(params.id) },
      select: { lessonId: true },
    }),
  ]);

  let interests: string[] = [];
  try {
    const parsed: unknown = JSON.parse(user?.interests ?? "[]");
    if (Array.isArray(parsed)) interests = parsed.filter((item): item is string => typeof item === "string");
  } catch {
    interests = [];
  }
  const completedIds = new Set(completedProgress.map((item) => item.lessonId));
  const randomMode = user?.recommendationMode === "RANDOM";
  const preferred = moduleLessons.filter((lesson) => randomMode || !interests.length || interests.includes(lesson.categoryId));
  const pool = preferred.length ? preferred : moduleLessons;
  const unfinished = pool.filter((lesson) => !completedIds.has(lesson.id));
  const recommendations = [...(unfinished.length ? unfinished : pool)];
  for (let index = recommendations.length - 1; index > 0; index--) {
    const swapIndex = Math.floor(Math.random() * (index + 1));
    [recommendations[index], recommendations[swapIndex]] = [recommendations[swapIndex], recommendations[index]];
  }
  const featured = recommendations.slice(0, 3);
  const explorerLessons = moduleLessons.map(({ categoryId: _categoryId, order: _order, ...lesson }) => lesson);

  return (
    <ModuleShell classroom={classroom} active="learn">
      <section className="mb-8 rounded-3xl border border-teal-400 bg-gradient-to-br from-teal-100 via-white to-cyan-100 p-6 dark:border-teal-300/15 dark:from-[#153d37] dark:via-slate-800 dark:to-[#153444] sm:p-8">
        <p className="inline-flex items-center gap-2 text-sm font-extrabold uppercase tracking-[.16em] text-teal-900 dark:text-teal-300">
          <Sparkles className="h-4 w-4" /> {classroom.name}
        </p>
        <h1 className="mt-2 text-3xl font-black tracking-tight text-gray-900 dark:text-white">
          {randomMode ? "A little surprise from this module" : "Explore lessons in this module"}
        </h1>
        <p className="mt-2 text-sm text-gray-600 dark:text-slate-300">
          {randomMode
            ? "Explore lessons from every topic assigned to this module."
            : interests.length
              ? "Recommendations lean toward the topics you chose, limited to this module's lessons."
              : "Choose interests in your profile to tune these recommendations."}
        </p>
        <Link href="/profile" className="mt-4 inline-flex rounded-lg text-sm font-bold text-teal-900 underline underline-offset-4 dark:text-teal-200">
          Tune my feed
        </Link>
      </section>

      {moduleLessons.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-600 dark:border-white/10 dark:bg-slate-800 dark:text-slate-300">
          No lessons have been assigned to this module yet.
        </p>
      ) : (
        <>
          {featured.length > 0 && (
            <div className="mb-12 grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
              {featured.map((lesson) => (
                <LessonCard key={lesson.id} {...lesson} moduleId={classroom.id} userId={session.user.id} />
              ))}
            </div>
          )}
          <LessonExplorer lessons={explorerLessons} moduleId={classroom.id} userId={session.user.id} />
        </>
      )}
    </ModuleShell>
  );
}
