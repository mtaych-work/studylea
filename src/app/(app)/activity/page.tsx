/*
 * Change history
 * - 2026-12-23: Scoped activity history, totals, and quiz scores to lessons visible to the signed-in role.
 * - 2026-12-15: Draft lessons are excluded from learner activity totals, quiz scores and recent activity; records are retained for restoration after re-publishing.
 * - 2026-12-13: Lesson links use the lesson urlKey instead of the internal id, so IDs are not shown in the address bar.
 */
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { redirect } from "next/navigation";
import Link from "next/link";
import prisma from "@/lib/prisma";
import { visibleLessonsWhereForSession } from "@/lib/tutor-classrooms";
import ThemeToggle from "@/components/ThemeToggle";
import { ArrowLeft, CheckCircle2, ClipboardCheck, Clock3, Code2, Coins, Layers } from "lucide-react";

export default async function LearningActivityPage() {
  const session = await getServerSession(authOptions);
  if (!session) redirect("/login");
  const lessonWhere = visibleLessonsWhereForSession(session);
  const [history, completed, totalLessons, exploredCount, quizAttempts, rawCoinTransactions, assignedFlashCards, visibleLessons, assignedPracticals] = await Promise.all([
    prisma.progress.findMany({ where: { userId: session.user.id, lesson: lessonWhere }, include: { lesson: { include: { category: { select: { name: true } } } }, }, orderBy: { createdAt: "desc" }, take: 30 }),
    prisma.progress.count({ where: { userId: session.user.id, completed: true, lesson: lessonWhere } }),
    prisma.lesson.count({ where: lessonWhere }),
    prisma.progress.count({ where: { userId: session.user.id, lesson: lessonWhere } }),
    prisma.quizAttempt.findMany({ where: { userId: session.user.id, lesson: lessonWhere }, select: { lessonId: true, score: true, totalQuestions: true, lesson: { select: { title: true, urlKey: true } } }, orderBy: { completedAt: "desc" } }),
    prisma.coinTransaction.findMany({ where: { userId: session.user.id }, include: { classroom: { select: { name: true } } }, orderBy: { createdAt: "desc" } }),
    prisma.classroomFlashCard.findMany({
      where: {
        isActive: true,
        flashCardDeck: { status: "PUBLISHED" },
        classroom: { members: { some: { userId: session.user.id, status: "ACTIVE" } } },
      },
      include: {
        flashCardDeck: { select: { id: true, title: true } },
        classroom: { select: { id: true, name: true } },
      },
      orderBy: { assignedAt: "asc" },
    }),
    prisma.lesson.findMany({ where: lessonWhere, select: { id: true } }),
    prisma.codingPractical.findMany({
      where:
        session.user.role?.toUpperCase() === "ADMIN"
          ? { status: "PUBLISHED" }
          : session.user.role?.toUpperCase() === "TUTOR"
            ? { createdById: session.user.id, status: "PUBLISHED" }
            : {
                status: "PUBLISHED",
                classrooms: {
                  some: {
                    isActive: true,
                    classroom: { members: { some: { userId: session.user.id, status: "ACTIVE" } } },
                  },
                },
              },
      select: { id: true, exerciseNumber: true, title: true, solutionsReleased: true },
      orderBy: { exerciseNumber: "asc" },
    }),
  ]);

  const visibleLessonNotes = new Set(visibleLessons.map((l) => `lesson:${l.id}`));
  const coinTransactions = rawCoinTransactions.filter((tx) => {
    if (tx.source === "LESSON" && tx.note && !visibleLessonNotes.has(tx.note)) return false;
    return true;
  });

  const deckIds = Array.from(new Set(assignedFlashCards.map((f) => f.flashCardDeckId)));
  const classroomIds = Array.from(new Set(assignedFlashCards.map((f) => f.classroomId)));
  const flashCardAttempts = deckIds.length > 0 && classroomIds.length > 0
    ? await prisma.flashCardAttempt.findMany({
        where: {
          userId: session.user.id,
          classroomId: { in: classroomIds },
          flashCardDeckId: { in: deckIds },
        },
        select: { classroomId: true, flashCardDeckId: true, isCorrect: true, createdAt: true },
        orderBy: { createdAt: "desc" },
      })
    : [];
  const flashCardCorrectCount = flashCardAttempts.filter((a) => a.isCorrect).length;
  const flashCardAccuracy = flashCardAttempts.length > 0 ? Math.round((flashCardCorrectCount / flashCardAttempts.length) * 100) : 0;

  const inProgressCount = Math.max(0, exploredCount - completed);
  const percent = totalLessons ? Math.round((completed / totalLessons) * 100) : 0;

  let totalCoins = 0;
  let lessonCoinsEarned = 0;
  let diyQuizCoinsEarned = 0;
  let flashCardCoinsEarned = 0;
  let practicalCoinsEarned = 0;
  const practicalDownloadNotes = new Set<string>();
  const practicalExNotes = new Set<string>();
  const practicalSolNotes = new Set<string>();
  for (const tx of coinTransactions) {
    totalCoins += tx.coins;
    if (tx.source === "LESSON") lessonCoinsEarned += tx.coins;
    else if (tx.source === "DIY_QUIZ") diyQuizCoinsEarned += tx.coins;
    else if (tx.source === "FLASHCARD") flashCardCoinsEarned += tx.coins;
    else if (tx.source === "PRACTICAL") {
      practicalCoinsEarned += tx.coins;
      if (tx.note) {
        practicalDownloadNotes.add(tx.note);
        if (tx.note.endsWith(":solutions")) practicalSolNotes.add(tx.note);
        else practicalExNotes.add(tx.note);
      }
    }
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

  // One entry per quiz lesson with its best score; attempts are newest first, so ties keep the latest attempt.
  const quizBests = new Map<string, { title: string; urlKey: string; score: number; totalQuestions: number; attempts: number }>();
  for (const attempt of quizAttempts) {
    const previous = quizBests.get(attempt.lessonId);
    const best = previous && previous.score * attempt.totalQuestions >= attempt.score * previous.totalQuestions
      ? previous
      : { score: attempt.score, totalQuestions: attempt.totalQuestions };
    quizBests.set(attempt.lessonId, { title: attempt.lesson.title, urlKey: attempt.lesson.urlKey, ...best, attempts: (previous?.attempts ?? 0) + 1 });
  }
  const quizList = Array.from(quizBests.entries());

  return (
    <main className="min-h-screen bg-[#f5f7f2] dark:bg-[#101a1a]">
      <header className="sticky top-0 z-20 border-b border-gray-200 bg-white/85 backdrop-blur-xl dark:border-white/10 dark:bg-[#172625]/90"><div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6"><Link href="/dashboard" className="inline-flex items-center gap-2 text-sm font-semibold text-gray-600 hover:text-teal-700 dark:text-slate-300 dark:hover:text-teal-300"><ArrowLeft className="h-4 w-4" />Dashboard</Link><span className="font-bold text-gray-900 dark:text-white">Learning activity</span><ThemeToggle /></div></header>
      <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 sm:py-10">
        <div className="mb-8"><p className="text-sm font-extrabold uppercase tracking-[.16em] text-teal-700 dark:text-teal-300">Your progress</p><h1 className="mt-1 text-3xl font-black tracking-tight text-gray-900 dark:text-white">My Learning Activity</h1><p className="mt-2 text-sm text-gray-600 dark:text-slate-300">Track your lessons, quizzes, flash cards, practicals, and coins in one place.</p></div>
        <div className="mb-8 grid grid-cols-2 gap-4 lg:grid-cols-5">
          <div className="rounded-2xl border border-emerald-400 bg-emerald-200 p-5 dark:border-white/10 dark:bg-slate-800"><div className="flex items-center gap-2 text-sm text-gray-700 dark:text-slate-400"><CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-300"/>Lessons completed</div><p className="mt-2 text-3xl font-black text-gray-900 dark:text-white">{completed}<span className="ml-1 text-lg font-bold text-gray-600 dark:text-slate-400">/ {totalLessons}</span></p><p className="mt-1 text-xs text-gray-700 dark:text-slate-400">{percent}% complete{inProgressCount > 0 ? ` · ${inProgressCount} in progress` : ""}</p></div>
          <div className="rounded-2xl border border-violet-400 bg-violet-200 p-5 dark:border-white/10 dark:bg-slate-800"><div className="flex items-center gap-2 text-sm text-gray-700 dark:text-slate-400"><ClipboardCheck className="h-4 w-4 text-violet-700 dark:text-violet-300"/>Quizzes completed</div><p className="mt-2 text-3xl font-black text-gray-900 dark:text-white">{quizList.length}</p><p className="mt-1 text-xs text-gray-700 dark:text-slate-400">{quizAttempts.length} {quizAttempts.length === 1 ? "attempt" : "attempts"}</p></div>
          <div className="rounded-2xl border border-teal-400 bg-teal-200 p-5 dark:border-white/10 dark:bg-slate-800"><div className="flex items-center gap-2 text-sm text-gray-700 dark:text-slate-400"><Layers className="h-4 w-4 text-teal-700 dark:text-teal-300"/>Flash cards practiced</div><p className="mt-2 text-3xl font-black text-gray-900 dark:text-white">{flashCardCorrectCount}<span className="ml-1 text-lg font-bold text-gray-600 dark:text-slate-400">/ {flashCardAttempts.length}</span></p><p className="mt-1 text-xs text-gray-700 dark:text-slate-400">{flashCardAttempts.length > 0 ? `${flashCardAccuracy}% accuracy` : "No attempts yet"}</p></div>
          <div className="rounded-2xl border border-cyan-400 bg-cyan-200 p-5 dark:border-white/10 dark:bg-slate-800"><div className="flex items-center gap-2 text-sm text-gray-700 dark:text-slate-400"><Code2 className="h-4 w-4 text-cyan-700 dark:text-cyan-300"/>Practicals downloaded</div><p className="mt-2 text-3xl font-black text-gray-900 dark:text-white">{practicalDownloadNotes.size}</p><p className="mt-1 text-xs text-gray-700 dark:text-slate-400">{practicalExNotes.size} ex · {practicalSolNotes.size} sol</p></div>
          <div className="rounded-2xl border border-amber-400 bg-amber-200 p-5 dark:border-white/10 dark:bg-slate-800"><div className="flex items-center gap-2 text-sm text-gray-700 dark:text-slate-400"><Coins className="h-4 w-4 text-amber-600 dark:text-amber-300"/>Total coins collected</div><p className="mt-2 text-3xl font-black text-gray-900 dark:text-white">{totalCoins}</p><p className="mt-1 text-xs text-gray-700 dark:text-slate-400">Lessons, DIY quizzes, flash cards &amp; practicals</p></div>
        </div>
        <section className="mb-8 rounded-3xl border border-sky-400 bg-sky-200 p-6 shadow-sm dark:border-white/10 dark:bg-slate-800 sm:p-8"><div className="mb-5 flex items-center gap-2"><Clock3 className="h-5 w-5 text-teal-700 dark:text-teal-300"/><h2 className="text-xl font-black text-gray-900 dark:text-white">Recent activity</h2></div>
          {history.length ? <div className="divide-y divide-gray-100 dark:divide-white/10">{history.map((item) => <Link key={item.id} href={`/lessons/${item.lesson.urlKey}`} className="flex items-center justify-between gap-4 py-4 first:pt-0 last:pb-0"><div className="min-w-0"><p className="truncate font-semibold text-gray-900 dark:text-white">{item.lesson.title}</p><p className="mt-1 text-sm text-gray-700 dark:text-slate-400">{item.lesson.category.name} · {item.completed ? "Completed" : "In progress"}</p></div><span className={`shrink-0 rounded-full px-3 py-1 text-sm font-bold ${item.completed ? "bg-emerald-200 text-emerald-800 dark:bg-emerald-300/10 dark:text-emerald-200" : "bg-teal-200 text-teal-800 dark:bg-teal-300/10 dark:text-teal-200"}`}>{item.completed ? "Done" : "Continue"}</span></Link>)}</div> : <div className="rounded-2xl bg-gray-50 p-8 text-center dark:bg-white/5"><p className="font-semibold text-gray-900 dark:text-white">Your learning activity will show here.</p><Link href="/learn" className="mt-3 inline-flex text-sm font-bold text-teal-700 hover:underline dark:text-teal-300">Explore lessons →</Link></div>}
        </section>
        <section className="mb-8 rounded-3xl border border-violet-400 bg-violet-200 p-6 shadow-sm dark:border-white/10 dark:bg-slate-800 sm:p-8"><div className="mb-5 flex items-center gap-2"><ClipboardCheck className="h-5 w-5 text-violet-700 dark:text-violet-300"/><h2 className="text-xl font-black text-gray-900 dark:text-white">Quiz scores</h2></div>
          {quizList.length ? <div className="divide-y divide-gray-100 dark:divide-white/10">{quizList.map(([lessonId, quiz]) => <div key={lessonId} className="flex items-center justify-between gap-4 py-4 first:pt-0 last:pb-0"><div className="min-w-0"><p className="truncate font-semibold text-gray-900 dark:text-white"><Link className="underline underline-offset-2" href={`/lessons/${quiz.urlKey}`}>{quiz.title}</Link></p><p className="mt-1 text-sm text-gray-700 dark:text-slate-400">Best score · {quiz.attempts} {quiz.attempts === 1 ? "attempt" : "attempts"}</p></div><span className="shrink-0 rounded-full bg-violet-300 px-3 py-1 text-sm font-bold text-violet-900 dark:bg-violet-300/10 dark:text-violet-200">{quiz.score}/{quiz.totalQuestions}</span></div>)}</div> : <p className="rounded-2xl bg-gray-50 p-6 text-center text-sm text-gray-700 dark:bg-white/5 dark:text-slate-400">Quiz scores will show here after you submit a lesson quiz.</p>}
        </section>
        <section className="mb-8 rounded-3xl border border-teal-400 bg-teal-100 p-6 shadow-sm dark:border-white/10 dark:bg-slate-800 sm:p-8">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2"><Layers className="h-5 w-5 text-teal-700 dark:text-teal-300"/><h2 className="text-xl font-black text-gray-900 dark:text-white">Flash card progress</h2></div>
            <span className="text-xs font-bold text-gray-700 dark:text-slate-300">{flashCardCorrectCount}/{flashCardAttempts.length} correct</span>
          </div>
          {assignedFlashCards.length ? (
            <div className="space-y-3">
              {assignedFlashCards.map(({ flashCardDeck, classroom }) => {
                const deckAttempts = flashCardAttempts.filter((a) => a.classroomId === classroom.id && a.flashCardDeckId === flashCardDeck.id);
                const deckCorrect = deckAttempts.filter((a) => a.isCorrect).length;
                const deckPct = deckAttempts.length > 0 ? Math.round((deckCorrect / deckAttempts.length) * 100) : 0;
                const lastPracticed = deckAttempts[0]?.createdAt ?? null;
                return (
                  <Link key={`${classroom.id}-${flashCardDeck.id}`} href={`/classes/${classroom.id}/flashcards`} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-teal-300 bg-white/80 px-4 py-3 transition hover:border-teal-500 dark:border-white/10 dark:bg-white/[0.03]">
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-gray-900 dark:text-white">{flashCardDeck.title}</p>
                      <p className="mt-0.5 text-xs text-gray-600 dark:text-slate-400">
                        {classroom.name} · {deckAttempts.length > 0 ? `${deckCorrect}/${deckAttempts.length} correct (${deckPct}%) · Last practiced ${new Date(lastPracticed!).toLocaleString()}` : "Not practiced yet"}
                      </p>
                    </div>
                    <span className="shrink-0 rounded-full bg-teal-200 px-3 py-1 text-xs font-bold text-teal-900 dark:bg-teal-400/15 dark:text-teal-200">{deckAttempts.length > 0 ? `${deckPct}%` : "Practice"}</span>
                  </Link>
                );
              })}
            </div>
          ) : (
            <p className="rounded-2xl bg-white/70 p-5 text-center text-sm text-gray-700 dark:bg-white/5 dark:text-slate-400">No published flash card decks are assigned to your classrooms yet.</p>
          )}
        </section>
        <section className="mb-8 rounded-3xl border border-cyan-400 bg-cyan-100 p-6 shadow-sm dark:border-cyan-400/20 dark:bg-slate-800 sm:p-8">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Code2 className="h-5 w-5 text-cyan-700 dark:text-cyan-300" />
              <h2 className="text-xl font-black text-gray-900 dark:text-white">Coding practicals progress</h2>
            </div>
            <span className="rounded-full bg-cyan-200 px-3 py-1 text-xs font-black text-cyan-950 dark:bg-cyan-400/20 dark:text-cyan-200">
              {assignedPracticals.filter((p) => practicalDownloadNotes.has(`practical:${p.id}:exercises`) || practicalDownloadNotes.has(`practical:${p.id}:solutions`)).length}/{assignedPracticals.length} downloaded
            </span>
          </div>
          {assignedPracticals.length > 0 ? (
            <div className="divide-y divide-cyan-300/60 dark:divide-white/10">
              {assignedPracticals.map((practical) => {
                const exDone = practicalDownloadNotes.has(`practical:${practical.id}:exercises`);
                const solDone = practicalDownloadNotes.has(`practical:${practical.id}:solutions`);
                return (
                  <div key={practical.id} className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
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
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="rounded-2xl bg-white/70 p-5 text-center text-sm text-gray-700 dark:bg-white/5 dark:text-slate-400">
              No published coding practicals yet.
            </p>
          )}
        </section>
        <section className="rounded-3xl border border-amber-400 bg-amber-100 p-6 shadow-sm dark:border-amber-400/20 dark:bg-slate-800 sm:p-8">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2"><Coins className="h-5 w-5 text-amber-600 dark:text-amber-300"/><h2 className="text-xl font-black text-gray-900 dark:text-white">Coin collection status</h2></div>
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
              <p className="mb-2 text-xs font-extrabold uppercase tracking-wider text-amber-900 dark:text-amber-200">Recent coin rewards</p>
              <div className="divide-y divide-amber-300/60 dark:divide-white/10">
                {coinTransactions.slice(0, 10).map((tx) => (
                  <div key={tx.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
                    <div className="min-w-0">
                      <span className="font-semibold text-gray-900 dark:text-white">{coinSourceLabel(tx.source, tx.note)}</span>
                      <span className="ml-2 text-xs text-gray-600 dark:text-slate-400">{tx.classroom.name} · {new Date(tx.createdAt).toLocaleString()}</span>
                    </div>
                    <span className="shrink-0 rounded-full bg-amber-300/80 px-2.5 py-0.5 text-xs font-black text-amber-950 dark:bg-amber-400/20 dark:text-amber-200">
                      +{tx.coins} {tx.coins === 1 ? "coin" : "coins"}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <p className="rounded-2xl bg-white/70 p-5 text-center text-sm text-gray-700 dark:bg-white/5 dark:text-slate-400">Complete lessons, DIY practice quizzes, or flash cards to start collecting coins.</p>
          )}
        </section>
      </div>
    </main>
  );
}
