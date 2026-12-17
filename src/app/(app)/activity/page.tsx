/*
 * Change history
 * - 2026-12-15: Draft lessons are excluded from learner activity totals, quiz scores and recent activity; records are retained for restoration after re-publishing.
 * - 2026-12-13: Lesson links use the lesson urlKey instead of the internal id, so IDs are not shown in the address bar.
 */
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { redirect } from "next/navigation";
import Link from "next/link";
import prisma from "@/lib/prisma";
import ThemeToggle from "@/components/ThemeToggle";
import { ArrowLeft, Brain, BookOpen, CheckCircle2, ClipboardCheck, Clock3, Target } from "lucide-react";

export default async function LearningActivityPage() {
  const session = await getServerSession(authOptions);
  if (!session) redirect("/login");
  const [history, completed, totalLessons, exploredCount, quizAttempts, challengesAnswered, challengesCorrect] = await Promise.all([
    prisma.progress.findMany({ where: { userId: session.user.id, lesson: { isPublished: true } }, include: { lesson: { include: { category: { select: { name: true } } } }, }, orderBy: { createdAt: "desc" }, take: 30 }),
    prisma.progress.count({ where: { userId: session.user.id, completed: true, lesson: { isPublished: true } } }),
    prisma.lesson.count({ where: { isPublished: true } }),
    prisma.progress.count({ where: { userId: session.user.id, lesson: { isPublished: true } } }),
    prisma.quizAttempt.findMany({ where: { userId: session.user.id, lesson: { isPublished: true } }, select: { lessonId: true, score: true, totalQuestions: true, lesson: { select: { title: true, urlKey: true } } }, orderBy: { completedAt: "desc" } }),
    prisma.challengeAttempt.count({ where: { userId: session.user.id, OR: [{ brainBreakId: null }, { brainBreak: { lessonId: null } }, { brainBreak: { lesson: { isPublished: true } } }] } }),
    prisma.challengeAttempt.count({ where: { userId: session.user.id, correct: true, OR: [{ brainBreakId: null }, { brainBreak: { lessonId: null } }, { brainBreak: { lesson: { isPublished: true } } }] } }),
  ]);
  const percent = totalLessons ? Math.round((completed / totalLessons) * 100) : 0;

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
  const accuracy = challengesAnswered ? Math.round((challengesCorrect / challengesAnswered) * 100) : 0;

  return (
    <main className="min-h-screen bg-[#f5f7f2] dark:bg-[#101a1a]">
      <header className="sticky top-0 z-20 border-b border-gray-200 bg-white/85 backdrop-blur-xl dark:border-white/10 dark:bg-[#172625]/90"><div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6"><Link href="/dashboard" className="inline-flex items-center gap-2 text-sm font-semibold text-gray-600 hover:text-teal-700 dark:text-slate-300 dark:hover:text-teal-300"><ArrowLeft className="h-4 w-4" />Dashboard</Link><span className="font-bold text-gray-900 dark:text-white">Learning activity</span><ThemeToggle /></div></header>
      <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 sm:py-10">
        <div className="mb-8"><p className="text-sm font-extrabold uppercase tracking-[.16em] text-teal-700 dark:text-teal-300">Your progress</p><h1 className="mt-1 text-3xl font-black tracking-tight text-gray-900 dark:text-white">Every idea adds up</h1><p className="mt-2 text-sm text-gray-600 dark:text-slate-300">Look back at what you’ve explored and continue any lesson.</p></div>
        <div className="mb-8 grid gap-4 sm:grid-cols-3">
          <div className="rounded-2xl border border-emerald-400 bg-emerald-200 p-5 dark:border-white/10 dark:bg-slate-800"><div className="flex items-center gap-2 text-sm text-gray-700 dark:text-slate-400"><CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-300"/>Completed</div><p className="mt-2 text-3xl font-black text-gray-900 dark:text-white">{completed}</p></div>
          <div className="rounded-2xl border border-teal-400 bg-teal-200 p-5 dark:border-white/10 dark:bg-slate-800"><div className="flex items-center gap-2 text-sm text-gray-700 dark:text-slate-400"><Target className="h-4 w-4 text-teal-700 dark:text-teal-300"/>Library progress</div><p className="mt-2 text-3xl font-black text-gray-900 dark:text-white">{percent}%</p></div>
          <div className="rounded-2xl border border-amber-400 bg-amber-200 p-5 dark:border-white/10 dark:bg-slate-800"><div className="flex items-center gap-2 text-sm text-gray-700 dark:text-slate-400"><BookOpen className="h-4 w-4 text-amber-600 dark:text-amber-300"/>Lessons explored</div><p className="mt-2 text-3xl font-black text-gray-900 dark:text-white">{exploredCount}</p></div>
        </div>
        <div className="mb-8 grid gap-4 sm:grid-cols-3">
          <div className="rounded-2xl border border-violet-400 bg-violet-200 p-5 dark:border-white/10 dark:bg-slate-800"><div className="flex items-center gap-2 text-sm text-gray-700 dark:text-slate-400"><ClipboardCheck className="h-4 w-4 text-violet-700 dark:text-violet-300"/>Quizzes completed</div><p className="mt-2 text-3xl font-black text-gray-900 dark:text-white">{quizList.length}</p><p className="mt-1 text-sm text-gray-700 dark:text-slate-400">{quizAttempts.length} {quizAttempts.length === 1 ? "attempt" : "attempts"}</p></div>
          <div className="rounded-2xl border border-rose-400 bg-rose-200 p-5 dark:border-white/10 dark:bg-slate-800"><div className="flex items-center gap-2 text-sm text-gray-700 dark:text-slate-400"><Brain className="h-4 w-4 text-rose-700 dark:text-rose-300"/>Challenges answered</div><p className="mt-2 text-3xl font-black text-gray-900 dark:text-white">{challengesAnswered}</p><p className="mt-1 text-sm text-gray-700 dark:text-slate-400">{challengesCorrect} correct</p></div>
          <div className="rounded-2xl border border-emerald-400 bg-emerald-200 p-5 dark:border-white/10 dark:bg-slate-800"><div className="flex items-center gap-2 text-sm text-gray-700 dark:text-slate-400"><Target className="h-4 w-4 text-emerald-700 dark:text-emerald-300"/>Challenge accuracy</div><p className="mt-2 text-3xl font-black text-gray-900 dark:text-white">{accuracy}%</p></div>
        </div>
        <section className="mb-8 rounded-3xl border border-violet-400 bg-violet-200 p-6 shadow-sm dark:border-white/10 dark:bg-slate-800 sm:p-8"><div className="mb-5 flex items-center gap-2"><ClipboardCheck className="h-5 w-5 text-violet-700 dark:text-violet-300"/><h2 className="text-xl font-black text-gray-900 dark:text-white">Quiz scores</h2></div>
          {quizList.length ? <div className="divide-y divide-gray-100 dark:divide-white/10">{quizList.map(([lessonId, quiz]) => <div key={lessonId} className="flex items-center justify-between gap-4 py-4 first:pt-0 last:pb-0"><div className="min-w-0"><p className="truncate font-semibold text-gray-900 dark:text-white"><Link className="underline underline-offset-2" href={`/lessons/${quiz.urlKey}`}>{quiz.title}</Link></p><p className="mt-1 text-sm text-gray-700 dark:text-slate-400">Best score · {quiz.attempts} {quiz.attempts === 1 ? "attempt" : "attempts"}</p></div><span className="shrink-0 rounded-full bg-violet-300 px-3 py-1 text-sm font-bold text-violet-900 dark:bg-violet-300/10 dark:text-violet-200">{quiz.score}/{quiz.totalQuestions}</span></div>)}</div> : <p className="rounded-2xl bg-gray-50 p-6 text-center text-sm text-gray-700 dark:bg-white/5 dark:text-slate-400">Quiz scores will show here after you submit a lesson quiz.</p>}
        </section>
        <section className="rounded-3xl border border-sky-400 bg-sky-200 p-6 shadow-sm dark:border-white/10 dark:bg-slate-800 sm:p-8"><div className="mb-5 flex items-center gap-2"><Clock3 className="h-5 w-5 text-teal-700 dark:text-teal-300"/><h2 className="text-xl font-black text-gray-900 dark:text-white">Recent activity</h2></div>
          {history.length ? <div className="divide-y divide-gray-100 dark:divide-white/10">{history.map((item) => <Link key={item.id} href={`/lessons/${item.lesson.urlKey}`} className="flex items-center justify-between gap-4 py-4 first:pt-0 last:pb-0"><div className="min-w-0"><p className="truncate font-semibold text-gray-900 dark:text-white">{item.lesson.title}</p><p className="mt-1 text-sm text-gray-700 dark:text-slate-400">{item.lesson.category.name} · {item.completed ? "Completed" : "In progress"}</p></div><span className={`shrink-0 rounded-full px-3 py-1 text-sm font-bold ${item.completed ? "bg-emerald-200 text-emerald-800 dark:bg-emerald-300/10 dark:text-emerald-200" : "bg-teal-200 text-teal-800 dark:bg-teal-300/10 dark:text-teal-200"}`}>{item.completed ? "Done" : "Continue"}</span></Link>)}</div> : <div className="rounded-2xl bg-gray-50 p-8 text-center dark:bg-white/5"><p className="font-semibold text-gray-900 dark:text-white">Your learning activity will show here.</p><Link href="/learn" className="mt-3 inline-flex text-sm font-bold text-teal-700 hover:underline dark:text-teal-300">Explore lessons →</Link></div>}
        </section>
      </div>
    </main>
  );
}
