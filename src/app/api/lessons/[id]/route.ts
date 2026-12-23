/*
 * Change history
 * - 2026-12-23: Enforced role-aware lesson access (students need an active-classroom assignment, tutors only own lessons) and scoped next/path lesson pools to visible lessons.
 * - 2026-12-17: Added optional ?module=<classroomId> context so lesson responses scope next-lesson and learning-path data to a student module and require active membership.
 * - 2026-12-15: PATCH accepts isPublished so admins can publish or unpublish a lesson without changing its identity or source.
 * - 2026-12-15: Lesson title and slug updates preserve the opaque URL key and source relationship; source text is updated independently.
 * - 2026-12-13: Lesson lookups by urlKey (by-key route) reuse this GET; nextLesson includes urlKey for key-based links.
 * - 2026-12-12: Prisma relation renamed from book to source (table Source); lesson sourceId replaces bookId.
 * - 2026-12-12: Lesson responses include book.author, so the reader can show the author with the source name.
 */
import { getActiveSession } from "@/lib/account-access";
import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { moveLessonToTrash } from "@/lib/lesson-trash";
import { brainBreakInclude, toQuickChallenge } from "@/lib/brain-breaks";
import { moveChallengesIfCategoryEmptied } from "@/lib/challenge-moves";
import { normalizeRole, visibleLessonsWhereForSession } from "@/lib/tutor-classrooms";

/** Prompt drafts are admin-only working text, so learners never receive them. */
function withoutPromptDrafts<T extends { headerPromptDraft?: string | null; visualPromptDraft?: string | null }>(lesson: T): Omit<T, "headerPromptDraft" | "visualPromptDraft"> {
  const rest: Partial<T> = { ...lesson };
  delete rest.headerPromptDraft;
  delete rest.visualPromptDraft;
  return rest as Omit<T, "headerPromptDraft" | "visualPromptDraft">;
}

export async function GET(
  req: Request,
  { params }: { params: { id: string } }
) {
  const session = await getActiveSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  // Optional module context restricts next-lesson and learning-path data to one classroom.
  const requestedModuleId = new URL(req.url).searchParams.get("module");

  const lesson = await prisma.lesson.findUnique({
    where: { id: params.id },
    include: {
      category: true,
      source: { select: { author: true } },
      contents: { orderBy: { order: "asc" } },
    },
  });

  const role = normalizeRole(session.user.role);
  const isAdmin = role === "ADMIN";
  const isTutorOwner = role === "TUTOR" && lesson?.createdById === session.user.id;
  if (!lesson || (!lesson.isPublished && !isAdmin && !isTutorOwner)) {
    return NextResponse.json({ error: "Lesson not found" }, { status: 404 });
  }
  if (role === "TUTOR" && !isTutorOwner) {
    return NextResponse.json({ error: "Lesson not found" }, { status: 404 });
  }

  // Students may only read published lessons assigned to a classroom where they have an ACTIVE membership.
  if (role === "STUDENT") {
    const allowed = await prisma.classroomLesson.findFirst({
      where: {
        lessonId: lesson.id,
        classroom: { members: { some: { userId: session.user.id, status: "ACTIVE" } } },
      },
      select: { id: true },
    });
    if (!allowed) return NextResponse.json({ error: "Lesson not found" }, { status: 404 });
  }

  // When opened from a module, students must have an ACTIVE membership in that
  // classroom and the lesson must be assigned to it. The classroom's published
  // lessons then become the pool for next-lesson and learning-path progress.
  let moduleLessonIds: string[] | null = null;
  if (requestedModuleId) {
    if (role === "STUDENT") {
      const moduleMembership = await prisma.classroomMember.findFirst({
        where: { classroomId: requestedModuleId, userId: session.user.id, status: "ACTIVE" },
        select: { id: true },
      });
      if (!moduleMembership) return NextResponse.json({ error: "Lesson not found" }, { status: 404 });
    }
    const moduleLessons = await prisma.classroomLesson.findMany({
      where: { classroomId: requestedModuleId, lesson: visibleLessonsWhereForSession(session) },
      select: { lessonId: true },
    });
    moduleLessonIds = moduleLessons.map((row) => row.lessonId);
    if (role === "STUDENT" && !moduleLessonIds.includes(lesson.id)) {
      return NextResponse.json({ error: "Lesson not found" }, { status: 404 });
    }
  }

  const [user, completed] = await Promise.all([
    prisma.user.findUnique({
      where: { id: session.user.id },
      select: { interests: true, recommendationMode: true },
    }),
    prisma.progress.findMany({
      where: { userId: session.user.id, completed: true },
      select: { lessonId: true },
    }),
  ]);
  let interests: string[] = [];
  try {
    const parsed: unknown = JSON.parse(user?.interests ?? "[]");
    if (Array.isArray(parsed)) interests = parsed.filter((item): item is string => typeof item === "string");
  } catch {
    interests = [];
  }
  const lessons = await prisma.lesson.findMany({
    where: moduleLessonIds !== null
      ? { isPublished: true, id: { in: moduleLessonIds } }
      : visibleLessonsWhereForSession(session),
    orderBy: [{ categoryId: "asc" }, { order: "asc" }, { createdAt: "asc" }],
    select: {
      id: true,
      urlKey: true,
      title: true,
      categoryId: true,
      order: true,
      createdAt: true,
      category: { select: { name: true } },
    },
  });
  const preferred = user?.recommendationMode === "RANDOM" || interests.length === 0
    ? lessons
    : lessons.filter((candidate) => interests.includes(candidate.categoryId));
  const eligible = preferred.length ? preferred : lessons;
  const completedIds = new Set(completed.map((item) => item.lessonId));
  const eligibleOthers = eligible.filter((candidate) => candidate.id !== lesson.id);
  const uncompleted = eligibleOthers.filter((candidate) => !completedIds.has(candidate.id));
  let nextPool = uncompleted.length ? uncompleted : eligibleOthers;

  const requestedPathId = new URL(req.url).searchParams.get("path");
  const pathLessons = requestedPathId === lesson.categoryId
    ? lessons.filter((candidate) => candidate.categoryId === requestedPathId)
    : [];
  const isContinuingPath = pathLessons.length > 0;
  const pathIndex = pathLessons.findIndex((candidate) => candidate.id === lesson.id);
  const pathNext = isContinuingPath && pathIndex >= 0 ? pathLessons[pathIndex + 1] ?? null : null;

  if (user?.recommendationMode !== "RANDOM") {
    const sameTopicNext = nextPool.find((candidate) =>
      candidate.categoryId === lesson.categoryId && candidate.order > lesson.order,
    );
    if (sameTopicNext) nextPool = [sameTopicNext];
  }
  const nextLesson = isContinuingPath
    ? pathNext
    : nextPool.length ? nextPool[Math.floor(Math.random() * nextPool.length)] : null;
  const learningPath = lessons.filter((candidate) => candidate.categoryId === lesson.categoryId);
  const challengeCategoryIds = new Set(eligible.map((candidate) => candidate.categoryId));
  const brainBreaks = await prisma.brainBreak.findMany({
    where: { OR: [{ lessonId: null }, { lesson: visibleLessonsWhereForSession(session) }], categoryId: { in: Array.from(challengeCategoryIds) } },
    include: brainBreakInclude,
  });
  const quickChallenges = brainBreaks.flatMap((row) => {
    if (row.lessonId === lesson.id) return [];
    const challenge = toQuickChallenge(row);
    return challenge ? [challenge] : [];
  });
  for (let index = quickChallenges.length - 1; index > 0; index--) {
    const swapIndex = Math.floor(Math.random() * (index + 1));
    [quickChallenges[index], quickChallenges[swapIndex]] = [quickChallenges[swapIndex], quickChallenges[index]];
  }

  return NextResponse.json({
    lesson: isAdmin ? lesson : withoutPromptDrafts(lesson),
    nextLesson: nextLesson ? { id: nextLesson.id, urlKey: nextLesson.urlKey, title: nextLesson.title, categoryName: nextLesson.category.name } : null,
    viewerId: session.user.id,
    isAdmin,
    canTutorEdit: isTutorOwner,
    quickChallenges: quickChallenges.slice(0, 6),
    learningPath: {
      categoryName: lesson.category.name,
      position: Math.max(learningPath.findIndex((item) => item.id === lesson.id) + 1, 1),
      total: learningPath.length,
      completed: learningPath.filter((item) => completedIds.has(item.id)).length,
    },
  });
}

export async function PATCH(
  req: Request,
  { params }: { params: { id: string } },
) {
  const session = await getActiveSession();
  if (!session || session.user.role !== "ADMIN") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await req.json();
    const data: { title?: string; slug?: string; categoryId?: string; estimatedMinutes?: number; isPublished?: boolean } = {};
    const hasSource = Object.prototype.hasOwnProperty.call(body, "source") && typeof body.source === "string";
    const source = hasSource ? body.source.trim() as string : undefined;
    if (source && source.length > 2000) {
      return NextResponse.json({ error: "Source must be 2,000 characters or fewer" }, { status: 400 });
    }
    if (typeof body.title === "string" && body.title.trim()) {
      data.title = body.title.trim();
      data.slug = typeof body.slug === "string"
        ? body.slug.trim().toLowerCase()
        : body.title.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
    } else if (typeof body.slug === "string") {
      data.slug = body.slug.trim().toLowerCase();
    }
    if (data.slug !== undefined && !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(data.slug)) {
      return NextResponse.json({ error: "Slug must use lowercase letters, numbers, and hyphens" }, { status: 400 });
    }
    if (typeof body.categoryId === "string" && body.categoryId) data.categoryId = body.categoryId;
    if (typeof body.isPublished === "boolean") data.isPublished = body.isPublished;
    const minutes = Number(body.readTime ?? body.estimatedMinutes);
    if (Number.isFinite(minutes) && minutes > 0) data.estimatedMinutes = Math.floor(minutes);
    if (Object.keys(data).length === 0 && !hasSource) {
      return NextResponse.json({ error: "No lesson changes were provided" }, { status: 400 });
    }
    const lesson = await prisma.$transaction(async (tx) => {
      const previous = await tx.lesson.findUniqueOrThrow({ where: { id: params.id }, select: { categoryId: true } });
      const updated = Object.keys(data).length
        ? await tx.lesson.update({ where: { id: params.id }, data })
        : await tx.lesson.findUniqueOrThrow({ where: { id: params.id } });
      if (data.categoryId) await moveChallengesIfCategoryEmptied(tx, previous.categoryId, data.categoryId);
      if (hasSource) {
        const existingSource = await tx.lessonContent.findFirst({ where: { lessonId: params.id, type: "source" } });
        if (source) {
          if (existingSource) {
            await tx.lessonContent.update({ where: { id: existingSource.id }, data: { content: source } });
          } else {
            await tx.lessonContent.create({ data: { lessonId: params.id, type: "source", content: source, order: -1 } });
          }
        } else if (existingSource) {
          await tx.lessonContent.delete({ where: { id: existingSource.id } });
        }
      }
      return updated;
    });
    return NextResponse.json({ lesson });
  } catch (error) {
    console.error("Update lesson error:", error);
    return NextResponse.json({ error: "Could not update lesson" }, { status: 500 });
  }
}

export async function DELETE(
  req: Request,
  { params }: { params: { id: string } }
) {
  const session = await getActiveSession();

  if (!session || session.user.role !== "ADMIN") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const trashed = await moveLessonToTrash(params.id, session.user.id, { includePublished: true });
    if (!trashed) {
      return NextResponse.json({ error: "Lesson not found" }, { status: 404 });
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Delete lesson error:", error);
    return NextResponse.json(
      { error: "Failed to delete lesson" },
      { status: 500 }
    );
  }
}
