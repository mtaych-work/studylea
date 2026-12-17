/*
 * Change history
 * - 2026-12-12: The book's source names are read with sourceNamesOf, because sourceSummary now starts with "type::".
 * - 2026-12-12: sourceNamesOf now reads the book title (author is stored separately), so the select no longer needs sourceSummary.
 */

import { NextResponse } from "next/server";
import { getActiveSession } from "@/lib/account-access";
import prisma from "@/lib/prisma";
import { handleAdminImageRequest } from "@/lib/admin-image-route";
import { applyBookHeader, clearBookHeader, sourceNamesOf } from "@/lib/book-header";
import { bookHeaderBrief, drawLessonHeader, parseImagePrompt, planLessonHeader } from "@/lib/builtin-design";
import { isSafeHeaderSvg } from "@/lib/presentation";

async function loadBookBrief(bookId: string) {
  const book = await prisma.source.findUnique({
    where: { id: bookId },
    select: { title: true, lessons: { orderBy: { order: "asc" }, select: { title: true } } },
  });
  if (!book) return null;
  return bookHeaderBrief({
    bookTitle: book.title,
    sourceLabels: sourceNamesOf(book.title),
    lessonTitles: book.lessons.map((lesson) => lesson.title),
  });
}

// Preview only: drafts or draws a shared header for the admin to review. Nothing is saved.
export async function POST(req: Request, { params }: { params: { id: string } }) {
  const session = await getActiveSession();
  if (!session || session.user.role !== "ADMIN") return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  return handleAdminImageRequest("Book header generation", async () => {
    const brief = await loadBookBrief(params.id);
    if (!brief) return NextResponse.json({ error: "Book not found" }, { status: 404 });
    const body = await req.json().catch(() => null);
    const statement = parseImagePrompt(body?.prompt) || await planLessonHeader(brief);
    const svg = await drawLessonHeader(brief, statement);
    if (svg) return NextResponse.json({ svg, statement });
    return NextResponse.json({ error: "The generated header did not pass the safety checks. Try again." }, { status: 422 });
  });
}

// Returns the book's current shared header so the admin can compare it with a new one.
export async function GET(_req: Request, { params }: { params: { id: string } }) {
  const session = await getActiveSession();
  if (!session || session.user.role !== "ADMIN") return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const book = await prisma.source.findUnique({ where: { id: params.id }, select: { headerSvg: true } });
  if (!book) return NextResponse.json({ error: "Book not found" }, { status: 404 });
  return NextResponse.json({ svg: book.headerSvg });
}

// Removes the shared header. Its lessons fall back to the built-in design; lessons with a custom header keep it.
export async function DELETE(_req: Request, { params }: { params: { id: string } }) {
  const session = await getActiveSession();
  if (!session || session.user.role !== "ADMIN") return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const book = await prisma.source.findUnique({ where: { id: params.id }, select: { id: true } });
    if (!book) return NextResponse.json({ error: "Book not found" }, { status: 404 });
    const updated = await clearBookHeader(params.id);
    return NextResponse.json({ success: true, updated });
  } catch (error) {
    console.error("Shared book header removal failed:", error);
    return NextResponse.json({ error: "Could not remove the shared header." }, { status: 500 });
  }
}

// Applies the reviewed SVG as the shared header and refreshes every lesson that has not got its own header.
export async function PATCH(req: Request, { params }: { params: { id: string } }) {
  const session = await getActiveSession();
  if (!session || session.user.role !== "ADMIN") return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const body = await req.json();
    const svg = typeof body.svg === "string" ? body.svg : "";
    if (!svg || !isSafeHeaderSvg(svg)) {
      return NextResponse.json({ error: "The card header must be a safe SVG without text." }, { status: 400 });
    }
    const book = await prisma.source.findUnique({ where: { id: params.id }, select: { id: true } });
    if (!book) return NextResponse.json({ error: "Book not found" }, { status: 404 });
    const statement = typeof body.statement === "string" ? body.statement.trim() : null;
    if (statement !== null) await prisma.source.update({ where: { id: params.id }, data: { headerPromptDraft: statement || null } });
    const updated = await applyBookHeader(params.id, svg);
    return NextResponse.json({ success: true, updated });
  } catch (error) {
    console.error("Shared book header update failed:", error);
    return NextResponse.json({ error: "Could not update the shared header." }, { status: 500 });
  }
}
