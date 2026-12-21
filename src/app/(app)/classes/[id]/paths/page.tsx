// Change history
// - 2026-12-17: Created module-scoped Learning path page grouping this module's assigned lessons by topic.

import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { Route } from "lucide-react";
import prisma from "@/lib/prisma";
import { colorHex } from "@/lib/presentation";
import { coverColorHex, parseCoverPreset } from "@/lib/lesson-cover";
import { ModuleShell } from "@/components/ModuleShell";
import { getActiveStudentModule, moduleLessonsWhere } from "@/lib/student-modules";

/**
 * Module-scoped Learning path space.
 * Groups published lessons assigned to this module by category and shows per-topic progress.
 */
export default async function ModulePathsPage({ params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions);
  if (!session) redirect("/login");

  const classroom = await getActiveStudentModule(session.user.id, params.id);
  if (!classroom) notFound();

  const [categories, completed] = await Promise.all([
    prisma.category.findMany({
      where: { lessons: { some: moduleLessonsWhere(params.id) } },
      orderBy: { order: "asc" },
      include: {
        lessons: {
          where: moduleLessonsWhere(params.id),
          orderBy: [{ order: "asc" }, { createdAt: "asc" }],
          select: { id: true, urlKey: true, title: true, coverImageUrl: true },
        },
      },
    }),
    prisma.progress.findMany({
      where: { userId: session.user.id, completed: true, lesson: moduleLessonsWhere(params.id) },
      select: { lessonId: true },
    }),
  ]);
  const completedIds = new Set(completed.map((item) => item.lessonId));
  const paths = categories.filter((category) => category.lessons.length > 0);

  return (
    <ModuleShell classroom={classroom} active="paths">
      <div className="mb-8">
        <p className="text-sm font-extrabold uppercase tracking-[.16em] text-teal-700 dark:text-teal-300">Learn step by step</p>
        <h1 className="mt-1 text-3xl font-black tracking-tight text-gray-900 dark:text-white">Learning path in {classroom.name}</h1>
        <p className="mt-2 text-sm text-gray-600 dark:text-slate-300">
          Each topic assigned to this module is arranged into lessons. Your place and progress update as you complete them.
        </p>
      </div>

      {paths.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-gray-300 bg-amber-200 p-10 text-center dark:border-white/15 dark:bg-white/5">
          <Route className="mx-auto h-8 w-8 text-teal-700 dark:text-teal-300" />
          <h2 className="mt-3 font-bold text-gray-900 dark:text-white">No paths yet</h2>
          <p className="mt-1 text-sm text-gray-700 dark:text-slate-400">
            Learning paths will appear when lessons are assigned and published for this module.
          </p>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {paths.map((category) => {
            const done = category.lessons.filter((lesson) => completedIds.has(lesson.id)).length;
            const percent = Math.round((done / category.lessons.length) * 100);
            const next = category.lessons.find((lesson) => !completedIds.has(lesson.id)) ?? category.lessons[0];
            const firstPreset = category.lessons
              .map((lesson) => parseCoverPreset(lesson.coverImageUrl))
              .find((preset) => preset && preset.color !== "auto");
            const color = firstPreset && firstPreset.color !== "auto" ? coverColorHex(firstPreset.color) : colorHex(category.color);
            return (
              <article
                key={category.id}
                className="overflow-hidden rounded-2xl border shadow-sm dark:border-white/10 dark:bg-slate-800"
                style={{ borderColor: `${color}55`, background: `linear-gradient(135deg, ${color}28, ${color}12)` }}
              >
                <div className="h-1.5" style={{ backgroundColor: color }} />
                <div className="p-5">
                  <p className="inline-flex items-center gap-1.5 text-sm font-bold uppercase tracking-wide text-gray-700 dark:text-slate-400">
                    <Route className="h-3.5 w-3.5" /> Topic path
                  </p>
                  <h2 className="mt-1 text-xl font-extrabold text-gray-900 dark:text-white">{category.name}</h2>
                  <div className="mt-5 flex items-center justify-between text-sm font-semibold text-gray-600 dark:text-slate-300">
                    <span>{done} of {category.lessons.length} lessons completed</span>
                    <span>{percent}%</span>
                  </div>
                  <div className="mt-2 h-2 overflow-hidden rounded-full bg-gray-100 dark:bg-white/10">
                    <div className="h-full rounded-full transition-all" style={{ width: `${percent}%`, backgroundColor: color }} />
                  </div>
                  <p className="mt-4 line-clamp-1 text-sm text-gray-600 dark:text-slate-300">
                    {percent === 100 ? "Path complete" : `Up next: ${next.title}`}
                  </p>
                  <Link
                    href={`/lessons/${next.urlKey}?path=${category.id}&module=${classroom.id}`}
                    className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold text-white transition hover:brightness-95"
                    style={{ backgroundColor: color }}
                  >
                    {percent === 100 ? "Revisit path" : done ? "Continue path" : "Start path"}
                    <span aria-hidden="true">→</span>
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </ModuleShell>
  );
}
