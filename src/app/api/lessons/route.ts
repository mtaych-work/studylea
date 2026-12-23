/*
 * Change history
 * - 2026-12-23: Scoped lesson listings by role: students see active-classroom assignments, tutors see their own published lessons, admins keep global access.
 * - 2026-12-12: Prisma relation renamed from book to source (table Source); lesson sourceId replaces bookId.
 * - 2026-12-12: Lesson list responses include the book's author field.
 */
import { getActiveSession } from "@/lib/account-access";
import { isAdminRole, visibleLessonsWhereForSession } from "@/lib/tutor-classrooms";
import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
export async function GET() {
  const session = await getActiveSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const where = isAdminRole(session.user.role) ? {} : visibleLessonsWhereForSession(session);

  const lessons = await prisma.lesson.findMany({
    where,
    include: {
      category: true,
      source: { select: { sourceType: true, author: true } },
      contents: {
        orderBy: { order: "asc" },
      },
    },
    orderBy: { createdAt: "desc" },
  });

  return NextResponse.json({ lessons });
}

export async function POST(req: Request) {
  const session = await getActiveSession();

  if (!session || session.user.role?.toUpperCase() !== "ADMIN") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { title, slug, categoryId, readTime, description, source } = await req.json();

    if (!title || !categoryId) {
      return NextResponse.json(
        { error: "Title and category are required" },
        { status: 400 }
    );
    }
    if (typeof source === "string" && source.trim().length > 2000) {
      return NextResponse.json({ error: "Source must be 2,000 characters or fewer" }, { status: 400 });
    }

    const generatedSlug = String(slug || title).toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");

    const lesson = await prisma.lesson.create({
      data: {
        title,
        slug: generatedSlug,
        categoryId,
        estimatedMinutes: Number.isFinite(Number(readTime)) && Number(readTime) > 0 ? Math.floor(Number(readTime)) : 5,
        description: description || null,
        ...(typeof source === "string" && source.trim() ? { contents: { create: { type: "source", content: source.trim(), order: -1 } } } : {}),
      },
    });

    return NextResponse.json({ lesson }, { status: 201 });
  } catch (error) {
    console.error("Create lesson error:", error);
    return NextResponse.json(
      { error: "Failed to create lesson" },
      { status: 500 }
    );
  }
}
