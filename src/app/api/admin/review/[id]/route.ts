import { getActiveSession } from "@/lib/account-access";
import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { moveLessonToTrash } from "@/lib/lesson-trash";
import { SIMILAR_LESSON_THRESHOLD, lessonWordSet, wordSimilarity } from "@/lib/lesson-similarity";
import { moveChallengesIfCategoryEmptied } from "@/lib/challenge-moves";

type Context = { params: { id: string } };

async function requireAdmin() {
  const session = await getActiveSession();
  return session?.user.role === "ADMIN" ? session : null;
}

export async function PATCH(req: Request, { params }: Context) {
  const session = await requireAdmin();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const body = await req.json().catch(() => ({}));
    const categoryId = typeof body.categoryId === "string" ? body.categoryId : "";
    if (!categoryId) return NextResponse.json({ error: "Choose a category before approving this lesson" }, { status: 400 });
    const category = await prisma.category.findUnique({ where: { id: categoryId }, select: { id: true } });
    if (!category) return NextResponse.json({ error: "The selected category no longer exists. Refresh and choose another category." }, { status: 400 });
    const lesson = await prisma.lesson.findFirst({
      where: { id: params.id, isPublished: false },
      include: { contents: { where: { type: "text" }, select: { content: true }, orderBy: { order: "asc" } } },
    });
    if (!lesson) return NextResponse.json({ error: "Pending lesson not found" }, { status: 404 });

    if (body.force !== true) {
      const published = await prisma.lesson.findMany({
        where: { isPublished: true },
        select: {
          id: true,
          title: true,
          description: true,
          content: true,
          category: { select: { name: true } },
          contents: { where: { type: "text" }, select: { content: true }, orderBy: { order: "asc" } },
        },
      });
      const wanted = lessonWordSet(lesson);
      let best: { lesson: (typeof published)[number]; score: number } | null = null;
      for (const existing of published) {
        const score = wordSimilarity(wanted, lessonWordSet(existing));
        if (score >= SIMILAR_LESSON_THRESHOLD && (!best || score > best.score)) best = { lesson: existing, score };
      }
      if (best) {
        const percent = Math.round(best.score * 100);
        return NextResponse.json({
          similar: true,
          match: { id: best.lesson.id, title: best.lesson.title, categoryName: best.lesson.category.name, percent },
          error: `“${lesson.title}” is ${percent}% similar to “${best.lesson.title}” in “${best.lesson.category.name}”.`,
        }, { status: 409 });
      }
    }
    const published = await prisma.$transaction(async (tx) => {
      const updatedLesson = await tx.lesson.update({
        where: { id: lesson.id },
        data: { isPublished: true, categoryId: category.id },
      });
      await tx.lessonContent.deleteMany({ where: { lessonId: lesson.id, type: "course_group" } });
      await moveChallengesIfCategoryEmptied(tx, lesson.categoryId, category.id);
      return updatedLesson;
    });
    return NextResponse.json({ lesson: published });
  } catch (error) {
    console.error("Approve lesson error:", error);
    return NextResponse.json({ error: "Could not approve lesson" }, { status: 500 });
  }
}

export async function DELETE(_req: Request, { params }: Context) {
  const session = await requireAdmin();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const trashed = await moveLessonToTrash(params.id, session.user.id);
    if (!trashed) return NextResponse.json({ error: "Pending lesson not found" }, { status: 404 });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Reject lesson error:", error);
    return NextResponse.json({ error: "Could not reject lesson" }, { status: 500 });
  }
}
