/*
 * Change history
 * - 2026-12-23: Scoped saved lesson cards to lessons visible to the signed-in role.
 * - 2026-12-13: Lesson links use the lesson urlKey instead of the internal id, so IDs are not shown in the address bar.
 * - 2026-12-12: Prisma relation renamed from book to source (table Source); lesson.source is read for the author.
 * - 2026-12-12: Source names show without the type prefix, and the author comes from the book's author field.
 *   Lessons also load book.author for each card.
 */
import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Bookmark } from "lucide-react";
import { authOptions } from "@/lib/auth";
import prisma from "@/lib/prisma";
import ThemeToggle from "@/components/ThemeToggle";
import SavedLessons from "@/components/SavedLessons";
import { visibleLessonsWhereForSession } from "@/lib/tutor-classrooms";

export default async function SavedLessonsPage() {
  const session = await getServerSession(authOptions);
  if (!session) redirect("/login");

  const lessons = await prisma.lesson.findMany({
    where: visibleLessonsWhereForSession(session),
    include: {
      category: { select: { name: true, color: true } },
      source: { select: { author: true } },
      contents: {
        where: { type: { in: ["visual", "source"] } },
        select: { type: true, content: true },
        orderBy: { order: "asc" },
        take: 2,
      },
    },
    orderBy: [{ categoryId: "asc" }, { order: "asc" }],
  });
  const cards = lessons.map((lesson) => ({
    id: lesson.id,
    urlKey: lesson.urlKey,
    title: lesson.title,
    description: lesson.description,
    estimatedMinutes: lesson.estimatedMinutes,
    categoryName: lesson.category.name,
    categoryColor: lesson.category.color,
    visualSvg: lesson.contents.find((content) => content.type === "visual")?.content ?? null,
    source: lesson.contents.find((content) => content.type === "source")?.content ?? null,
    sourceAuthor: lesson.source?.author ?? null,
  }));

  return (
    <main className="min-h-screen bg-[#f5f7f2] dark:bg-[#101a1a]">
      <header className="sticky top-0 z-20 border-b border-gray-200 bg-white/85 backdrop-blur-xl dark:border-white/10 dark:bg-[#172625]/90">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
          <Link href="/dashboard" className="inline-flex shrink-0 items-center gap-2 text-sm font-semibold text-gray-600 transition hover:text-teal-700 dark:text-slate-300 dark:hover:text-teal-300"><ArrowLeft className="h-4 w-4" /> Dashboard</Link>
          <div className="flex min-w-0 items-center gap-2 sm:gap-3"><span className="inline-flex min-w-0 items-center gap-2 truncate font-bold text-gray-900 dark:text-white"><Bookmark className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-300" />Saved lessons</span><ThemeToggle /></div>
        </div>
      </header>
      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
        <SavedLessons userId={session.user.id} lessons={cards} />
      </div>
    </main>
  );
}
