import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, BookOpen, CheckCircle2, Circle, ClipboardList, User } from "lucide-react";
import prisma from "@/lib/prisma";
import { getTutorSession } from "@/lib/tutor-classrooms";
import ThemeToggle from "@/components/ThemeToggle";

export const dynamic = "force-dynamic";
export const metadata = { title: "Student Progress Report | Studylea" };

function formatPercent(value: number | null): string {
  return value === null ? "—" : `${Math.round(value)}%`;
}

function formatDateTime(date: Date | null): string {
  if (!date) return "—";
  return new Intl.DateTimeFormat("en-SG", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

export default async function TutorStudentProgressPage({
  params,
}: {
  params: { classroomId: string; studentId: string };
}) {
  const session = await getTutorSession();
  if (!session) redirect("/dashboard");

  const isAdmin = session.user.role === "ADMIN";

  const classroom = await prisma.classroom.findFirst({
    where: isAdmin
      ? { id: params.classroomId }
      : { id: params.classroomId, createdById: session.user.id },
    include: {
      lessons: {
        include: {
          lesson: {
            select: {
              id: true,
              title: true,
              difficulty: true,
              category: { select: { name: true } },
            },
          },
        },
        orderBy: { assignedAt: "asc" },
      },
      quizzes: {
        include: {
          quiz: {
            select: {
              id: true,
              title: true,
            },
          },
        },
        orderBy: { assignedAt: "asc" },
      },
    },
  });

  if (!classroom) notFound();

  const membership = await prisma.classroomMember.findUnique({
    where: {
      userId_classroomId: {
        userId: params.studentId,
        classroomId: classroom.id,
      },
    },
    include: {
      user: {
        select: {
          id: true,
          name: true,
          email: true,
          studentId: true,
        },
      },
    },
  });

  if (!membership) notFound();

  const lessonIds = classroom.lessons.map((l) => l.lessonId);
  const quizIds = classroom.quizzes.map((q) => q.quizId);

  const [progressRows, attemptRows] = await Promise.all([
    lessonIds.length > 0
      ? prisma.progress.findMany({
          where: {
            userId: params.studentId,
            lessonId: { in: lessonIds },
          },
          select: { lessonId: true, completed: true, completedAt: true },
        })
      : Promise.resolve([]),
    quizIds.length > 0
      ? prisma.classroomQuizAttempt.findMany({
          where: {
            userId: params.studentId,
            quizId: { in: quizIds },
          },
          include: {
            quiz: { select: { title: true } },
          },
          orderBy: { completedAt: "desc" },
        })
      : Promise.resolve([]),
  ]);

  const progressByLesson = new Map(progressRows.map((p) => [p.lessonId, p]));
  const completedLessonsCount = classroom.lessons.filter(
    (l) => progressByLesson.get(l.lessonId)?.completed,
  ).length;
  const lessonPct =
    lessonIds.length > 0 ? (completedLessonsCount / lessonIds.length) * 100 : null;

  const validAttempts = attemptRows.filter((a) => a.totalQuestions > 0);
  const avgQuizPct =
    validAttempts.length > 0
      ? validAttempts.reduce((sum, a) => sum + (a.score / a.totalQuestions) * 100, 0) /
        validAttempts.length
      : null;
  const quizzesAttemptedCount = new Set(attemptRows.map((a) => a.quizId)).size;

  return (
    <main className="min-h-screen bg-[#f5f7f2] dark:bg-[#101a1a]">
      <header className="sticky top-0 z-20 border-b border-gray-200 bg-white/85 backdrop-blur-xl dark:border-white/10 dark:bg-[#172625]/90">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
          <Link
            href={`/tutor/progress/${classroom.id}`}
            className="inline-flex items-center gap-2 text-sm font-semibold text-gray-600 hover:text-teal-700 dark:text-slate-300 dark:hover:text-teal-300"
          >
            <ArrowLeft className="h-4 w-4" /> {classroom.name}
          </Link>
          <span className="font-bold text-gray-900 dark:text-white">Student Report</span>
          <ThemeToggle />
        </div>
      </header>

      <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6 sm:py-10">
        <section className="rounded-3xl border border-indigo-400 bg-gradient-to-br from-indigo-100 via-white to-teal-100 p-6 dark:border-indigo-300/15 dark:from-[#21254a] dark:via-slate-800 dark:to-[#153d37] sm:p-8">
          <p className="inline-flex items-center gap-1.5 text-sm font-extrabold uppercase tracking-[.16em] text-indigo-900 dark:text-indigo-300">
            <User className="h-4 w-4" /> Individual Student Report · {classroom.name}
          </p>
          <h1 className="mt-1 text-3xl font-black tracking-tight text-gray-900 dark:text-white">
            {membership.user.name || "Unnamed student"}
          </h1>
          <p className="mt-1 text-sm text-gray-700 dark:text-slate-300">
            {membership.user.studentId
              ? `Student ID: ${membership.user.studentId} · ${membership.user.email}`
              : membership.user.email}
            {membership.status === "BLOCKED" ? " · Blocked in this classroom" : ""}
          </p>

          <div className="mt-5 grid gap-3 sm:grid-cols-4">
            <div className="rounded-2xl border border-indigo-200 bg-white/80 p-4 dark:border-white/10 dark:bg-slate-900/60">
              <p className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                Lessons Completed
              </p>
              <p className="mt-1 text-2xl font-black text-navy dark:text-white">
                {completedLessonsCount}/{lessonIds.length}
              </p>
            </div>
            <div className="rounded-2xl border border-indigo-200 bg-white/80 p-4 dark:border-white/10 dark:bg-slate-900/60">
              <p className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                Lesson Progress
              </p>
              <p className="mt-1 text-2xl font-black text-navy dark:text-white">
                {formatPercent(lessonPct)}
              </p>
            </div>
            <div className="rounded-2xl border border-indigo-200 bg-white/80 p-4 dark:border-white/10 dark:bg-slate-900/60">
              <p className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                Quizzes Attempted
              </p>
              <p className="mt-1 text-2xl font-black text-navy dark:text-white">
                {quizzesAttemptedCount}/{quizIds.length}
              </p>
            </div>
            <div className="rounded-2xl border border-indigo-200 bg-white/80 p-4 dark:border-white/10 dark:bg-slate-900/60">
              <p className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                Avg Quiz Score
              </p>
              <p className="mt-1 text-2xl font-black text-navy dark:text-white">
                {formatPercent(avgQuizPct)}
              </p>
            </div>
          </div>
        </section>

        {/* Lesson Progress */}
        <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-slate-800 sm:p-6">
          <h2 className="mb-4 flex items-center gap-2 text-lg font-black text-navy dark:text-white">
            <BookOpen className="h-5 w-5" /> Lesson Progress ({completedLessonsCount}/{lessonIds.length})
          </h2>

          {classroom.lessons.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500 dark:border-white/10 dark:text-slate-400">
              No lessons are assigned to this classroom yet.
            </p>
          ) : (
            <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-white/10">
              <table className="min-w-full divide-y divide-slate-200 text-sm dark:divide-white/10">
                <thead className="bg-slate-50 text-left text-xs font-bold uppercase tracking-wide text-slate-500 dark:bg-white/[0.03] dark:text-slate-400">
                  <tr>
                    <th className="px-4 py-3">Lesson</th>
                    <th className="px-4 py-3">Category</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Completed At</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-white/10">
                  {classroom.lessons.map(({ lesson }) => {
                    const p = progressByLesson.get(lesson.id);
                    const done = Boolean(p?.completed);
                    return (
                      <tr key={lesson.id}>
                        <td className="px-4 py-3 font-bold text-slate-900 dark:text-white">
                          {lesson.title}
                        </td>
                        <td className="px-4 py-3 text-xs font-semibold text-slate-600 dark:text-slate-300">
                          {lesson.category.name}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-bold ${
                              done
                                ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-400/20 dark:text-emerald-200"
                                : "bg-slate-100 text-slate-600 dark:bg-white/10 dark:text-slate-300"
                            }`}
                          >
                            {done ? (
                              <CheckCircle2 className="h-3.5 w-3.5" />
                            ) : (
                              <Circle className="h-3.5 w-3.5" />
                            )}
                            {done ? "Completed" : "Not started"}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-500 dark:text-slate-400">
                          {formatDateTime(p?.completedAt ?? null)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Quiz Attempts */}
        <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-slate-800 sm:p-6">
          <h2 className="mb-4 flex items-center gap-2 text-lg font-black text-navy dark:text-white">
            <ClipboardList className="h-5 w-5" /> Quiz Attempts ({attemptRows.length})
          </h2>

          {attemptRows.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500 dark:border-white/10 dark:text-slate-400">
              This student has not attempted any quizzes in this classroom yet.
            </p>
          ) : (
            <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-white/10">
              <table className="min-w-full divide-y divide-slate-200 text-sm dark:divide-white/10">
                <thead className="bg-slate-50 text-left text-xs font-bold uppercase tracking-wide text-slate-500 dark:bg-white/[0.03] dark:text-slate-400">
                  <tr>
                    <th className="px-4 py-3">Quiz</th>
                    <th className="px-4 py-3">Score</th>
                    <th className="px-4 py-3">Percentage</th>
                    <th className="px-4 py-3">Completed At</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-white/10">
                  {attemptRows.map((attempt) => {
                    const pct =
                      attempt.totalQuestions > 0
                        ? (attempt.score / attempt.totalQuestions) * 100
                        : null;
                    return (
                      <tr key={attempt.id}>
                        <td className="px-4 py-3 font-bold text-slate-900 dark:text-white">
                          {attempt.quiz.title}
                        </td>
                        <td className="px-4 py-3 text-xs font-bold text-slate-700 dark:text-slate-200">
                          {attempt.score} / {attempt.totalQuestions}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-bold ${
                              pct === null
                                ? "bg-slate-100 text-slate-600 dark:bg-white/10 dark:text-slate-300"
                                : pct >= 75
                                  ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-400/20 dark:text-emerald-200"
                                  : pct >= 50
                                    ? "bg-amber-100 text-amber-800 dark:bg-amber-400/20 dark:text-amber-200"
                                    : "bg-rose-100 text-rose-800 dark:bg-rose-400/20 dark:text-rose-200"
                            }`}
                          >
                            {formatPercent(pct)}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-500 dark:text-slate-400">
                          {formatDateTime(attempt.completedAt)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
