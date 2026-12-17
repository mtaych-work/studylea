// Change history
// - 2026-12-17: Added teacher lesson edit/delete API with classroom assignment updates.

import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { ensureLessonCategory, getTeacherSession, lessonParagraphs, normalizeClassroomIds, ownedClassroomIds } from "@/lib/teacher-classrooms";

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
  const session = await getTeacherSession();
  if (!session) return NextResponse.json({ error: "Teacher access required." }, { status: 403 });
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
    if (typeof body.subject === "string" && body.subject.trim()) {
      const category = await ensureLessonCategory(body.subject);
      data.categoryId = category.id;
    }
    let paragraphs: string[] | null = null;
    if (typeof body.content === "string") {
      paragraphs = lessonParagraphs(body.content.trim());
      if (paragraphs.length === 0) return NextResponse.json({ error: "Lesson content cannot be empty." }, { status: 400 });
      data.content = paragraphs.join("\n\n");
    }

    if (hasClassroomIds) {
      const owned = await ownedClassroomIds(session.user.id, classroomIds);
      if (owned.length !== classroomIds.length) {
        return NextResponse.json({ error: "One or more selected classrooms were not found." }, { status: 400 });
      }
    }

    await prisma.$transaction(async (tx) => {
      if (Object.keys(data).length > 0) {
        await tx.lesson.update({ where: { id: params.id }, data });
      }
      if (paragraphs) {
        await tx.lessonContent.deleteMany({ where: { lessonId: params.id, type: "text" } });
        await tx.lessonContent.createMany({
          data: paragraphs.map((paragraph, index) => ({ lessonId: params.id, type: "text", content: paragraph, order: index })),
        });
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
    console.error("Update teacher lesson error:", error);
    return NextResponse.json({ error: "Could not update lesson." }, { status: 500 });
  }
}

export async function DELETE(_request: Request, { params }: Context) {
  const session = await getTeacherSession();
  if (!session) return NextResponse.json({ error: "Teacher access required." }, { status: 403 });
  if (!(await findOwnedLesson(params.id, session.user.id, session.user.role))) {
    return NextResponse.json({ error: "Lesson not found." }, { status: 404 });
  }

  try {
    await prisma.lesson.delete({ where: { id: params.id } });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Delete teacher lesson error:", error);
    return NextResponse.json({ error: "Could not delete lesson." }, { status: 500 });
  }
}
