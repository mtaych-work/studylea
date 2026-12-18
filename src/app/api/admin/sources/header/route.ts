/*
 * Change history
 * - 2026-12-12: Book lookups for a source use booksForSourceText (lesson bookId first) instead of a
 *   local label match.
 */

import { NextResponse } from "next/server";
import { getActiveSession } from "@/lib/account-access";
import prisma from "@/lib/prisma";
import { handleAdminImageRequest } from "@/lib/admin-image-route";
import { applyBookHeader, booksForSourceText as booksForSource, clearBookHeader } from "@/lib/book-header";
import { bookHeaderBrief, drawLessonHeader, lessonHeaderBrief, parseImagePrompt, planLessonHeader } from "@/lib/builtin-design";
import { isSafeHeaderSvg } from "@/lib/presentation";

function sourceFrom(value: unknown): string {
  return typeof value === "string" ? value.trim().slice(0, 500) : "";
}

async function requireAdmin() {
  const session = await getActiveSession();
  return session && session.user.role?.toUpperCase() === "ADMIN" ? session : null;
}

// Returns the source's current shared header so the admin can compare it with a new one.
export async function GET(req: Request) {
  if (!(await requireAdmin())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const source = sourceFrom(new URL(req.url).searchParams.get("source"));
  if (!source) return NextResponse.json({ error: "Choose a source." }, { status: 400 });
  const books = await booksForSource(source);
  const current = books.find((book) => book.headerSvg) ?? null;
  const lesson = books.length ? await prisma.lesson.findFirst({
    where: { sourceId: { in: books.map((book) => book.id) } },
    select: { category: { select: { id: true, name: true } } },
  }) : null;
  return NextResponse.json({
    books: books.length,
    svg: current?.headerSvg ?? null,
    statement: current?.headerPromptDraft ?? null,
    categoryId: lesson?.category.id ?? null,
    categoryName: lesson?.category.name ?? null,
  });
}

// Preview only: drafts or draws a shared header for this source. Nothing is saved.
export async function POST(req: Request) {
  if (!(await requireAdmin())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  return handleAdminImageRequest("Source header generation", async () => {
    const body = await req.json().catch(() => null);
    const source = sourceFrom(body?.source);
    if (!source) return NextResponse.json({ error: "Choose a source." }, { status: 400 });
    const books = await booksForSource(source);
    if (books.length === 0) return NextResponse.json({ error: "No course uses this source." }, { status: 404 });
    const lessons = await prisma.lesson.findMany({ where: { sourceId: { in: books.map((book) => book.id) } }, orderBy: { createdAt: "asc" }, select: { title: true, category: { select: { name: true } }, contents: { where: { type: "takeaways" }, select: { content: true } } } });
    const brief = bookHeaderBrief({ bookTitle: source, sourceLabels: [source], lessonTitles: lessons.map((lesson) => lesson.title) });
    // Draft mode only returns the statement, so the admin can review and edit it before drawing. It uses the same brief fields as the lesson header draft.
    if (body?.draft === true) {
      const draftBrief = lessonHeaderBrief({ title: source, categoryName: lessons[0]?.category.name ?? "Uncategorized", description: null, source, takeaways: lessons.flatMap((lesson) => lesson.contents.map((item) => item.content)).join("\n"), excerpt: "" });
      return NextResponse.json({ statement: await planLessonHeader(draftBrief) });
    }
    const statement = parseImagePrompt(body?.prompt) || await planLessonHeader(brief);
    const svg = await drawLessonHeader(brief, statement);
    if (svg) return NextResponse.json({ svg, statement });
    return NextResponse.json({ error: "The generated header did not pass the safety checks. Try again." }, { status: 422 });
  });
}

// Applies the reviewed SVG as the shared header for every book of this source, refreshing lessons without a custom header.
export async function PATCH(req: Request) {
  if (!(await requireAdmin())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const body = await req.json();
    const source = sourceFrom(body.source);
    const svg = typeof body.svg === "string" ? body.svg : "";
    if (!source) return NextResponse.json({ error: "Choose a source." }, { status: 400 });
    if (!svg || !isSafeHeaderSvg(svg)) {
      return NextResponse.json({ error: "The card header must be a safe SVG without text." }, { status: 400 });
    }
    const books = await booksForSource(source);
    if (books.length === 0) return NextResponse.json({ error: "No course uses this source." }, { status: 404 });
    const statement = typeof body.statement === "string" ? body.statement.trim() : null;
    let updated = 0;
    for (const book of books) {
      if (statement !== null) await prisma.source.update({ where: { id: book.id }, data: { headerPromptDraft: statement || null } });
      updated += await applyBookHeader(book.id, svg);
    }
    return NextResponse.json({ success: true, books: books.length, updated });
  } catch (error) {
    console.error("Source header update failed:", error);
    return NextResponse.json({ error: "Could not update the source header." }, { status: 500 });
  }
}

// Removes the source's shared header. Its lessons fall back to the built-in design; lessons with a custom header keep it.
export async function DELETE(req: Request) {
  if (!(await requireAdmin())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const source = sourceFrom(new URL(req.url).searchParams.get("source"));
    if (!source) return NextResponse.json({ error: "Choose a source." }, { status: 400 });
    const books = await booksForSource(source);
    let updated = 0;
    for (const book of books) updated += await clearBookHeader(book.id);
    return NextResponse.json({ success: true, books: books.length, updated });
  } catch (error) {
    console.error("Source header removal failed:", error);
    return NextResponse.json({ error: "Could not remove the source header." }, { status: 500 });
  }
}
