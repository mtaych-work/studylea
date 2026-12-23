// Change history
// - 2026-12-23: Added admin bypass to tutor lesson listing and classroom ownership validation so admins retain global access.
// - 2026-12-17: Added tutor lesson list/create API with classroom assignment.

import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { ensureLessonCategory, getTutorSession, isAdminRole, lessonParagraphs, normalizeClassroomIds, ownedClassroomIds, ownerScopedWhere } from "@/lib/tutor-classrooms";
import { buildPlainLessonContentFromPanels, serializeLessonPanel, type LessonPanel } from "@/lib/lesson-panels";
import { isValidCoverValue } from "@/lib/lesson-cover";

const lessonInclude = {
  category: { select: { id: true, name: true } },
  classrooms: { include: { classroom: { select: { id: true, name: true } } } },
};

function slugify(value: string): string {
  return value.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 120) || "lesson";
}

function serializeLesson(lesson: {
  id: string;
  urlKey: string;
  title: string;
  summary: string | null;
  description: string | null;
  content: string;
  difficulty: string;
  isPublished: boolean;
  coverImageUrl?: string | null;
  category: { id: string; name: string };
  classrooms: { classroom: { id: string; name: string } }[];
  updatedAt: Date;
}) {
  return {
    id: lesson.id,
    urlKey: lesson.urlKey,
    title: lesson.title,
    summary: lesson.summary ?? "",
    description: lesson.description ?? "",
    content: lesson.content,
    difficulty: lesson.difficulty,
    isPublished: lesson.isPublished,
    coverImageUrl: lesson.coverImageUrl ?? null,
    categoryId: lesson.category.id,
    categoryName: lesson.category.name,
    classrooms: lesson.classrooms.map((item) => item.classroom),
    updatedAt: lesson.updatedAt,
  };
}

export async function GET() {
  const session = await getTutorSession();
  if (!session) return NextResponse.json({ error: "Tutor access required." }, { status: 403 });

  const lessons = await prisma.lesson.findMany({
    where: ownerScopedWhere(session.user),
    include: lessonInclude,
    orderBy: { createdAt: "desc" },
  });
  return NextResponse.json({ lessons: lessons.map(serializeLesson) });
}

export async function POST(request: Request) {
  const session = await getTutorSession();
  if (!session) return NextResponse.json({ error: "Tutor access required." }, { status: 403 });

  try {
    const body = await request.json();
    const title = typeof body.title === "string" ? body.title.trim() : "";
    const subject = typeof body.subject === "string" ? body.subject.trim() : "";
    const summary = typeof body.summary === "string" ? body.summary.trim() : "";
    const content = typeof body.content === "string" ? body.content.trim() : "";
    const rawDifficulty = typeof body.difficulty === "string" ? body.difficulty.toLowerCase() : "beginner";
    const difficulty = ["beginner", "intermediate", "advanced"].includes(rawDifficulty) ? rawDifficulty : "beginner";
    const classroomIds = normalizeClassroomIds(body.classroomIds);
    const isPublished = typeof body.isPublished === "boolean" ? body.isPublished : false;
    const coverImageUrl = isValidCoverValue(body.coverImageUrl) ? body.coverImageUrl.trim() : null;
    const hasPanels = Array.isArray(body.panels) && body.panels.length > 0;
    const cleanPanels: LessonPanel[] = hasPanels
      ? (body.panels as unknown[])
          .filter((p: unknown): p is Record<string, unknown> => Boolean(p && typeof p === "object"))
          .map((p, idx) => ({
            id: typeof p.id === "string" && p.id ? p.id : `panel-${idx}`,
            panelType: (p.panelType === "markdown" ||
            p.panelType === "html" ||
            p.panelType === "attachment" ||
            p.panelType === "url" ||
            p.panelType === "richtext"
              ? p.panelType
              : "richtext") as LessonPanel["panelType"],
            caption: typeof p.caption === "string" ? p.caption.slice(0, 300) : "",
            content: typeof p.content === "string" ? p.content : "",
            attachment: p.attachment && typeof p.attachment === "object"
              ? (p.attachment as LessonPanel["attachment"])
              : undefined,
          }))
          .filter((p) => (p.panelType === "attachment" ? Boolean(p.attachment) : p.content.trim().length > 0 || p.caption.trim().length > 0))
      : [];

    const rawSlides: unknown[] = Array.isArray(body.slides) ? body.slides : [];
    const cleanSlides = rawSlides
      .filter((s: unknown): s is Record<string, unknown> => Boolean(s && typeof s === "object"))
      .map((s) => ({
        title: typeof s.title === "string" ? s.title.trim().slice(0, 200) : "",
        bulletPoints: Array.isArray(s.bulletPoints)
          ? s.bulletPoints.map((b: unknown) => String(b).trim()).filter(Boolean).slice(0, 12)
          : [],
        speakerNotes: typeof s.speakerNotes === "string" ? s.speakerNotes.trim().slice(0, 1000) : "",
      }))
      .filter((s) => s.title.length > 0 || s.bulletPoints.length > 0);

    if (!title || !subject || (!hasPanels && !content)) {
      return NextResponse.json({ error: "Title, subject, and lesson content are required." }, { status: 400 });
    }
    if (hasPanels && cleanPanels.length === 0) {
      return NextResponse.json({ error: "At least one non-empty panel is required." }, { status: 400 });
    }
    if (title.length > 200) return NextResponse.json({ error: "Title must be 200 characters or fewer." }, { status: 400 });
    const plainContent = hasPanels
      ? buildPlainLessonContentFromPanels(cleanPanels, title)
      : lessonParagraphs(content).join("\n\n");
    const paragraphs = lessonParagraphs(plainContent);
    if (!hasPanels && paragraphs.length === 0) return NextResponse.json({ error: "Lesson content cannot be empty." }, { status: 400 });

    const owned = await ownedClassroomIds(session.user.id, classroomIds, { isAdmin: isAdminRole(session.user.role) });
    if (owned.length !== classroomIds.length) {
      return NextResponse.json({ error: "One or more selected classrooms were not found." }, { status: 400 });
    }

    const category = await ensureLessonCategory(subject);
    const lessonId = await prisma.$transaction(async (tx) => {
      const lesson = await tx.lesson.create({
        data: {
          title: title.slice(0, 200),
          slug: slugify(title),
          summary: summary ? summary.slice(0, 500) : (paragraphs[0] ?? title).slice(0, 180),
          description: summary ? summary.slice(0, 1000) : (paragraphs[0] ?? title).slice(0, 300),
          content: plainContent || title,
          categoryId: category.id,
          difficulty,
          isPublished,
          coverImageUrl,
          createdById: session.user.id,
          contents: {
            create: [
              ...(hasPanels
                ? cleanPanels.map((panel, index) => ({
                    type: "panel",
                    content: serializeLessonPanel(panel),
                    order: index,
                  }))
                : paragraphs.map((paragraph, index) => ({ type: "text", content: paragraph, order: index }))),
              ...(cleanSlides.length > 0
                ? [{ type: "slides", content: JSON.stringify(cleanSlides), order: hasPanels ? cleanPanels.length : paragraphs.length }]
                : []),
            ],
          },
        },
        select: { id: true },
      });
      if (owned.length > 0) {
        await tx.classroomLesson.createMany({ data: owned.map((classroomId) => ({ classroomId, lessonId: lesson.id })) });
      }
      return lesson.id;
    });

    const lesson = await prisma.lesson.findUniqueOrThrow({ where: { id: lessonId }, include: lessonInclude });
    return NextResponse.json({ lesson: serializeLesson(lesson) }, { status: 201 });
  } catch (error) {
    console.error("Create tutor lesson error:", error);
    return NextResponse.json({ error: "Could not create lesson." }, { status: 500 });
  }
}
