// Change history
// - 2026-12-23: Excluded unpublished draft lessons from module lesson counts and learning path counts shown to students.
// - 2026-12-17: Added module spaces (explore lessons, learning path, saved lessons, my activity, suggest a course) inside each student module overview and switched the page to the shared ModuleShell.
// - 2026-12-17: Created the student module detail page showing lessons, published quizzes, and a resources section for one registered module.

import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { notFound, redirect } from "next/navigation";
import { School } from "lucide-react";
import prisma from "@/lib/prisma";
import { ModuleShell, ModuleSpacesCards } from "@/components/ModuleShell";
import { moduleLessonsWhere } from "@/lib/student-modules";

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
            where: { lesson: { isPublished: true } },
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
  const now = new Date();
  const [savedCount, completedCount, activeFlashCardCount] = await Promise.all([
    prisma.savedLesson.count({
      where: { userId: session.user.id, lesson: moduleLessonsWhere(classroom.id) },
    }),
    prisma.progress.count({
      where: { userId: session.user.id, completed: true, lesson: moduleLessonsWhere(classroom.id) },
    }),
    prisma.classroomFlashCard.count({
      where: {
        classroomId: classroom.id,
        isActive: true,
        AND: [
          { OR: [{ availableFrom: null }, { availableFrom: { lte: now } }] },
          { OR: [{ availableUntil: null }, { availableUntil: { gte: now } }] },
        ],
        flashCardDeck: { status: "PUBLISHED" },
      },
    }),
  ]);
  const flashCardsEnabled = activeFlashCardCount > 0;
  const pathCount = new Set(classroom.lessons.map(({ lesson }) => lesson.category.id)).size;

  return (
    <ModuleShell classroom={{ ...classroom, flashCardsEnabled }} active="overview">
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
          flashCardsEnabled,
          coinRules: {
            flashCardCoins: classroom.leaderboardFlashCardCoins,
            flashCardBatch: classroom.leaderboardFlashCardBatch,
            diyQuizCoins: classroom.leaderboardDiyQuizCoins,
            lessonCoins: classroom.leaderboardLessonCoins,
          },
        }}
      />
    </ModuleShell>
  );
}
