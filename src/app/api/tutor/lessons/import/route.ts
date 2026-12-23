// Change history
// - 2026-12-23: Made classroom ownership validation admin-aware.
import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import {
  ensureLessonCategory,
  getTutorSession,
  isAdminRole,
  normalizeClassroomIds,
  ownedClassroomIds,
  ownerScopedWhere,
} from "@/lib/tutor-classrooms";
import { parseLessonExportPayload } from "@/lib/lesson-export";

export const maxDuration = 120;

function slugify(value: string): string {
  return value.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 120) || "lesson";
}

function norm(value: string): string {
  return value.toLowerCase().replace(/\s+/g, " ").trim();
}

/**
 * Imports lessons from a StudyLea lesson export file.
 * Body: { payload, classroomIds?, publish?, duplicateMode?: "skip" | "copy" }
 * - Imported lessons are created as Draft unless publish === true.
 * - A lesson with the same title and subject already owned by the tutor is skipped (default) or imported as a copy.
 */
export async function POST(request: Request) {
  const session = await getTutorSession();
  if (!session) return NextResponse.json({ error: "Tutor access required." }, { status: 403 });

  try {
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return NextResponse.json({ error: "Invalid import request." }, { status: 400 });
    }

    const { lessons, errors } = parseLessonExportPayload(body.payload);
    if (lessons.length === 0) {
      return NextResponse.json({ error: errors[0] || "No importable lessons found.", errors }, { status: 400 });
    }

    const duplicateMode = body.duplicateMode === "copy" ? "copy" : "skip";
    const publish = body.publish === true;
    const requestedClassrooms = normalizeClassroomIds(body.classroomIds);
    const classroomIds = await ownedClassroomIds(session.user.id, requestedClassrooms, { isAdmin: isAdminRole(session.user.role) });
    if (classroomIds.length !== requestedClassrooms.length) {
      return NextResponse.json({ error: "One or more selected classrooms were not found." }, { status: 400 });
    }

    const existing = await prisma.lesson.findMany({
      where: ownerScopedWhere(session.user),
      select: { title: true, category: { select: { name: true } } },
    });
    const existingKeys = new Set(existing.map((l) => `${norm(l.title)}::${norm(l.category.name)}`));
    const existingTitles = new Set(existing.map((l) => norm(l.title)));

    let imported = 0;
    const skipped: string[] = [];
    const createdTitles: string[] = [];

    for (const lesson of lessons) {
      const key = `${norm(lesson.title)}::${norm(lesson.categoryName)}`;
      const isDuplicate = existingKeys.has(key);
      if (isDuplicate && duplicateMode === "skip") {
        skipped.push(lesson.title);
        continue;
      }

      let title = lesson.title;
      if (isDuplicate) {
        let candidate = `${lesson.title} (Imported)`;
        let n = 2;
        while (existingTitles.has(norm(candidate))) {
          candidate = `${lesson.title} (Imported ${n})`;
          n += 1;
        }
        title = candidate.slice(0, 200);
      }

      const category = await ensureLessonCategory(lesson.categoryName);
      const sortedContents = [...lesson.contents].sort((a, b) => a.order - b.order);

      await prisma.$transaction(async (tx) => {
        const created = await tx.lesson.create({
          data: {
            title,
            slug: slugify(title),
            summary: lesson.summary || null,
            description: lesson.description || null,
            content: lesson.content || title,
            categoryId: category.id,
            difficulty: lesson.difficulty,
            estimatedMinutes: lesson.estimatedMinutes,
            isPublished: publish,
            coverImageUrl: lesson.coverImageUrl,
            headerPromptDraft: lesson.headerPromptDraft,
            visualPromptDraft: lesson.visualPromptDraft,
            createdById: session.user.id,
            contents: {
              create: sortedContents.map((c, index) => ({
                type: c.type,
                content: c.content,
                order: index,
              })),
            },
          },
          select: { id: true },
        });
        if (classroomIds.length > 0) {
          await tx.classroomLesson.createMany({
            data: classroomIds.map((classroomId) => ({ classroomId, lessonId: created.id })),
            skipDuplicates: true,
          });
        }
      }, { timeout: 30000 });

      existingKeys.add(`${norm(title)}::${norm(lesson.categoryName)}`);
      existingTitles.add(norm(title));
      createdTitles.push(title);
      imported += 1;
    }

    return NextResponse.json({
      imported,
      skipped,
      errors,
      importedTitles: createdTitles,
      status: publish ? "PUBLISHED" : "DRAFT",
      assignedClassrooms: classroomIds.length,
    });
  } catch (error) {
    console.error("Import lessons error:", error);
    return NextResponse.json({ error: "Could not import lessons." }, { status: 500 });
  }
}
