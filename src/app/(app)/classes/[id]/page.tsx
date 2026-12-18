// Change history
// - 2026-12-17: Added module spaces (explore lessons, learning path, saved lessons, my activity, suggest a course) inside each student module overview and switched the page to the shared ModuleShell.
// - 2026-12-17: Created the student module detail page showing lessons, published quizzes, and a resources section for one registered module.

import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { ArrowRight, BookOpen, ClipboardList, FolderOpen, School } from "lucide-react";
import prisma from "@/lib/prisma";
import ClassroomQuizPlayer from "@/components/ClassroomQuizPlayer";
import StudentQuizGenerator from "@/components/StudentQuizGenerator";
import { ModuleShell, ModuleSpacesCards } from "@/components/ModuleShell";
import { moduleLessonsWhere } from "@/lib/student-modules";
import { resolveQuizQuestionPool } from "@/lib/quiz-serialization";

/**
 * Displays one module (classroom) for a registered student.
 * Access requires an ACTIVE classroom membership; blocked or removed students receive a 404.
 */
export default async function ModuleDetailPage({ params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions);
  if (!session) redirect("/login");

  // Verify active membership first, then load only published quizzes and assigned lessons.
  const membership = await prisma.classroomMember.findFirst({
    where: { classroomId: params.id, userId: session.user.id, status: "ACTIVE" },
    include: {
      classroom: {
        include: {
          lessons: {
            include: {
              lesson: {
                select: {
                  id: true,
                  urlKey: true,
                  title: true,
                  summary: true,
                  difficulty: true,
                  category: { select: { id: true, name: true } },
                },
              },
            },
            orderBy: { assignedAt: "desc" },
          },
          quizzes: {
            where: {
              isActive: true,
              AND: [
                { OR: [{ availableFrom: null }, { availableFrom: { lte: new Date() } }] },
                { OR: [{ availableUntil: null }, { availableUntil: { gte: new Date() } }] },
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
            orderBy: { assignedAt: "desc" },
          },
        },
      },
    },
  });

  if (!membership) notFound();
  const { classroom } = membership;
  const lessonCount = classroom.lessons.length;
  const quizCount = classroom.quizzes.length;

  // Counts displayed on the module spaces cards stay scoped to this module.
  const [savedCount, completedCount] = await Promise.all([
    prisma.savedLesson.count({
      where: { userId: session.user.id, lesson: moduleLessonsWhere(classroom.id) },
    }),
    prisma.progress.count({
      where: { userId: session.user.id, completed: true, lesson: moduleLessonsWhere(classroom.id) },
    }),
  ]);
  const pathCount = new Set(classroom.lessons.map(({ lesson }) => lesson.category.id)).size;
  const suggestedTopics = Array.from(new Set([
    ...classroom.lessons.map(({ lesson }) => lesson.category.name),
    ...classroom.quizzes.flatMap(({ quiz }) => resolveQuizQuestionPool(quiz).map((q) => q.topic)),
  ].filter(Boolean)));

  return (
    <ModuleShell classroom={classroom} active="overview">
      <section className="mb-8 rounded-3xl border border-emerald-400 bg-gradient-to-br from-emerald-100 via-white to-teal-100 p-6 shadow-sm dark:border-white/10 dark:from-slate-800 dark:via-slate-800 dark:to-teal-950/40 sm:p-8">
        {classroom.subject.trim() && (
          <p className="inline-flex items-center gap-2 text-xs font-extrabold uppercase tracking-[.14em] text-teal-800 dark:text-aqua">
            <School className="h-4 w-4" /> Module Code: {classroom.subject}
          </p>
        )}
        <h1 className="mt-2 text-3xl font-black tracking-tight text-navy dark:text-white">{classroom.name}</h1>
        {classroom.description && <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600 dark:text-slate-300">{classroom.description}</p>}
        <p className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm font-bold text-slate-600 dark:text-slate-400">
          <span>{lessonCount} {lessonCount === 1 ? "lesson" : "lessons"}</span>
          <span>{quizCount} {quizCount === 1 ? "quiz" : "quizzes"}</span>
        </p>
      </section>

      <ModuleSpacesCards
        classroomId={classroom.id}
        counts={{
          lessons: lessonCount,
          quizzes: quizCount,
          paths: pathCount,
          saved: savedCount,
          completed: completedCount,
        }}
      />

      <section className="mb-8" aria-labelledby="module-lessons-heading">
        <h2 id="module-lessons-heading" className="mb-3 flex items-center gap-2 text-xl font-black text-navy dark:text-white">
          <BookOpen className="h-5 w-5" /> Lessons
        </h2>
        {classroom.lessons.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-sm text-slate-600 dark:border-white/10 dark:bg-slate-800 dark:text-slate-300">
            No lessons have been assigned to this module yet.
          </p>
        ) : (
          <ul className="grid gap-3 md:grid-cols-2">
            {classroom.lessons.map(({ lesson }) => (
              <li key={lesson.id}>
                <Link
                  href={`/lessons/${lesson.urlKey}?module=${classroom.id}`}
                  className="group flex h-full flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:border-teal-400 hover:shadow-md dark:border-white/10 dark:bg-slate-800 dark:hover:border-teal-300/30"
                >
                  <span className="block">
                    <span className="flex items-start justify-between gap-3">
                      <span className="text-base font-extrabold text-navy dark:text-white">{lesson.title}</span>
                      <ArrowRight className="mt-0.5 h-4 w-4 shrink-0 text-slate-500 transition group-hover:translate-x-1 group-hover:text-teal-700 dark:text-slate-400 dark:group-hover:text-teal-300" />
                    </span>
                    <span className="mt-1 block text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      {lesson.category.name} · {lesson.difficulty}
                    </span>
                    {lesson.summary && <span className="mt-2 block line-clamp-2 text-sm text-slate-600 dark:text-slate-300">{lesson.summary}</span>}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <div className="grid gap-8 lg:grid-cols-2">
        <section aria-labelledby="module-quizzes-heading" className="space-y-4">
          <h2 id="module-quizzes-heading" className="mb-3 flex items-center gap-2 text-xl font-black text-navy dark:text-white">
            <ClipboardList className="h-5 w-5" /> Quizzes
          </h2>
          {classroom.quizzes.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-sm text-slate-600 dark:border-white/10 dark:bg-slate-800 dark:text-slate-300">
              No quizzes have been assigned to this module yet.
            </p>
          ) : (
            <div className="space-y-3">
              {classroom.quizzes.map(({ quiz }) => (
                <ClassroomQuizPlayer
                  key={quiz.id}
                  quizId={quiz.id}
                  title={quiz.title}
                  description={quiz.description}
                  questions={resolveQuizQuestionPool(quiz)}
                  durationMinutes={quiz.durationMinutes}
                  questionCount={quiz.questionCount}
                  startHref={`/classes/${classroom.id}/quizzes/${quiz.id}`}
                />
              ))}
            </div>
          )}
          <StudentQuizGenerator suggestedTopics={suggestedTopics} />
        </section>

        <section aria-labelledby="module-resources-heading">
          <h2 id="module-resources-heading" className="mb-3 flex items-center gap-2 text-xl font-black text-navy dark:text-white">
            <FolderOpen className="h-5 w-5" /> Other resources
          </h2>
          <p className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-sm text-slate-600 dark:border-white/10 dark:bg-slate-800 dark:text-slate-300">
            No additional resources have been shared for this module yet.
          </p>
        </section>
      </div>
    </ModuleShell>
  );
}
