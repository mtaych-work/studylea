/*
 * Change history
 * - 2026-12-23: Scoped the lesson explorer to the signed-in role: students see active-classroom assignments, tutors see their own lessons, admins keep global access.
 * - 2026-12-13: Lesson links and cards use the lesson urlKey instead of the internal id, so IDs are not shown in the address bar.
 * - 2026-12-12: Prisma relation renamed from book to source (table Source); lesson.source is read for the author.
 * - 2026-12-12: Source names show without the type prefix, and the author comes from the book's author field.
 *   Lessons also load book.author for each card.
 */
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { redirect } from "next/navigation";
import Link from "next/link";
import prisma from "@/lib/prisma";
import ThemeToggle from "@/components/ThemeToggle";
import LessonCard from "@/components/LessonCard";
import LessonExplorer from "@/components/LessonExplorer";
import { lessonCardArt } from "@/lib/presentation";
import { visibleLessonsWhereForSession } from "@/lib/tutor-classrooms";
import { ArrowLeft, Sparkles } from "lucide-react";

export default async function LearnPage() {
  const session = await getServerSession(authOptions);
  if (!session) redirect("/login");

  const lessonWhere = visibleLessonsWhereForSession(session);

  const [user, completedProgress, categories] = await Promise.all([
    prisma.user.findUnique({ where: { id: session.user.id }, select: { interests: true, recommendationMode: true } }),
    prisma.progress.findMany({ where: { userId: session.user.id, completed: true }, select: { lessonId: true } }),
    prisma.category.findMany({
      orderBy: { order: "asc" },
      include: {
        lessons: {
          where: lessonWhere,
          orderBy: { order: "asc" },
          select: {
            id: true,
            urlKey: true,
            title: true,
            description: true,
            estimatedMinutes: true,
            coverImageUrl: true,
            source: { select: { author: true } },
            contents: { where: { type: { in: ["visual", "header", "source"] } }, select: { type: true, content: true }, orderBy: { order: "asc" }, take: 3 },
          },
        },
      },
    }),
  ]);

  let interests: string[] = [];
  try {
    const parsed: unknown = JSON.parse(user?.interests ?? "[]");
    if (Array.isArray(parsed)) interests = parsed.filter((item): item is string => typeof item === "string");
  } catch { interests = []; }
  const completedIds = new Set(completedProgress.map((item) => item.lessonId));
  const allLessons = categories.flatMap((category) => category.lessons.map((lesson) => ({ ...lesson, categoryName: category.name, categoryColor: category.color, categoryId: category.id })));
  const preferred = allLessons.filter((lesson) => user?.recommendationMode === "RANDOM" || !interests.length || interests.includes(lesson.categoryId));
  const pool = preferred.length ? preferred : allLessons;
  const unfinished = pool.filter((lesson) => !completedIds.has(lesson.id));
  const recommendations = [...(unfinished.length ? unfinished : pool)];
  for (let index = recommendations.length - 1; index > 0; index--) {
    const swapIndex = Math.floor(Math.random() * (index + 1));
    [recommendations[index], recommendations[swapIndex]] = [recommendations[swapIndex], recommendations[index]];
  }
  const featured = recommendations.slice(0, 3);
  const randomMode = user?.recommendationMode === "RANDOM";
  const explorerLessons = allLessons.map((lesson) => ({
    id: lesson.id,
    urlKey: lesson.urlKey,
    title: lesson.title,
    description: lesson.description,
    estimatedMinutes: lesson.estimatedMinutes,
    categoryName: lesson.categoryName,
    categoryColor: lesson.categoryColor,
    coverImageUrl: lesson.coverImageUrl,
    visualSvg: lessonCardArt(lesson.contents),
    source: lesson.contents.find((item) => item.type === "source")?.content ?? null,
    sourceAuthor: lesson.source?.author ?? null,
  }));

  return (
    <main className="min-h-screen bg-[#f5f7f2] dark:bg-[#101a1a]">
      <header className="sticky top-0 z-20 border-b border-gray-200 bg-white/85 backdrop-blur-xl dark:border-white/10 dark:bg-[#172625]/90">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6">
          <Link href="/dashboard" className="inline-flex items-center gap-2 text-sm font-semibold text-gray-600 hover:text-teal-700 dark:text-slate-300 dark:hover:text-teal-300"><ArrowLeft className="h-4 w-4" />Dashboard</Link>
          <span className="font-bold text-gray-900 dark:text-white">Explore lessons</span><ThemeToggle />
        </div>
      </header>
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-10">
        <section className="mb-8 rounded-3xl border border-teal-400 bg-gradient-to-br from-teal-100 via-white to-cyan-100 p-6 dark:border-teal-300/15 dark:from-[#153d37] dark:via-slate-800 dark:to-[#153444] sm:p-8">
          <p className="inline-flex items-center gap-2 text-sm font-extrabold uppercase tracking-[.16em] text-teal-900 dark:text-teal-300"><Sparkles className="h-4 w-4" />Your learning feed</p>
          <h1 className="mt-2 text-3xl font-black tracking-tight text-gray-900 dark:text-white">{randomMode ? "A little surprise for you" : "Picked for you"}</h1>
          <p className="mt-2 text-sm text-gray-600 dark:text-slate-300">{randomMode ? "Explore lessons from every topic." : interests.length ? "Recommendations lean toward the topics you chose." : "Choose interests in your profile to tune these recommendations."}</p>
          <Link href="/profile" className="mt-4 inline-flex rounded-lg text-sm font-bold text-teal-900 underline underline-offset-4 dark:text-teal-200">Tune my feed</Link>
        </section>
        {featured.length ? <div className="mb-12 grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">{featured.map((lesson) => <LessonCard key={lesson.id} id={lesson.id} urlKey={lesson.urlKey} title={lesson.title} description={lesson.description} estimatedMinutes={lesson.estimatedMinutes} categoryName={lesson.categoryName} categoryColor={lesson.categoryColor} coverImageUrl={lesson.coverImageUrl} visualSvg={lesson.contents.find((item) => item.type === "visual")?.content ?? null} source={lesson.contents.find((item) => item.type === "source")?.content ?? null} sourceAuthor={lesson.source?.author ?? null} /> )}</div> : <p className="mb-12 rounded-2xl bg-teal-200 p-5 text-sm text-teal-900 dark:bg-teal-300/10 dark:text-teal-100">No lessons are available yet.</p>}
        <LessonExplorer lessons={explorerLessons} />
      </div>
    </main>
  );
}
