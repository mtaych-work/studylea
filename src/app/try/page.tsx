/*
 * Change history
 * - 2026-12-12: Prisma relation renamed from book to source (table Source); lesson.source is read for the author.
 * - 2026-12-12: Guest sample cards show the book's author from the author field, and the source name without its type prefix.
 */
import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { ArrowRight, BookOpen, Sparkles } from "lucide-react";
import prisma from "@/lib/prisma";
import ThemeToggle from "@/components/ThemeToggle";
import LessonExplorer from "@/components/LessonExplorer";
import { lessonCardArt } from "@/lib/presentation";
import IdealeaBrand from "@/components/IdealeaBrand";

const sampleCookie = "mindvault-guest-lessons";

export default async function GuestTrialPage({ searchParams }: { searchParams: { fresh?: string } }) {
  const cookieStore = cookies();
  let ids: string[] = [];
  try {
    const parsed: unknown = JSON.parse(cookieStore.get(sampleCookie)?.value ?? "[]");
    if (Array.isArray(parsed)) ids = parsed.filter((id): id is string => typeof id === "string").slice(0, 10);
  } catch { ids = []; }

  const lessons = ids.length ? await prisma.lesson.findMany({
    where: { id: { in: ids }, isPublished: true },
    include: { category: true, source: { select: { author: true } }, contents: { where: { type: { in: ["visual", "header", "source"] } }, orderBy: { order: "asc" } } },
  }) : [];
  const byId = new Map(lessons.map((lesson) => [lesson.id, lesson]));
  const ordered = ids.flatMap((id) => { const lesson = byId.get(id); return lesson ? [lesson] : []; });
  if (!searchParams.fresh && ids.length && ordered.length < 10) {
    const publishedCount = await prisma.lesson.count({ where: { isPublished: true } });
    if (ordered.length < Math.min(10, publishedCount)) redirect("/api/guest-sample?refresh=1");
  }
  const explorerLessons = ordered.map((lesson) => ({
    id: lesson.id, urlKey: lesson.urlKey, title: lesson.title, description: lesson.description,
    estimatedMinutes: lesson.estimatedMinutes, categoryName: lesson.category.name,
    categoryColor: lesson.category.color,
    coverImageUrl: lesson.coverImageUrl,
    visualSvg: lessonCardArt(lesson.contents),
    source: lesson.contents.find((item) => item.type === "source")?.content ?? null,
    sourceAuthor: lesson.source?.author ?? null,
  }));

  return <main className="min-h-screen bg-[#f5f7f2] dark:bg-[#101a1a]"><header className="border-b border-gray-200 bg-white/85 dark:border-white/10 dark:bg-[#172625]/90"><div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4"><Link href="/" aria-label="Idealea home"><IdealeaBrand /></Link><div className="flex shrink-0 items-center gap-4 whitespace-nowrap"><ThemeToggle /><Link href="/" className="text-sm font-semibold text-gray-600 dark:text-slate-300">Main page</Link><Link href="/login" className="text-sm font-semibold text-gray-600 dark:text-slate-300">Log in</Link></div></div></header>
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6"><section className="mb-8 rounded-3xl border border-teal-400 bg-gradient-to-br from-teal-100 via-white to-cyan-50 p-7 dark:border-teal-300/15 dark:from-[#153d37] dark:via-slate-800 dark:to-[#153444]"><p className="inline-flex items-center gap-2 text-sm font-extrabold uppercase tracking-[.16em] text-teal-900 dark:text-teal-300"><Sparkles className="h-4 w-4" />Guest preview</p><h1 className="mt-2 text-3xl font-black text-gray-900 dark:text-white">Explore {ordered.length} random lessons</h1><p className="mt-2 text-sm text-gray-600 dark:text-slate-300">Read a handful of lessons, no account needed. Your sample stays available on this browser for a week.</p></section>
    {ordered.length ? <LessonExplorer lessons={explorerLessons} hrefPrefix="/try/lesson" /> : <section className="rounded-2xl bg-sky-200 p-8 text-center dark:bg-slate-800"><BookOpen className="mx-auto h-8 w-8 text-teal-700"/><h2 className="mt-3 font-bold text-gray-900 dark:text-white">{ids.length ? "Your sample is no longer available" : "Ready for a quick preview?"}</h2><p className="mt-1 text-base text-gray-700 dark:text-gray-500">{ids.length ? "This guest sample is limited to its original lessons. Create an account to explore the full library." : "We’ll pick up to 10 random published lessons for you."}</p>{!cookieStore.has(sampleCookie) && <Link href="/api/guest-sample" className="mt-4 inline-flex items-center gap-2 rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-bold text-white">Show me 10 lessons<ArrowRight className="h-4 w-4"/></Link>}</section>}
    <div className="mt-10 rounded-3xl bg-teal-900 p-7 text-center text-white dark:bg-teal-950"><h2 className="text-2xl font-black">Want to keep your progress?</h2><p className="mt-2 text-sm text-teal-100">Sign in with your account to save lessons and track what you’ve learned.</p><Link href="/login" className="mt-5 inline-flex items-center gap-2 rounded-full bg-white px-5 py-3 text-sm font-extrabold text-teal-900">Sign in <ArrowRight className="h-4 w-4"/></Link></div></div></main>;
}
