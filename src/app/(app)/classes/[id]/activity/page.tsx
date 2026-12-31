// Change history
// - 2026-12-17: Created module-scoped My activity page with progress, quiz score, and recent activity data limited to this module.

import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { BookOpen, Brain, CheckCircle2, ClipboardCheck, Clock3, Code2, Coins, Layers, Target } from "lucide-react";
import prisma from "@/lib/prisma";
import { ModuleShell } from "@/components/ModuleShell";
import { getActiveStudentModule, moduleLessonsWhere } from "@/lib/student-modules";

/**
 * Module-scoped My activity space.
 * Replicates the learner activity dashboard using only lessons, quizzes, and
 * challenges connected to this module.
 */
export default async function ModuleActivityPage({ params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions);
  if (!session) redirect("/login");

  const classroom = await getActiveStudentModule(session.user.id, params.id);
  if (!classroom) notFound();

  const moduleLessons = await prisma.lesson.findMany({
    where: moduleLessonsWhere(params.id),
    select: { id: true, categoryId: true },
  });
  const categoryIds = Array.from(new Set(moduleLessons.map((lesson) => lesson.categoryId)));
  // Brain breaks belong to the module when attached to its lessons or to one of its lesson categories.
  const challengeScope = categoryIds.length
    ? { OR: [{ lesson: moduleLessonsWhere(params.id) }, { lessonId: null, categoryId: { in: categoryIds } }] }
    : { lesson: moduleLessonsWhere(params.id) };

  const moduleLessonNotes = new Set(moduleLessons.map((lesson) => `lesson:${lesson.id}`));

  const [history, completed, totalLessons, exploredCount, quizAttempts, classroomQuizAttempts, customQuizAttempts, challengesAnswered, challengesCorrect, rawCoinTransactions, assignedFlashCards, assignedPracticals] = await Promise.all([
    prisma.progress.findMany({
      where: { userId: session.user.id, lesson: moduleLessonsWhere(params.id) },
      include: { lesson: { include: { category: { select: { name: true } } } } },
      orderBy: { createdAt: "desc" },
      take: 30,
    }),
    prisma.progress.count({
      where: { userId: session.user.id, completed: true, lesson: moduleLessonsWhere(params.id) },
    }),
    Promise.resolve(moduleLessons.length),
    prisma.progress.count({
      where: { userId: session.user.id, lesson: moduleLessonsWhere(params.id) },
    }),
    prisma.quizAttempt.findMany({
      where: { userId: session.user.id, lesson: moduleLessonsWhere(params.id) },
      select: { lessonId: true, score: true, totalQuestions: true, lesson: { select: { title: true, urlKey: true } } },
      orderBy: { completedAt: "desc" },
    }),
    prisma.classroomQuizAttempt.findMany({
      where: {
        userId: session.user.id,
        quiz: { status: "PUBLISHED", classrooms: { some: { classroomId: params.id, isActive: true } } },
      },
      select: {
        id: true,
        quizId: true,
        score: true,
        totalQuestions: true,
        completedAt: true,
        quiz: { select: { title: true } },
      },
      orderBy: { completedAt: "desc" },
    }),
    prisma.studentCustomQuizAttempt.findMany({
      where: {
        userId: session.user.id,
        customQuiz: { classroomId: params.id },
      },
      select: {
        id: true,
        customQuizId: true,
        score: true,
        totalQuestions: true,
        completedAt: true,
        customQuiz: { select: { title: true } },
      },
      orderBy: { completedAt: "desc" },
    }),
    prisma.challengeAttempt.count({
      where: { userId: session.user.id, brainBreak: challengeScope },
    }),
    prisma.challengeAttempt.count({
      where: { userId: session.user.id, correct: true, brainBreak: challengeScope },
    }),
    prisma.coinTransaction.findMany({
      where: { userId: session.user.id, classroomId: params.id },
      orderBy: { createdAt: "desc" },
    }),
    prisma.classroomFlashCard.findMany({
      where: { classroomId: params.id, isActive: true, flashCardDeck: { status: "PUBLISHED" } },
      include: { flashCardDeck: { select: { id: true, title: true } } },
      orderBy: { assignedAt: "asc" },
    }),
    prisma.classroomCodingPractical.findMany({
      where: { classroomId: params.id, isActive: true, practical: { status: "PUBLISHED" } },
      include: {
        practical: {
          select: { id: true, exerciseNumber: true, title: true, solutionsReleased: true },
        },
      },
      orderBy: { practical: { exerciseNumber: "asc" } },
    }),
  ]);

  const flashCardDeckIds = assignedFlashCards.map((f) => f.flashCardDeckId);
  const flashCardAttempts = flashCardDeckIds.length > 0
    ? await prisma.flashCardAttempt.findMany({
        where: {
          userId: session.user.id,
          classroomId: params.id,
          flashCardDeckId: { in: flashCardDeckIds },
        },
        select: { flashCardDeckId: true, isCorrect: true, createdAt: true },
        orderBy: { createdAt: "desc" },
      })
    : [];
  const flashCardCorrectCount = flashCardAttempts.filter((a) => a.isCorrect).length;

  const coinTransactions = rawCoinTransactions.filter((tx) => {
    if (tx.source === "LESSON" && tx.note && !moduleLessonNotes.has(tx.note)) return false;
    return true;
  });

  let totalCoins = 0;
  let lessonCoinsEarned = 0;
  let diyQuizCoinsEarned = 0;
  let flashCardCoinsEarned = 0;
  let practicalCoinsEarned = 0;
  for (const tx of coinTransactions) {
    totalCoins += tx.coins;
    if (tx.source === "LESSON") lessonCoinsEarned += tx.coins;
    else if (tx.source === "DIY_QUIZ") diyQuizCoinsEarned += tx.coins;
    else if (tx.source === "FLASHCARD") flashCardCoinsEarned += tx.coins;
    else if (tx.source === "PRACTICAL") practicalCoinsEarned += tx.coins;
  }
  const coinSourceLabel = (source: string, note?: string | null) =>
    source === "LESSON"
      ? "Lesson completed"
      : source === "DIY_QUIZ"
        ? "DIY practice quiz"
        : source === "FLASHCARD"
          ? "Flash cards"
          : source === "PRACTICAL"
            ? note?.endsWith(":solutions")
              ? "Practical solutions download"
              : "Practical exercises download"
            : source;

  const percent = totalLessons ? Math.round((completed / totalLessons) * 100) : 0;

  // One entry per lesson quiz with its best score; attempts are newest first, so ties keep the latest attempt.
  const lessonQuizBests = new Map<string, { title: string; urlKey: string; score: number; totalQuestions: number; attempts: number }>();
  for (const attempt of quizAttempts) {
    const previous = lessonQuizBests.get(attempt.lessonId);
    const best = previous && previous.score * attempt.totalQuestions >= attempt.score * previous.totalQuestions
      ? previous
      : { score: attempt.score, totalQuestions: attempt.totalQuestions };
    lessonQuizBests.set(attempt.lessonId, {
      title: attempt.lesson.title,
      urlKey: attempt.lesson.urlKey,
      ...best,
      attempts: (previous?.attempts ?? 0) + 1,
    });
  }
  const lessonQuizList = Array.from(lessonQuizBests.entries());

  // One best score per module classroom quiz, keeping the latest attemptId for report review.
  const classroomQuizBests = new Map<string, { quizId: string; latestAttemptId: string; title: string; score: number; totalQuestions: number; attempts: number }>();
  for (const attempt of classroomQuizAttempts) {
    const previous = classroomQuizBests.get(attempt.quizId);
    const best = previous && previous.score * attempt.totalQuestions >= attempt.score * previous.totalQuestions
      ? previous
      : { score: attempt.score, totalQuestions: attempt.totalQuestions };
    classroomQuizBests.set(attempt.quizId, {
      quizId: attempt.quizId,
      latestAttemptId: previous?.latestAttemptId ?? attempt.id,
      title: attempt.quiz.title,
      ...best,
      attempts: (previous?.attempts ?? 0) + 1,
    });
  }
  const classroomQuizList = Array.from(classroomQuizBests.values());
  const quizCompletedCount = lessonQuizList.length + classroomQuizList.length;
  const quizAttemptCount = quizAttempts.length + classroomQuizAttempts.length + customQuizAttempts.length;
  const inProgressCount = Math.max(0, exploredCount - completed);
  const flashCardAccuracy = flashCardAttempts.length > 0 ? Math.round((flashCardCorrectCount / flashCardAttempts.length) * 100) : 0;
  const accuracy = challengesAnswered ? Math.round((challengesCorrect / challengesAnswered) * 100) : 0;

  const practicalDownloadNotes = new Set(
    coinTransactions.filter((tx) => tx.source === "PRACTICAL" && tx.note).map((tx) => tx.note as string),
  );
  const practicalExCount = assignedPracticals.filter(({ practical }) =>
    practicalDownloadNotes.has(`practical:${practical.id}:exercises`),
  ).length;
  const practicalSolCount = assignedPracticals.filter(({ practical }) =>
    practicalDownloadNotes.has(`practical:${practical.id}:solutions`),
  ).length;
  const practicalsDownloadedCount = assignedPracticals.filter(({ practical }) =>
    practicalDownloadNotes.has(`practical:${practical.id}:exercises`) ||
    practicalDownloadNotes.has(`practical:${practical.id}:solutions`),
  ).length;

  return (
    <ModuleShell classroom={classroom} active="activity">
      <div className="mb-8">
        <p className="text-sm font-extrabold uppercase tracking-[.16em] text-teal-700 dark:text-teal-300">Your progress</p>
        <h1 className="mt-1 text-3xl font-black tracking-tight text-gray-900 dark:text-white">My activity in {classroom.name}</h1>
        <p className="mt-2 text-sm text-gray-600 dark:text-slate-300">
          Track your lessons, quizzes, flash cards, practicals, and coins in this classroom.
        </p>
      </div>

      <div className="mb-8 grid grid-cols-2 gap-4 lg:grid-cols-5">
        <div className="rounded-2xl border border-emerald-400 bg-emerald-200 p-5 dark:border-white/10 dark:bg-slate-800">
          <div className="flex items-center gap-2 text-sm text-gray-700 dark:text-slate-400"><CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-300" />Lessons completed</div>
          <p className="mt-2 text-3xl font-black text-gray-900 dark:text-white">{completed}<span className="ml-1 text-lg font-bold text-gray-600 dark:text-slate-400">/ {totalLessons}</span></p>
          <p className="mt-1 text-xs text-gray-700 dark:text-slate-400">{percent}% complete{inProgressCount > 0 ? ` · ${inProgressCount} in progress` : ""}</p>
        </div>
        <div className="rounded-2xl border border-violet-400 bg-violet-200 p-5 dark:border-white/10 dark:bg-slate-800">
          <div className="flex items-center gap-2 text-sm text-gray-700 dark:text-slate-400"><ClipboardCheck className="h-4 w-4 text-violet-700 dark:text-violet-300" />Quizzes completed</div>
          <p className="mt-2 text-3xl font-black text-gray-900 dark:text-white">{quizCompletedCount}</p>
          <p className="mt-1 text-xs text-gray-700 dark:text-slate-400">{quizAttemptCount} {quizAttemptCount === 1 ? "attempt" : "attempts"}</p>
        </div>
        <div className="rounded-2xl border border-teal-400 bg-teal-200 p-5 dark:border-white/10 dark:bg-slate-800">
          <div className="flex items-center gap-2 text-sm text-gray-700 dark:text-slate-400"><Layers className="h-4 w-4 text-teal-700 dark:text-teal-300" />Flash cards practiced</div>
          <p className="mt-2 text-3xl font-black text-gray-900 dark:text-white">{flashCardCorrectCount}<span className="ml-1 text-lg font-bold text-gray-600 dark:text-slate-400">/ {flashCardAttempts.length}</span></p>
          <p className="mt-1 text-xs text-gray-700 dark:text-slate-400">{flashCardAttempts.length > 0 ? `${flashCardAccuracy}% accuracy` : "No attempts yet"}</p>
        </div>
        <div className="rounded-2xl border border-cyan-400 bg-cyan-200 p-5 dark:border-white/10 dark:bg-slate-800">
          <div className="flex items-center gap-2 text-sm text-gray-700 dark:text-slate-400"><Code2 className="h-4 w-4 text-cyan-700 dark:text-cyan-300" />Practicals downloaded</div>
          <p className="mt-2 text-3xl font-black text-gray-900 dark:text-white">{practicalsDownloadedCount}<span className="ml-1 text-lg font-bold text-gray-600 dark:text-slate-400">/ {assignedPracticals.length}</span></p>
          <p className="mt-1 text-xs text-gray-700 dark:text-slate-400">{practicalExCount} ex · {practicalSolCount} sol</p>
        </div>
        <div className="rounded-2xl border border-amber-400 bg-amber-200 p-5 dark:border-white/10 dark:bg-slate-800">
          <div className="flex items-center gap-2 text-sm text-gray-700 dark:text-slate-400"><Coins className="h-4 w-4 text-amber-600 dark:text-amber-300" />Total coins collected</div>
          <p className="mt-2 text-3xl font-black text-gray-900 dark:text-white">{totalCoins}</p>
          <p className="mt-1 text-xs text-gray-700 dark:text-slate-400">Lessons, DIY quizzes, flash cards &amp; practicals</p>
        </div>
      </div>

      <section className="mb-8 rounded-3xl border border-sky-400 bg-sky-200 p-6 shadow-sm dark:border-white/10 dark:bg-slate-800 sm:p-8">
        <div className="mb-5 flex items-center gap-2">
          <Clock3 className="h-5 w-5 text-teal-700 dark:text-teal-300" />
          <h2 className="text-xl font-black text-gray-900 dark:text-white">Recent activity</h2>
        </div>
        {history.length ? (
          <div className="divide-y divide-gray-100 dark:divide-white/10">
            {history.map((item) => (
              <Link key={item.id} href={`/lessons/${item.lesson.urlKey}?module=${classroom.id}`} className="flex items-center justify-between gap-4 py-4 first:pt-0 last:pb-0">
                <div className="min-w-0">
                  <p className="truncate font-semibold text-gray-900 dark:text-white">{item.lesson.title}</p>
                  <p className="mt-1 text-sm text-gray-700 dark:text-slate-400">{item.lesson.category.name} · {item.completed ? "Completed" : "In progress"}</p>
                </div>
                <span className={`shrink-0 rounded-full px-3 py-1 text-sm font-bold ${item.completed ? "bg-emerald-200 text-emerald-800 dark:bg-emerald-300/10 dark:text-emerald-200" : "bg-teal-200 text-teal-800 dark:bg-teal-300/10 dark:text-teal-200"}`}>{item.completed ? "Done" : "Continue"}</span>
              </Link>
            ))}
          </div>
        ) : (
          <div className="rounded-2xl bg-gray-50 p-8 text-center dark:bg-white/5">
            <p className="font-semibold text-gray-900 dark:text-white">Your learning activity in this module will show here.</p>
            <Link href={`/classes/${classroom.id}/learn`} className="mt-3 inline-flex text-sm font-bold text-teal-700 hover:underline dark:text-teal-300">
              Explore module lessons →
            </Link>
          </div>
        )}
      </section>

      <section className="mb-8 rounded-3xl border border-violet-400 bg-violet-200 p-6 shadow-sm dark:border-white/10 dark:bg-slate-800 sm:p-8">
        <div className="mb-5 flex items-center gap-2">
          <ClipboardCheck className="h-5 w-5 text-violet-700 dark:text-violet-300" />
          <h2 className="text-xl font-black text-gray-900 dark:text-white">Quiz scores</h2>
        </div>
        {lessonQuizList.length || classroomQuizList.length || customQuizAttempts.length ? (
          <div className="space-y-6">
            {lessonQuizList.length > 0 && (
              <div className="divide-y divide-gray-100 dark:divide-white/10">
                {lessonQuizList.map(([lessonId, quiz]) => (
                  <div key={lessonId} className="flex items-center justify-between gap-4 py-4 first:pt-0 last:pb-0">
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-gray-900 dark:text-white">
                        <Link className="underline underline-offset-2" href={`/lessons/${quiz.urlKey}?module=${classroom.id}`}>{quiz.title}</Link>
                      </p>
                      <p className="mt-1 text-sm text-gray-700 dark:text-slate-400">Lesson quiz · best of {quiz.attempts} {quiz.attempts === 1 ? "attempt" : "attempts"}</p>
                    </div>
                    <span className="shrink-0 rounded-full bg-violet-300 px-3 py-1 text-sm font-bold text-violet-900 dark:bg-violet-300/10 dark:text-violet-200">{quiz.score}/{quiz.totalQuestions}</span>
                  </div>
                ))}
              </div>
            )}
            {classroomQuizList.length > 0 && (
              <div className="divide-y divide-gray-100 dark:divide-white/10">
                {classroomQuizList.map((quiz) => (
                  <div key={quiz.quizId} className="flex flex-wrap items-center justify-between gap-4 py-4 first:pt-0 last:pb-0">
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-gray-900 dark:text-white">
                        <Link className="underline underline-offset-2" href={`/classes/${classroom.id}/activity/quizzes/${quiz.latestAttemptId}`}>{quiz.title}</Link>
                      </p>
                      <p className="mt-1 text-sm text-gray-700 dark:text-slate-400">Module quiz · best of {quiz.attempts} {quiz.attempts === 1 ? "attempt" : "attempts"}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Link
                        href={`/classes/${classroom.id}/activity/quizzes/${quiz.latestAttemptId}`}
                        className="rounded-lg border border-violet-300 bg-white px-2.5 py-1 text-xs font-bold text-violet-900 hover:bg-violet-50 dark:border-white/15 dark:bg-slate-900 dark:text-violet-200"
                      >
                        Review report
                      </Link>
                      <span className="shrink-0 rounded-full bg-violet-300 px-3 py-1 text-sm font-bold text-violet-900 dark:bg-violet-300/10 dark:text-violet-200">{quiz.score}/{quiz.totalQuestions}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
            {classroomQuizAttempts.length > 0 && (
              <div className="border-t border-violet-300/60 pt-4 dark:border-white/10">
                <p className="mb-2 text-xs font-extrabold uppercase tracking-wider text-violet-900 dark:text-violet-200">
                  All recent quiz attempts
                </p>
                <div className="divide-y divide-gray-100 dark:divide-white/10">
                  {classroomQuizAttempts.slice(0, 10).map((attempt) => (
                    <div key={attempt.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
                      <div className="min-w-0">
                        <span className="font-semibold text-gray-900 dark:text-white">{attempt.quiz.title}</span>
                        <span className="ml-2 text-xs text-gray-600 dark:text-slate-400">
                          {new Date(attempt.completedAt).toLocaleString()}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-violet-900 dark:text-violet-200">
                          {attempt.score}/{attempt.totalQuestions}
                        </span>
                        <Link
                          href={`/classes/${classroom.id}/activity/quizzes/${attempt.id}`}
                          className="rounded-lg bg-violet-700 px-2.5 py-1 text-xs font-bold text-white hover:bg-violet-800"
                        >
                          View report
                        </Link>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
            {customQuizAttempts.length > 0 && (
              <div className="border-t border-violet-300/60 pt-4 dark:border-white/10">
                <p className="mb-2 text-xs font-extrabold uppercase tracking-wider text-violet-900 dark:text-violet-200">
                  Custom practice quiz attempts
                </p>
                <div className="divide-y divide-gray-100 dark:divide-white/10">
                  {customQuizAttempts.slice(0, 10).map((attempt) => (
                    <div key={attempt.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
                      <div className="min-w-0">
                        <span className="font-semibold text-gray-900 dark:text-white">{attempt.customQuiz.title}</span>
                        <span className="ml-2 text-xs text-gray-600 dark:text-slate-400">
                          {new Date(attempt.completedAt).toLocaleString()}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-violet-900 dark:text-violet-200">
                          {attempt.score}/{attempt.totalQuestions}
                        </span>
                        <Link
                          href={`/classes/${classroom.id}/activity/custom-quizzes/${attempt.id}`}
                          className="rounded-lg bg-violet-700 px-2.5 py-1 text-xs font-bold text-white hover:bg-violet-800"
                        >
                          View report
                        </Link>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : (
          <p className="rounded-2xl bg-gray-50 p-6 text-center text-sm text-gray-700 dark:bg-white/5 dark:text-slate-400">
            Quiz scores will show here after you submit a lesson or module quiz.
          </p>
        )}
      </section>

      <section className="mb-8 rounded-3xl border border-teal-400 bg-white p-6 shadow-sm dark:border-white/10 dark:bg-slate-800 sm:p-8">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Layers className="h-5 w-5 text-teal-700 dark:text-teal-300" />
            <h2 className="text-xl font-black text-gray-900 dark:text-white">
              Flash card progress
            </h2>
          </div>
          <span className="text-xs font-bold text-slate-600 dark:text-slate-300">
            {flashCardCorrectCount}/{flashCardAttempts.length} correct
          </span>
        </div>
        {assignedFlashCards.length > 0 ? (
          <div className="space-y-3">
            {assignedFlashCards.map(({ flashCardDeck }) => {
              const deckAttempts = flashCardAttempts.filter((a) => a.flashCardDeckId === flashCardDeck.id);
              const deckCorrect = deckAttempts.filter((a) => a.isCorrect).length;
              const deckPct = deckAttempts.length > 0 ? Math.round((deckCorrect / deckAttempts.length) * 100) : 0;
              const lastPracticed = deckAttempts[0]?.createdAt ?? null;
              return (
                <Link
                  key={flashCardDeck.id}
                  href={`/classes/${classroom.id}/flashcards`}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 transition hover:border-teal-400 dark:border-white/10 dark:bg-white/[0.03]"
                >
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-gray-900 dark:text-white">{flashCardDeck.title}</p>
                    <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                      {deckAttempts.length > 0
                        ? `${deckCorrect}/${deckAttempts.length} correct (${deckPct}%) · Last practiced ${new Date(lastPracticed!).toLocaleString()}`
                        : "Not practiced yet"}
                    </p>
                  </div>
                  <span className="shrink-0 rounded-full bg-teal-100 px-3 py-1 text-xs font-bold text-teal-800 dark:bg-teal-400/15 dark:text-teal-200">
                    {deckAttempts.length > 0 ? `${deckPct}%` : "Practice"}
                  </span>
                </Link>
              );
            })}
          </div>
        ) : (
          <p className="rounded-2xl bg-gray-50 p-6 text-center text-sm text-gray-700 dark:bg-white/5 dark:text-slate-400">
            No published flash card decks are assigned to this classroom yet.
          </p>
        )}
      </section>

      <section className="mb-8 rounded-3xl border border-cyan-400 bg-cyan-100 p-6 shadow-sm dark:border-cyan-400/20 dark:bg-slate-800 sm:p-8">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Code2 className="h-5 w-5 text-cyan-700 dark:text-cyan-300" />
            <h2 className="text-xl font-black text-gray-900 dark:text-white">Coding practicals progress</h2>
          </div>
          <span className="rounded-full bg-cyan-200 px-3 py-1 text-xs font-black text-cyan-950 dark:bg-cyan-400/20 dark:text-cyan-200">
            {practicalsDownloadedCount}/{assignedPracticals.length} downloaded
          </span>
        </div>
        {assignedPracticals.length > 0 ? (
          <div className="divide-y divide-cyan-300/60 dark:divide-white/10">
            {assignedPracticals.map(({ practical }) => {
              const exDone = practicalDownloadNotes.has(`practical:${practical.id}:exercises`);
              const solDone = practicalDownloadNotes.has(`practical:${practical.id}:solutions`);
              return (
                <Link
                  key={practical.id}
                  href={`/classes/${classroom.id}/practicals`}
                  className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                >
                  <p className="font-semibold text-gray-900 dark:text-white">
                    Practical_{String(practical.exerciseNumber).padStart(2, "0")}: {practical.title}
                  </p>
                  <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
                    <span className={`rounded-full px-2.5 py-0.5 ${exDone ? "bg-emerald-200 text-emerald-900 dark:bg-emerald-400/20 dark:text-emerald-200" : "bg-white/70 text-gray-600 dark:bg-white/10 dark:text-slate-300"}`}>
                      Exercises: {exDone ? "Downloaded" : "Pending"}
                    </span>
                    <span className={`rounded-full px-2.5 py-0.5 ${solDone ? "bg-indigo-200 text-indigo-900 dark:bg-indigo-400/20 dark:text-indigo-200" : "bg-white/70 text-gray-600 dark:bg-white/10 dark:text-slate-300"}`}>
                      Solutions: {solDone ? "Downloaded" : practical.solutionsReleased ? "Available" : "Locked"}
                    </span>
                  </div>
                </Link>
              );
            })}
          </div>
        ) : (
          <p className="rounded-2xl bg-white/70 p-5 text-center text-sm text-gray-700 dark:bg-white/5 dark:text-slate-400">
            No published coding practicals are assigned to this classroom yet.
          </p>
        )}
      </section>

      <section className="rounded-3xl border border-amber-400 bg-amber-100 p-6 shadow-sm dark:border-amber-400/20 dark:bg-slate-800 sm:p-8">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Coins className="h-5 w-5 text-amber-600 dark:text-amber-300" />
            <h2 className="text-xl font-black text-gray-900 dark:text-white">Coin collection status</h2>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400 bg-amber-200 px-3.5 py-1 text-sm font-black text-amber-950 dark:border-amber-400/40 dark:bg-amber-400/20 dark:text-amber-200">
            <Coins className="h-4 w-4 text-amber-600 dark:text-amber-300" />
            {totalCoins} {totalCoins === 1 ? "coin" : "coins"} total
          </span>
        </div>

        <div className="mb-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-2xl border border-amber-300 bg-white/80 p-4 dark:border-white/10 dark:bg-slate-900/60">
            <p className="text-xs font-bold uppercase tracking-wider text-gray-600 dark:text-slate-400">From Lessons</p>
            <p className="mt-1 text-2xl font-black text-gray-900 dark:text-white">{lessonCoinsEarned}</p>
          </div>
          <div className="rounded-2xl border border-amber-300 bg-white/80 p-4 dark:border-white/10 dark:bg-slate-900/60">
            <p className="text-xs font-bold uppercase tracking-wider text-gray-600 dark:text-slate-400">From DIY Quizzes</p>
            <p className="mt-1 text-2xl font-black text-gray-900 dark:text-white">{diyQuizCoinsEarned}</p>
          </div>
          <div className="rounded-2xl border border-amber-300 bg-white/80 p-4 dark:border-white/10 dark:bg-slate-900/60">
            <p className="text-xs font-bold uppercase tracking-wider text-gray-600 dark:text-slate-400">From Flash Cards</p>
            <p className="mt-1 text-2xl font-black text-gray-900 dark:text-white">{flashCardCoinsEarned}</p>
          </div>
          <div className="rounded-2xl border border-amber-300 bg-white/80 p-4 dark:border-white/10 dark:bg-slate-900/60">
            <p className="text-xs font-bold uppercase tracking-wider text-gray-600 dark:text-slate-400">From Practicals</p>
            <p className="mt-1 text-2xl font-black text-gray-900 dark:text-white">{practicalCoinsEarned}</p>
          </div>
        </div>

        {coinTransactions.length > 0 ? (
          <div>
            <p className="mb-2 text-xs font-extrabold uppercase tracking-wider text-amber-900 dark:text-amber-200">
              Recent coin rewards
            </p>
            <div className="divide-y divide-amber-300/60 dark:divide-white/10">
              {coinTransactions.slice(0, 10).map((tx) => (
                <div key={tx.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
                  <div className="min-w-0">
                    <span className="font-semibold text-gray-900 dark:text-white">{coinSourceLabel(tx.source, tx.note)}</span>
                    <span className="ml-2 text-xs text-gray-600 dark:text-slate-400">
                      {new Date(tx.createdAt).toLocaleString()}
                    </span>
                  </div>
                  <span className="shrink-0 rounded-full bg-amber-300/80 px-2.5 py-0.5 text-xs font-black text-amber-950 dark:bg-amber-400/20 dark:text-amber-200">
                    +{tx.coins} {tx.coins === 1 ? "coin" : "coins"}
                  </span>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <p className="rounded-2xl bg-white/70 p-5 text-center text-sm text-gray-700 dark:bg-white/5 dark:text-slate-400">
            Complete lessons, DIY practice quizzes, or flash cards to start collecting coins in this classroom.
          </p>
        )}
      </section>
    </ModuleShell>
  );
}
