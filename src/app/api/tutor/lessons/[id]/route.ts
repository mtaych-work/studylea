// Change history
// - 2026-12-23: Made classroom ownership validation admin-aware.
// - 2026-12-17: Added tutor lesson edit/delete API with classroom assignment updates.

import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { ensureLessonCategory, getTutorSession, isAdminRole, lessonParagraphs, normalizeClassroomIds, ownedClassroomIds } from "@/lib/tutor-classrooms";
import { buildPlainLessonContentFromPanels, serializeLessonPanel, type LessonPanel } from "@/lib/lesson-panels";
import { isValidCoverValue } from "@/lib/lesson-cover";
import { moveTutorLessonToTrash } from "@/lib/tutor-trash";

type Context = { params: { id: string } };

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

async function findOwnedLesson(id: string, userId: string, role: string) {
  return prisma.lesson.findFirst({
    where: role === "ADMIN" ? { id } : { id, createdById: userId },
    select: { id: true },
  });
}

export async function PATCH(request: Request, { params }: Context) {
  const session = await getTutorSession();
  if (!session) return NextResponse.json({ error: "Tutor access required." }, { status: 403 });
  if (!(await findOwnedLesson(params.id, session.user.id, session.user.role))) {
    return NextResponse.json({ error: "Lesson not found." }, { status: 404 });
  }

  try {
    const body = await request.json();
    const data: {
      title?: string;
      slug?: string;
      summary?: string;
      description?: string;
      content?: string;
      difficulty?: string;
      categoryId?: string;
      isPublished?: boolean;
      coverImageUrl?: string | null;
    } = {};
    const hasClassroomIds = Object.prototype.hasOwnProperty.call(body, "classroomIds");
    const classroomIds = hasClassroomIds ? normalizeClassroomIds(body.classroomIds) : [];

    if (typeof body.title === "string") {
      const title = body.title.trim();
      if (!title) return NextResponse.json({ error: "Title is required." }, { status: 400 });
      data.title = title.slice(0, 200);
      data.slug = slugify(title);
    }
    if (typeof body.summary === "string") data.summary = body.summary.trim().slice(0, 500);
    if (typeof body.description === "string") data.description = body.description.trim().slice(0, 1000);
    if (typeof body.difficulty === "string") {
      const difficulty = body.difficulty.toLowerCase();
      data.difficulty = ["beginner", "intermediate", "advanced"].includes(difficulty) ? difficulty : "beginner";
    }
    if (typeof body.isPublished === "boolean") {
      data.isPublished = body.isPublished;
    }
    if (Object.prototype.hasOwnProperty.call(body, "coverImageUrl")) {
      if (body.coverImageUrl === null || body.coverImageUrl === "") {
        data.coverImageUrl = null;
      } else if (isValidCoverValue(body.coverImageUrl)) {
        data.coverImageUrl = body.coverImageUrl.trim();
      } else {
        return NextResponse.json({ error: "Invalid cover image URL or file format." }, { status: 400 });
      }
    }
    if (typeof body.subject === "string" && body.subject.trim()) {
      const category = await ensureLessonCategory(body.subject);
      data.categoryId = category.id;
    }
    const hasPanels = Object.prototype.hasOwnProperty.call(body, "panels") && Array.isArray(body.panels);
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
          .filter((p) => p.panelType === "attachment" ? Boolean(p.attachment) : p.content.trim().length > 0 || p.caption.trim().length > 0)
      : [];

    if (hasPanels) {
      if (cleanPanels.length === 0) {
        return NextResponse.json({ error: "At least one non-empty panel is required." }, { status: 400 });
      }
      data.content = buildPlainLessonContentFromPanels(cleanPanels, data.title ?? "");
    }

    let paragraphs: string[] | null = null;
    if (!hasPanels && typeof body.content === "string") {
      paragraphs = lessonParagraphs(body.content.trim());
      if (paragraphs.length === 0) return NextResponse.json({ error: "Lesson content cannot be empty." }, { status: 400 });
      data.content = paragraphs.join("\n\n");
    }

    if (hasClassroomIds) {
      const owned = await ownedClassroomIds(session.user.id, classroomIds, { isAdmin: isAdminRole(session.user.role) });
      if (owned.length !== classroomIds.length) {
        return NextResponse.json({ error: "One or more selected classrooms were not found." }, { status: 400 });
      }
    }

    const hasSlides = Object.prototype.hasOwnProperty.call(body, "slides");
    const rawSlides: unknown[] = hasSlides && Array.isArray(body.slides) ? body.slides : [];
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

    await prisma.$transaction(async (tx) => {
      if (Object.keys(data).length > 0) {
        await tx.lesson.update({ where: { id: params.id }, data });
      }
      if (hasPanels) {
        await tx.lessonContent.deleteMany({ where: { lessonId: params.id, type: { in: ["text", "panel"] } } });
        await tx.lessonContent.createMany({
          data: cleanPanels.map((panel, index) => ({
            lessonId: params.id,
            type: "panel",
            content: serializeLessonPanel(panel),
            order: index,
          })),
        });
      } else if (paragraphs) {
        await tx.lessonContent.deleteMany({ where: { lessonId: params.id, type: "text" } });
        await tx.lessonContent.createMany({
          data: paragraphs.map((paragraph, index) => ({ lessonId: params.id, type: "text", content: paragraph, order: index })),
        });
      }
      if (hasSlides) {
        await tx.lessonContent.deleteMany({ where: { lessonId: params.id, type: "slides" } });
        if (cleanSlides.length > 0) {
          await tx.lessonContent.create({
            data: {
              lessonId: params.id,
              type: "slides",
              content: JSON.stringify(cleanSlides),
              order: hasPanels ? cleanPanels.length : paragraphs ? paragraphs.length : 999,
            },
          });
        }
      }
      if (hasClassroomIds) {
        await tx.classroomLesson.deleteMany({ where: { lessonId: params.id } });
        if (classroomIds.length > 0) {
          await tx.classroomLesson.createMany({ data: classroomIds.map((classroomId) => ({ classroomId, lessonId: params.id })) });
        }
      }
    });

    const lesson = await prisma.lesson.findUniqueOrThrow({ where: { id: params.id }, include: lessonInclude });
    return NextResponse.json({ lesson: serializeLesson(lesson) });
  } catch (error) {
    console.error("Update tutor lesson error:", error);
    return NextResponse.json({ error: "Could not update lesson." }, { status: 500 });
  }
}

export async function DELETE(_request: Request, { params }: Context) {
  const session = await getTutorSession();
  if (!session) return NextResponse.json({ error: "Tutor access required." }, { status: 403 });
  if (!(await findOwnedLesson(params.id, session.user.id, session.user.role))) {
    return NextResponse.json({ error: "Lesson not found." }, { status: 404 });
  }

  try {
    const moved = await moveTutorLessonToTrash(params.id, session.user.id);
    if (!moved) return NextResponse.json({ error: "Lesson not found." }, { status: 404 });
    return NextResponse.json({ success: true, trashed: true });
  } catch (error) {
    console.error("Delete tutor lesson error:", error);
    const code =
      error && typeof error === "object" && "code" in error && typeof error.code === "string"
        ? ` (${error.code})`
        : "";
    return NextResponse.json({ error: `Could not delete lesson.${code}` }, { status: 500 });
  }
}
