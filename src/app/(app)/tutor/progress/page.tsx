import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, ArrowRight, BarChart3, BookOpen, ClipboardList, Code2, Coins, Layers, School, Users } from "lucide-react";
import prisma from "@/lib/prisma";
import { getTutorSession } from "@/lib/tutor-classrooms";
import ThemeToggle from "@/components/ThemeToggle";
import ResetProgressButton from "@/components/tutor/ResetProgressButton";

export const dynamic = "force-dynamic";
export const metadata = { title: "Progress Reports | Studylea" };

function formatPercent(value: number | null): string {
  return value === null ? "—" : `${Math.round(value)}%`;
}

export default async function TutorProgressOverviewPage() {
  const session = await getTutorSession();
  if (!session) redirect("/dashboard");

  const isAdmin = session.user.role === "ADMIN";

  const classrooms = await prisma.classroom.findMany({
    where: isAdmin ? {} : { createdById: session.user.id },
    include: {
      members: {
        where: { role: "STUDENT" },
        select: { userId: true, status: true },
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
    orderBy: [{ name: "asc" }, { createdAt: "desc" }],
  });

  const allStudentIds = Array.from(
    new Set(classrooms.flatMap((c) => c.members.map((m) => m.userId))),
  );
  const allClassroomIds = classrooms.map((c) => c.id);
  const allLessonIds = Array.from(
    new Set(classrooms.flatMap((c) => c.lessons.map((l) => l.lessonId))),
  );
  const allQuizIds = Array.from(
    new Set(classrooms.flatMap((c) => c.quizzes.map((q) => q.quizId))),
  );
  const allFlashCardDeckIds = Array.from(
    new Set(classrooms.flatMap((c) => c.flashCards.map((f) => f.flashCardDeckId))),
  );

  const [completedProgress, quizAttempts, flashCardAttempts, coinTransactions] = await Promise.all([
    allStudentIds.length > 0 && allLessonIds.length > 0
      ? prisma.progress.findMany({
          where: {
            completed: true,
            userId: { in: allStudentIds },
            lessonId: { in: allLessonIds },
          },
          select: { userId: true, lessonId: true },
        })
      : Promise.resolve([]),
    allStudentIds.length > 0 && allQuizIds.length > 0
      ? prisma.classroomQuizAttempt.findMany({
          where: {
            userId: { in: allStudentIds },
            quizId: { in: allQuizIds },
          },
          select: {
            userId: true,
            quizId: true,
            score: true,
            totalQuestions: true,
          },
        })
      : Promise.resolve([]),
    allStudentIds.length > 0 && allFlashCardDeckIds.length > 0
      ? prisma.flashCardAttempt.findMany({
          where: {
            classroomId: { in: allClassroomIds },
            userId: { in: allStudentIds },
            flashCardDeckId: { in: allFlashCardDeckIds },
          },
          select: {
            classroomId: true,
            userId: true,
            flashCardDeckId: true,
            isCorrect: true,
          },
        })
      : Promise.resolve([]),
    allStudentIds.length > 0 && allClassroomIds.length > 0
      ? prisma.coinTransaction.findMany({
          where: {
            classroomId: { in: allClassroomIds },
            userId: { in: allStudentIds },
          },
          select: {
            classroomId: true,
            userId: true,
            source: true,
            coins: true,
            note: true,
          },
        })
      : Promise.resolve([]),
  ]);

  const completedSet = new Set(completedProgress.map((p) => `${p.userId}:${p.lessonId}`));

  const reports = classrooms.map((cls) => {
    const studentIds = cls.members.map((m) => m.userId);
    const studentIdSet = new Set(studentIds);
    const lessonIds = cls.lessons.map((l) => l.lessonId);
    const publishedLessonNotes = new Set(lessonIds.map((id) => `lesson:${id}`));
    const quizIdSet = new Set(cls.quizzes.map((q) => q.quizId));
    const deckIdSet = new Set(cls.flashCards.map((f) => f.flashCardDeckId));

    const totalPossibleLessons = studentIds.length * lessonIds.length;
    let completedPairs = 0;
    for (const sid of studentIds) {
      for (const lid of lessonIds) {
        if (completedSet.has(`${sid}:${lid}`)) completedPairs++;
      }
    }
    const lessonCompletionPct =
      totalPossibleLessons > 0 ? (completedPairs / totalPossibleLessons) * 100 : null;

    const clsAttempts = quizAttempts.filter(
      (a) => studentIdSet.has(a.userId) && quizIdSet.has(a.quizId),
    );
    const studentsAttempted = new Set(clsAttempts.map((a) => a.userId)).size;
    const quizParticipationPct =
      studentIds.length > 0 && cls.quizzes.length > 0
        ? (studentsAttempted / studentIds.length) * 100
        : null;

    const validAttempts = clsAttempts.filter((a) => a.totalQuestions > 0);
    const avgQuizScorePct =
      validAttempts.length > 0
        ? validAttempts.reduce((sum, a) => sum + (a.score / a.totalQuestions) * 100, 0) /
          validAttempts.length
        : null;

    const clsFlashAttempts = flashCardAttempts.filter(
      (a) => a.classroomId === cls.id && studentIdSet.has(a.userId) && deckIdSet.has(a.flashCardDeckId),
    );
    const flashCardStudents = new Set(clsFlashAttempts.map((a) => a.userId)).size;
    const flashCardParticipationPct =
      studentIds.length > 0 && cls.flashCards.length > 0
        ? (flashCardStudents / studentIds.length) * 100
        : null;

    const clsCoins = coinTransactions
      .filter((c) => {
        if (c.classroomId !== cls.id || !studentIdSet.has(c.userId)) return false;
        if (c.source === "LESSON" && c.note && !publishedLessonNotes.has(c.note)) return false;
        return true;
      })
      .reduce((sum, c) => sum + c.coins, 0);

    const practicalTx = coinTransactions.filter(
      (c) => c.classroomId === cls.id && studentIdSet.has(c.userId) && c.source === "PRACTICAL",
    );
    const clsPracticalExDownloads = practicalTx.filter((c) => !c.note?.endsWith(":solutions")).length;
    const clsPracticalSolDownloads = practicalTx.filter((c) => c.note?.endsWith(":solutions")).length;
    const clsPracticalDownloads = practicalTx.length;
    const practicalStudents = new Set(practicalTx.map((c) => c.userId)).size;
    const practicalParticipationPct =
      studentIds.length > 0 && cls.codingPracticals.length > 0
        ? (practicalStudents / studentIds.length) * 100
        : null;

    return {
      id: cls.id,
      name: cls.name,
      subject: cls.subject,
      studentCount: studentIds.length,
      lessonCount: lessonIds.length,
      quizCount: cls.quizzes.length,
      practicalCount: cls.codingPracticals.length,
      practicalDownloadCount: clsPracticalDownloads,
      practicalExDownloadCount: clsPracticalExDownloads,
      practicalSolDownloadCount: clsPracticalSolDownloads,
      practicalParticipationPct,
      flashCardCount: cls.flashCards.length,
      lessonCompletionPct,
      quizParticipationPct,
      avgQuizScorePct,
      flashCardParticipationPct,
      flashCardAttemptCount: clsFlashAttempts.length,
      totalCoins: clsCoins,
      attemptCount: clsAttempts.length,
    };
  });

  const totalStudents = allStudentIds.length;
  const totalAttempts = reports.reduce((sum, r) => sum + r.attemptCount, 0);
  const totalCoinsAll = reports.reduce((sum, r) => sum + r.totalCoins, 0);
  const totalPracticalDownloads = reports.reduce((sum, r) => sum + r.practicalDownloadCount, 0);
  const totalPracticalExDownloads = reports.reduce((sum, r) => sum + r.practicalExDownloadCount, 0);
  const totalPracticalSolDownloads = reports.reduce((sum, r) => sum + r.practicalSolDownloadCount, 0);
  const scoredClassrooms = reports.filter((r) => r.avgQuizScorePct !== null);
  const overallAvgScore =
    scoredClassrooms.length > 0
      ? scoredClassrooms.reduce((sum, r) => sum + (r.avgQuizScorePct ?? 0), 0) /
        scoredClassrooms.length
      : null;

  return (
    <main className="min-h-screen bg-[#f5f7f2] dark:bg-[#101a1a]">
      <header className="sticky top-0 z-20 border-b border-gray-200 bg-white/85 backdrop-blur-xl dark:border-white/10 dark:bg-[#172625]/90">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
          <Link
            href="/dashboard"
            className="inline-flex shrink-0 items-center gap-2 text-sm font-semibold text-gray-600 hover:text-teal-700 dark:text-slate-300 dark:hover:text-teal-300"
          >
            <ArrowLeft className="h-4 w-4" /> <span className="hidden sm:inline">Dashboard</span>
          </Link>
          <span className="min-w-0 truncate text-sm font-bold text-gray-900 dark:text-white sm:text-base">Progress Reports</span>
          <div className="shrink-0"><ThemeToggle /></div>
        </div>
      </header>

      <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6 sm:py-10">
        <section className="rounded-3xl border border-sky-400 bg-gradient-to-br from-sky-100 via-white to-teal-100 p-6 dark:border-sky-300/15 dark:from-[#153042] dark:via-slate-800 dark:to-[#153d37] sm:p-8">
          <p className="inline-flex items-center gap-1.5 text-sm font-extrabold uppercase tracking-[.16em] text-sky-900 dark:text-sky-300">
            <BarChart3 className="h-4 w-4" /> Tutor Analytics
          </p>
          <h1 className="mt-1 text-2xl font-black tracking-tight text-gray-900 dark:text-white sm:text-3xl">
            Classroom Progress Reports
          </h1>
          <p className="mt-1 text-sm text-gray-700 dark:text-slate-300">
            Consolidated progress across all your classrooms. Select any classroom to drill down into individual student results.
          </p>

          <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-5">
            <div className="rounded-2xl border border-sky-200 bg-white/80 p-4 dark:border-white/10 dark:bg-slate-900/60">
              <p className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                Classrooms
              </p>
              <p className="mt-1 text-2xl font-black text-navy dark:text-white">{reports.length}</p>
            </div>
            <div className="rounded-2xl border border-sky-200 bg-white/80 p-4 dark:border-white/10 dark:bg-slate-900/60">
              <p className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                Unique Students
              </p>
              <p className="mt-1 text-2xl font-black text-navy dark:text-white">{totalStudents}</p>
            </div>
            <div className="rounded-2xl border border-sky-200 bg-white/80 p-4 dark:border-white/10 dark:bg-slate-900/60">
              <p className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                Avg Quiz Score ({totalAttempts})
              </p>
              <p className="mt-1 text-2xl font-black text-navy dark:text-white">
                {formatPercent(overallAvgScore)}
              </p>
            </div>
            <div className="rounded-2xl border border-sky-200 bg-white/80 p-4 dark:border-white/10 dark:bg-slate-900/60">
              <p className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                Practical Downloads
              </p>
              <p className="mt-1 text-2xl font-black text-cyan-700 dark:text-cyan-300">
                {totalPracticalDownloads}
              </p>
              <p className="mt-0.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                {totalPracticalExDownloads} ex · {totalPracticalSolDownloads} sol
              </p>
            </div>
            <div className="rounded-2xl border border-sky-200 bg-white/80 p-4 dark:border-white/10 dark:bg-slate-900/60">
              <p className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                Total Coins Earned
              </p>
              <p className="mt-1 text-2xl font-black text-amber-600 dark:text-amber-300">{totalCoinsAll}</p>
            </div>
          </div>
        </section>

        {reports.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-600 dark:border-white/10 dark:bg-slate-800 dark:text-slate-300">
            No classrooms yet. Create a classroom and assign students, lessons, or quizzes to track progress.
          </p>
        ) : (
          <div className="grid gap-4">
            {reports.map((cls) => (
              <Link
                key={cls.id}
                href={`/tutor/progress/${cls.id}`}
                className="group block rounded-3xl border border-slate-200 bg-white p-6 shadow-sm transition hover:-translate-y-0.5 hover:border-teal-400 hover:shadow-md dark:border-white/10 dark:bg-slate-800 dark:hover:border-teal-300/40"
              >
                <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-100 text-teal-800 dark:bg-teal-400/15 dark:text-teal-200">
                        <School className="h-4 w-4" />
                      </span>
                      <h2 className="text-xl font-black text-navy dark:text-white">{cls.name}</h2>
                      {cls.subject && (
                        <span className="rounded-full bg-sky-100 px-2.5 py-0.5 text-xs font-bold text-sky-900 dark:bg-sky-300/15 dark:text-sky-200">
                          {cls.subject}
                        </span>
                      )}
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-semibold text-slate-500 dark:text-slate-400">
                      <span className="inline-flex items-center gap-1">
                        <Users className="h-3.5 w-3.5" /> {cls.studentCount} {cls.studentCount === 1 ? "student" : "students"}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <BookOpen className="h-3.5 w-3.5" /> {cls.lessonCount} {cls.lessonCount === 1 ? "lesson" : "lessons"}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <ClipboardList className="h-3.5 w-3.5" /> {cls.quizCount} {cls.quizCount === 1 ? "quiz" : "quizzes"} · {cls.attemptCount} {cls.attemptCount === 1 ? "attempt" : "attempts"}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Layers className="h-3.5 w-3.5" /> {cls.flashCardCount} {cls.flashCardCount === 1 ? "flash card deck" : "flash card decks"} · {cls.flashCardAttemptCount} attempts
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Code2 className="h-3.5 w-3.5" /> {cls.practicalCount} {cls.practicalCount === 1 ? "practical" : "practicals"} · {cls.practicalExDownloadCount} ex · {cls.practicalSolDownloadCount} sol
                      </span>
                      <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-300">
                        <Coins className="h-3.5 w-3.5" /> {cls.totalCoins} coins
                      </span>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <ResetProgressButton classroomId={cls.id} classroomName={cls.name} />
                    <span className="inline-flex items-center gap-1.5 rounded-xl border border-teal-200 bg-teal-50 px-3.5 py-2 text-xs font-bold text-teal-800 transition group-hover:bg-teal-100 dark:border-teal-400/30 dark:bg-teal-400/10 dark:text-teal-200 dark:group-hover:bg-teal-400/20 dark:group-hover:text-teal-100">
                      View student breakdown <ArrowRight className="h-3.5 w-3.5 transition group-hover:translate-x-0.5" />
                    </span>
                  </div>
                </div>

                <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
                  <div>
                    <div className="mb-1 flex items-center justify-between text-xs font-bold">
                      <span className="text-slate-600 dark:text-slate-300">Lesson Completion</span>
                      <span className="text-navy dark:text-white">{formatPercent(cls.lessonCompletionPct)}</span>
                    </div>
                    <div className="h-2.5 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                      <div
                        className="h-full rounded-full bg-emerald-500 transition-all"
                        style={{ width: `${Math.min(100, Math.round(cls.lessonCompletionPct ?? 0))}%` }}
                      />
                    </div>
                  </div>

                  <div>
                    <div className="mb-1 flex items-center justify-between text-xs font-bold">
                      <span className="text-slate-600 dark:text-slate-300">Quiz Participation</span>
                      <span className="text-navy dark:text-white">{formatPercent(cls.quizParticipationPct)}</span>
                    </div>
                    <div className="h-2.5 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                      <div
                        className="h-full rounded-full bg-sky-500 transition-all"
                        style={{ width: `${Math.min(100, Math.round(cls.quizParticipationPct ?? 0))}%` }}
                      />
                    </div>
                  </div>

                  <div>
                    <div className="mb-1 flex items-center justify-between text-xs font-bold">
                      <span className="text-slate-600 dark:text-slate-300">Avg Quiz Score</span>
                      <span className="text-navy dark:text-white">{formatPercent(cls.avgQuizScorePct)}</span>
                    </div>
                    <div className="h-2.5 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                      <div
                        className={`h-full rounded-full transition-all ${
                          cls.avgQuizScorePct === null
                            ? "bg-slate-400"
                            : cls.avgQuizScorePct >= 75
                              ? "bg-teal-500"
                              : cls.avgQuizScorePct >= 50
                                ? "bg-amber-500"
                                : "bg-rose-500"
                        }`}
                        style={{ width: `${Math.min(100, Math.round(cls.avgQuizScorePct ?? 0))}%` }}
                      />
                    </div>
                  </div>

                  <div>
                    <div className="mb-1 flex items-center justify-between text-xs font-bold">
                      <span className="text-slate-600 dark:text-slate-300">Flash Card Participation</span>
                      <span className="text-navy dark:text-white">{formatPercent(cls.flashCardParticipationPct)}</span>
                    </div>
                    <div className="h-2.5 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                      <div
                        className="h-full rounded-full bg-violet-500 transition-all"
                        style={{ width: `${Math.min(100, Math.round(cls.flashCardParticipationPct ?? 0))}%` }}
                      />
                    </div>
                  </div>

                  <div>
                    <div className="mb-1 flex items-center justify-between text-xs font-bold">
                      <span className="text-slate-600 dark:text-slate-300">Practical Participation</span>
                      <span className="text-navy dark:text-white">{formatPercent(cls.practicalParticipationPct)}</span>
                    </div>
                    <div className="h-2.5 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                      <div
                        className="h-full rounded-full bg-cyan-500 transition-all"
                        style={{ width: `${Math.min(100, Math.round(cls.practicalParticipationPct ?? 0))}%` }}
                      />
                    </div>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </main>
  );
}
