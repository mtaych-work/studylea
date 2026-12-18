/*
 * Change history
 * - 2026-12-12: The book is resolved through booksForSourceText (lesson bookId first) and updated by ID.
 * - 2026-12-12: The book title saved by a rename has any type prefix removed, so stored book names carry no prefix.
 * - 2026-12-12: The new book key is built from the book's stored sourceType and author (bookKeyFields), and titleKey and authorKey are updated with it.
 */

import { NextResponse } from "next/server";
import { getActiveSession } from "@/lib/account-access";
import prisma from "@/lib/prisma";
import { booksForSourceText, bookKeyFields, stripSourceType } from "@/lib/book-header";

async function requireAdmin() {
  const session = await getActiveSession();
  return session && session.user.role?.toUpperCase() === "ADMIN" ? session : null;
}

function nameFrom(value: unknown): string {
  return typeof value === "string" ? value.trim().slice(0, 500) : "";
}

// Renames a source on every lesson that shows it, and on its book so future generations and headers use the new name.
export async function PATCH(req: Request) {
  if (!(await requireAdmin())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const body = await req.json().catch(() => null);
    const source = nameFrom(body?.source);
    const name = nameFrom(body?.name);
    if (!source) return NextResponse.json({ error: "Choose a source." }, { status: 400 });
    if (!name) return NextResponse.json({ error: "Enter a source name." }, { status: 400 });
    if (name === source) return NextResponse.json({ success: true, lessons: 0 });

    const book = (await booksForSourceText(source))[0] ?? null;
    // The renamed book keeps its author; only the title part of its key changes.
    const fields = bookKeyFields([{ title: stripSourceType(name), author: book?.author ?? null }], book?.sourceType ?? "book");
    if (book && fields.sourceSummary !== book.sourceSummary) {
      const clash = await prisma.source.findUnique({ where: { sourceSummary: fields.sourceSummary }, select: { id: true } });
      if (clash) {
        return NextResponse.json({ error: "Another book already uses this name. Choose a name that is not used yet." }, { status: 409 });
      }
    }

    const lessons = await prisma.$transaction(async (tx) => {
      const updated = await tx.lessonContent.updateMany({ where: { type: "source", content: source }, data: { content: name } });
      if (book) await tx.source.update({ where: { id: book.id }, data: { title: stripSourceType(name), ...fields } });
      return updated.count;
    });
    return NextResponse.json({ success: true, lessons });
  } catch (error) {
    console.error("Source rename failed:", error);
    return NextResponse.json({ error: "Could not rename the source." }, { status: 500 });
  }
}
