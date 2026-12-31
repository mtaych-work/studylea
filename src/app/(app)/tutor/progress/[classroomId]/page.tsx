import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, ArrowRight, BarChart3, School, Users } from "lucide-react";
import prisma from "@/lib/prisma";
import { getTutorSession } from "@/lib/tutor-classrooms";
import ThemeToggle from "@/components/ThemeToggle";

export const dynamic = "force-dynamic";
export const metadata = { title: "Classroom Progress | Studylea" };

function formatPercent(value: number | null): string {
  return value === null ? "—" : `${Math.round(value)}%`;
}

function formatDate(date: Date | null): string {
  if (!date) return "—";
  return new Intl.DateTimeFormat("en-SG", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(date);
}

export default async function TutorClassroomProgressPage({
  params,
}: {
  params: { classroomId: string };
}) {
  const session = await getTutorSession();
  if (!session) redirect("/dashboard");

  const isAdmin = session.user.role === "ADMIN";

  const classroom = await prisma.classroom.findFirst({
    where: isAdmin
      ? { id: params.classroomId }
      : { id: params.classroomId, createdById: session.user.id },
    include: {
      members: {
        where: { role: "STUDENT" },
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
        orderBy: { user: { name: "asc" } },
      },
      lessons: {
        where: { lesson: { isPublished: true } },
        select: { lessonId: true },
      },
      quizzes: {
        where: { isActive: true, quiz: { status: "PUBLISHED" } },
        select: { quizId: true },
      },
      flashCards: {
        where: { isActive: true, flashCardDeck: { status: "PUBLISHED" } },
        select: { flashCardDeckId: true },
      },
      codingPracticals: {
        where: { isActive: true, practical: { status: "PUBLISHED" } },
        select: { practicalId: true },
      },
    },
  });

  if (!classroom) notFound();

  const studentIds = classroom.members.map((m) => m.userId);
  const lessonIds = classroom.lessons.map((l) => l.lessonId);
  const publishedLessonNotes = new Set(lessonIds.map((id) => `lesson:${id}`));
  const quizIds = classroom.quizzes.map((q) => q.quizId);
  const flashCardDeckIds = classroom.flashCards.map((f) => f.flashCardDeckId);
  const practicalIds = classroom.codingPracticals.map((p) => p.practicalId);

  const [completedProgress, quizAttempts, flashCardAttempts, coinTransactions] = await Promise.all([
    studentIds.length > 0 && lessonIds.length > 0
      ? prisma.progress.findMany({
          where: {
            completed: true,
            userId: { in: studentIds },
            lessonId: { in: lessonIds },
          },
          select: { userId: true, lessonId: true, completedAt: true },
        })
      : Promise.resolve([]),
    studentIds.length > 0 && quizIds.length > 0
      ? prisma.classroomQuizAttempt.findMany({
          where: {
            userId: { in: studentIds },
            quizId: { in: quizIds },
          },
          select: {
            userId: true,
            quizId: true,
            score: true,
            totalQuestions: true,
            completedAt: true,
          },
        })
      : Promise.resolve([]),
    studentIds.length > 0 && flashCardDeckIds.length > 0
      ? prisma.flashCardAttempt.findMany({
          where: {
            classroomId: classroom.id,
            userId: { in: studentIds },
            flashCardDeckId: { in: flashCardDeckIds },
          },
          select: {
            userId: true,
            flashCardDeckId: true,
            isCorrect: true,
            createdAt: true,
          },
        })
      : Promise.resolve([]),
    studentIds.length > 0
      ? prisma.coinTransaction.findMany({
          where: {
            classroomId: classroom.id,
            userId: { in: studentIds },
          },
          select: {
            userId: true,
            source: true,
            coins: true,
            note: true,
            createdAt: true,
          },
        })
      : Promise.resolve([]),
  ]);

  const studentRows = classroom.members.map((member) => {
    const sid = member.userId;
    const studentLessons = completedProgress.filter((p) => p.userId === sid);
    const studentAttempts = quizAttempts.filter((a) => a.userId === sid);
    const studentFlashAttempts = flashCardAttempts.filter((a) => a.userId === sid);
    const studentFlashDecks = new Set(studentFlashAttempts.map((a) => a.flashCardDeckId)).size;
    const studentFlashCorrect = studentFlashAttempts.filter((a) => a.isCorrect).length;
    const studentCoins = coinTransactions
      .filter((c) => {
        if (c.userId !== sid) return false;
        if (c.source === "LESSON" && c.note && !publishedLessonNotes.has(c.note)) return false;
        return true;
      })
      .reduce((sum, c) => sum + c.coins, 0);
    const studentPracticalTx = coinTransactions.filter(
      (c) => c.userId === sid && c.source === "PRACTICAL",
    );
    const studentPracticalExDownloads = studentPracticalTx.filter((c) => !c.note?.endsWith(":solutions")).length;
    const studentPracticalSolDownloads = studentPracticalTx.filter((c) => c.note?.endsWith(":solutions")).length;
    const studentPracticalDownloads = studentPracticalTx.length;
    const uniqueQuizzesAttempted = new Set(studentAttempts.map((a) => a.quizId)).size;
    const validAttempts = studentAttempts.filter((a) => a.totalQuestions > 0);
    const avgScorePct =
      validAttempts.length > 0
        ? validAttempts.reduce((sum, a) => sum + (a.score / a.totalQuestions) * 100, 0) /
          validAttempts.length
        : null;
    const bestScorePct =
      validAttempts.length > 0
        ? Math.max(...validAttempts.map((a) => (a.score / a.totalQuestions) * 100))
        : null;

    const lessonCompletionPct =
      lessonIds.length > 0 ? (studentLessons.length / lessonIds.length) * 100 : null;

    const dates = [
      ...studentLessons.map((p) => p.completedAt).filter((d): d is Date => Boolean(d)),
      ...studentAttempts.map((a) => a.completedAt),
      ...studentFlashAttempts.map((a) => a.createdAt),
    ];
    const lastActive =
      dates.length > 0 ? new Date(Math.max(...dates.map((d) => d.getTime()))) : null;

    return {
      userId: sid,
      name: member.user.name || "Unnamed student",
      email: member.user.email,
      studentId: member.user.studentId,
      status: member.status,
      completedLessons: studentLessons.length,
      lessonCompletionPct,
      quizzesAttempted: uniqueQuizzesAttempted,
      totalAttempts: studentAttempts.length,
      flashCardDecksAttempted: studentFlashDecks,
      flashCardCorrect: studentFlashCorrect,
      flashCardAttempts: studentFlashAttempts.length,
      practicalDownloads: studentPracticalDownloads,
      practicalExDownloads: studentPracticalExDownloads,
      practicalSolDownloads: studentPracticalSolDownloads,
      coins: studentCoins,
      avgScorePct,
      bestScorePct,
      lastActive,
    };
  });

  const totalClassCoins = studentRows.reduce((sum, r) => sum + r.coins, 0);
  const totalPracticalDownloads = studentRows.reduce((sum, r) => sum + r.practicalDownloads, 0);
  const totalPracticalExDownloads = studentRows.reduce((sum, r) => sum + r.practicalExDownloads, 0);
  const totalPracticalSolDownloads = studentRows.reduce((sum, r) => sum + r.practicalSolDownloads, 0);

  const totalPossibleLessons = studentIds.length * lessonIds.length;
  const totalCompletedLessons = studentRows.reduce((sum, r) => sum + r.completedLessons, 0);
  const classLessonCompletionPct =
    totalPossibleLessons > 0 ? (totalCompletedLessons / totalPossibleLessons) * 100 : null;

  const validAllAttempts = quizAttempts.filter((a) => a.totalQuestions > 0);
  const classAvgQuizPct =
    validAllAttempts.length > 0
      ? validAllAttempts.reduce((sum, a) => sum + (a.score / a.totalQuestions) * 100, 0) /
        validAllAttempts.length
      : null;

  return (
    <main className="min-h-screen bg-[#f5f7f2] dark:bg-[#101a1a]">
      <header className="sticky top-0 z-20 border-b border-gray-200 bg-white/85 backdrop-blur-xl dark:border-white/10 dark:bg-[#172625]/90">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
          <Link
            href="/tutor/progress"
            className="inline-flex items-center gap-2 text-sm font-semibold text-gray-600 hover:text-teal-700 dark:text-slate-300 dark:hover:text-teal-300"
          >
            <ArrowLeft className="h-4 w-4" /> All Classrooms
          </Link>
          <span className="font-bold text-gray-900 dark:text-white">Classroom Progress</span>
          <ThemeToggle />
        </div>
      </header>

      <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6 sm:py-10">
        <section className="rounded-3xl border border-teal-400 bg-gradient-to-br from-teal-100 via-white to-sky-100 p-6 dark:border-teal-300/15 dark:from-[#153d37] dark:via-slate-800 dark:to-[#153042] sm:p-8">
          <div className="flex flex-wrap items-center gap-2">
            <p className="inline-flex items-center gap-1.5 text-sm font-extrabold uppercase tracking-[.16em] text-teal-900 dark:text-teal-300">
              <School className="h-4 w-4" /> {classroom.subject || "Classroom"}
            </p>
          </div>
          <h1 className="mt-1 text-3xl font-black tracking-tight text-gray-900 dark:text-white">
            {classroom.name}
          </h1>
          <p className="mt-1 text-sm text-gray-700 dark:text-slate-300">
            Select any student below to drill down into their lesson progress and quiz attempts.
          </p>

          <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-5">
            <div className="rounded-2xl border border-teal-200 bg-white/80 p-4 dark:border-white/10 dark:bg-slate-900/60">
              <p className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                Students
              </p>
              <p className="mt-1 text-2xl font-black text-navy dark:text-white">
                {studentRows.length}
              </p>
            </div>
            <div className="rounded-2xl border border-teal-200 bg-white/80 p-4 dark:border-white/10 dark:bg-slate-900/60">
              <p className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                Lesson Completion
              </p>
              <p className="mt-1 text-2xl font-black text-navy dark:text-white">
                {formatPercent(classLessonCompletionPct)}
              </p>
            </div>
            <div className="rounded-2xl border border-teal-200 bg-white/80 p-4 dark:border-white/10 dark:bg-slate-900/60">
              <p className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                Avg Quiz Score
              </p>
              <p className="mt-1 text-2xl font-black text-navy dark:text-white">
                {formatPercent(classAvgQuizPct)}
              </p>
            </div>
            <div className="rounded-2xl border border-teal-200 bg-white/80 p-4 dark:border-white/10 dark:bg-slate-900/60">
              <p className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                Flash Card Attempts
              </p>
              <p className="mt-1 text-2xl font-black text-navy dark:text-white">
                {flashCardAttempts.length}
              </p>
            </div>
            <div className="rounded-2xl border border-teal-200 bg-white/80 p-4 dark:border-white/10 dark:bg-slate-900/60">
              <p className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                Practical Downloads
              </p>
              <p className="mt-1 text-2xl font-black text-navy dark:text-white">
                {totalPracticalDownloads}
              </p>
              <p className="mt-0.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                {totalPracticalExDownloads} ex · {totalPracticalSolDownloads} sol
              </p>
            </div>
            <div className="col-span-2 rounded-2xl border border-teal-200 bg-white/80 p-4 dark:border-white/10 dark:bg-slate-900/60 sm:col-span-1">
              <p className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                Total Coins
              </p>
              <p className="mt-1 text-2xl font-black text-amber-600 dark:text-amber-300">
                {totalClassCoins}
              </p>
            </div>
          </div>
        </section>

        <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-slate-800 sm:p-6">
          <div className="mb-4 flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-lg font-black text-navy dark:text-white">
              <Users className="h-5 w-5" /> Student Breakdown ({studentRows.length})
            </h2>
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 dark:text-slate-400">
              <BarChart3 className="h-3.5 w-3.5" /> {lessonIds.length} lessons · {quizIds.length} quizzes · {flashCardDeckIds.length} flash card decks · {practicalIds.length} {practicalIds.length === 1 ? "practical" : "practicals"}
            </span>
          </div>

          {studentRows.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500 dark:border-white/10 dark:text-slate-400">
              No students are assigned to this classroom yet.
            </p>
          ) : (
            <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-white/10">
              <table className="min-w-full divide-y divide-slate-200 text-sm dark:divide-white/10">
                <thead className="bg-slate-50 text-left text-xs font-bold uppercase tracking-wide text-slate-500 dark:bg-white/[0.03] dark:text-slate-400">
                  <tr>
                    <th className="px-4 py-3">Student</th>
                    <th className="px-4 py-3">Lessons</th>
                    <th className="px-4 py-3">Quizzes</th>
                    <th className="px-4 py-3">Flash Cards</th>
                    <th className="px-4 py-3">Practicals</th>
                    <th className="px-4 py-3">Coins</th>
                    <th className="px-4 py-3">Avg Score</th>
                    <th className="px-4 py-3">Best Score</th>
                    <th className="px-4 py-3">Last Active</th>
                    <th className="px-4 py-3 text-right">Report</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-white/10">
                  {studentRows.map((row) => (
                    <tr key={row.userId} className="hover:bg-slate-50/70 dark:hover:bg-white/[0.02]">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-slate-900 dark:text-white">{row.name}</span>
                          {row.status === "BLOCKED" && (
                            <span className="rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-bold text-red-700 dark:bg-red-400/20 dark:text-red-200">
                              Blocked
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {row.studentId ? `${row.studentId} · ${row.email}` : row.email}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <div className="w-28">
                          <div className="mb-1 flex justify-between text-xs font-bold">
                            <span className="text-slate-700 dark:text-slate-200">
                              {row.completedLessons}/{lessonIds.length}
                            </span>
                            <span className="text-slate-500 dark:text-slate-400">
                              {formatPercent(row.lessonCompletionPct)}
                            </span>
                          </div>
                          <div className="h-1.5 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                            <div
                              className="h-full rounded-full bg-emerald-500"
                              style={{ width: `${Math.min(100, Math.round(row.lessonCompletionPct ?? 0))}%` }}
                            />
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs font-bold text-slate-700 dark:text-slate-200">
                        {row.quizzesAttempted}/{quizIds.length}
                        {row.totalAttempts > 0 && (
                          <span className="ml-1 font-normal text-slate-500 dark:text-slate-400">
                            ({row.totalAttempts})
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs font-bold text-slate-700 dark:text-slate-200">
                        {row.flashCardDecksAttempted}/{flashCardDeckIds.length}
                        {row.flashCardAttempts > 0 && (
                          <span className="ml-1 font-normal text-slate-500 dark:text-slate-400">
                            ({row.flashCardCorrect}/{row.flashCardAttempts})
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs font-bold text-teal-700 dark:text-teal-300">
                        {row.practicalExDownloads} ex · {row.practicalSolDownloads} sol
                      </td>
                      <td className="px-4 py-3 text-xs font-bold text-amber-600 dark:text-amber-300">
                        {row.coins}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-bold ${
                            row.avgScorePct === null
                              ? "bg-slate-100 text-slate-600 dark:bg-white/10 dark:text-slate-300"
                              : row.avgScorePct >= 75
                                ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-400/20 dark:text-emerald-200"
                                : row.avgScorePct >= 50
                                  ? "bg-amber-100 text-amber-800 dark:bg-amber-400/20 dark:text-amber-200"
                                  : "bg-rose-100 text-rose-800 dark:bg-rose-400/20 dark:text-rose-200"
                          }`}
                        >
                          {formatPercent(row.avgScorePct)}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-xs font-bold text-slate-700 dark:text-slate-200">
                        {formatPercent(row.bestScorePct)}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-500 dark:text-slate-400">
                        {formatDate(row.lastActive)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Link
                          href={`/tutor/progress/${classroom.id}/students/${row.userId}`}
                          className="inline-flex items-center gap-1 rounded-lg border border-teal-200 bg-teal-50 px-2.5 py-1.5 text-xs font-bold text-teal-800 hover:bg-teal-100 dark:border-teal-400/30 dark:bg-teal-400/10 dark:text-teal-200"
                        >
                          Drill down <ArrowRight className="h-3 w-3" />
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
