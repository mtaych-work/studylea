/*
 * Change history
 * - 2026-12-13: nextLesson includes urlKey so guest links use the opaque key instead of the lesson ID.
 * - 2026-12-12: Prisma relation renamed from book to source (table Source); lesson sourceId replaces bookId.
 * - 2026-12-12: Guest lesson responses include book.author, so the reader can show the author with the source name.
 */
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { brainBreakInclude, toQuickChallenge } from "@/lib/brain-breaks";

export async function GET(_request: Request, { params }: { params: { id: string } }) {
  let sampleIds: string[] = [];
  try {
    const parsed: unknown = JSON.parse(cookies().get("mindvault-guest-lessons")?.value ?? "[]");
    if (Array.isArray(parsed)) sampleIds = parsed.filter((id): id is string => typeof id === "string").slice(0, 10);
  } catch { sampleIds = []; }
  if (!sampleIds.includes(params.id)) return NextResponse.json({ error: "Lesson is not in your guest sample" }, { status: 404 });

  const lesson = await prisma.lesson.findFirst({
    where: { id: params.id, isPublished: true },
    include: { category: true, source: { select: { author: true } }, contents: { orderBy: { order: "asc" } } },
  });
  if (!lesson) return NextResponse.json({ error: "Lesson not found" }, { status: 404 });

  const sampleLessons = await prisma.lesson.findMany({
    where: { id: { in: sampleIds }, isPublished: true },
    select: { id: true, urlKey: true, title: true, categoryId: true, category: { select: { name: true } } },
  });
  const currentIndex = sampleIds.indexOf(lesson.id);
  const byId = new Map(sampleLessons.map((item) => [item.id, item]));
  const next = sampleIds.slice(currentIndex + 1).map((id) => byId.get(id)).find(Boolean);
  const brainBreaks = await prisma.brainBreak.findMany({
    where: { OR: [{ lessonId: null }, { lesson: { isPublished: true } }], categoryId: { in: sampleLessons.map((item) => item.categoryId) } },
    include: brainBreakInclude,
  });
  const quickChallenges = brainBreaks.flatMap((row) => {
    if (row.lessonId === lesson.id) return [];
    const challenge = toQuickChallenge(row);
    return challenge ? [challenge] : [];
  });
  return NextResponse.json({ lesson, nextLesson: next ? { id: next.id, urlKey: next.urlKey, title: next.title, categoryName: next.category.name } : null, viewerId: "", isAdmin: false, quickChallenges: quickChallenges.slice(0, 6), learningPath: null });
}
