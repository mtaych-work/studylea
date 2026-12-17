/*
 * Change history
 * - 2026-12-12: Stored book labels no longer carry the type prefix. sourceKey ignores the prefix, so existing
 *   prefixed rows and new ones resolve to the same book, and sharedBookForSource stores the unprefixed title.
 * - 2026-12-12: sharedBookForSource accepts an optional author. It is stored when a book is created and
 *   backfilled onto an existing book that has none.
 * - 2026-12-12: booksForSourceText resolves a source name to its book(s) by the lessons' bookId first,
 *   falling back to the source label only when no lesson is linked.
 * - 2026-12-12: New book titles drop the trailing " by <author>" when the author is stored on Book.author,
 *   so generating a book again no longer reintroduces the suffix. sourceKey still uses the full label.
 * - 2026-12-12: sourceKey now includes the source type ("type::names"), so a book and an idea with the same name
 *   are separate books. sourceNamesOf reads the names back out of a stored key. Lesson source text has no type,
 *   so booksForSourceText's fallback matches on the names only.
 * - 2026-12-12: Book identity is now title plus author. sourceKey builds "type::title::authors" from normalized
 *   parts (accents, case, punctuation and author order ignored). Book.titleKey and Book.authorKey are stored
 *   alongside it so same-title books can be found. sourceNamesOf reads the title, and the name fallback matches titleKey.
 * - 2026-12-12: sharedBookForSource takes the source parts and type; the author is no longer backfilled onto a
 *   matched book, because the author is part of the key.
 */

import { Prisma } from "@prisma/client";
import prisma from "@/lib/prisma";
import { authorKeyOf, normalizeAuthors, normalizeName, splitBookLabel } from "@/lib/book-author";

/** One source as stored on a book: its title and, for books, its author list ("A,B"). */
export type SourcePart = { title: string; author?: string | null };

/**
 * Finds the book(s) behind a source name as shown on lessons. The lessons' bookId is used first; the source name is matched only when no lesson is linked to a book yet.
 */
export async function booksForSourceText(source: string) {
  const select = { id: true, title: true, author: true, sourceType: true, sourceSummary: true, headerSvg: true, headerPromptDraft: true } as const;
  const linked = await prisma.lesson.findMany({
    where: { sourceId: { not: null }, contents: { some: { type: "source", content: source } } },
    distinct: ["sourceId"],
    select: { sourceId: true },
  });
  if (linked.length) {
    return prisma.source.findMany({ where: { id: { in: linked.map((lesson) => lesson.sourceId as string) } }, select, orderBy: { createdAt: "asc" } });
  }
  // Lesson source text carries no type, and may still end in " by <author>". Both the full text and its title part are tried.
  const parts = source.split(" | ");
  const titleKey = parts.map(normalizeName).join(" | ");
  const titleOnlyKey = parts.map((part) => normalizeName(splitBookLabel(part).title)).join(" | ");
  return prisma.source.findMany({ where: { titleKey: { in: Array.from(new Set([titleKey, titleOnlyKey])) } }, select, orderBy: { createdAt: "asc" } });
}

/**
 * Writes a book's shared card header and refreshes every lesson that uses it.
 * Lessons whose header the admin generated for that lesson alone (headerSource "custom") are left as they are.
 * Returns how many lessons received the header.
 */
export async function applyBookHeader(bookId: string, svg: string): Promise<number> {
  return prisma.$transaction(async (tx) => {
    await tx.source.update({ where: { id: bookId }, data: { headerSvg: svg } });
    return setLessonsHeader(tx, { sourceId: bookId }, svg);
  });
}

/**
 * Removes the type prefix ("Book: ", "Website: ", "Article: ", "Idea: ") from a source label, leaving the name.
 */
export function stripSourceType(label: string): string {
  return label.trim().replace(/^(?:book|website|article|idea):\s*/i, "").trim();
}

/**
 * Reads a source type from a label prefix ("Website: ...", "Article: ...", "Idea: ..."); labels without a known prefix are books.
 */
export function sourceTypeOf(label: string): string {
  const prefix = label.trim().split(":")[0].trim().toLowerCase();
  return { website: "website", article: "article", idea: "idea" }[prefix] ?? "book";
}

/**
 * Builds the normalized, sorted, de-duplicated list of parts for a book key. Each part is a normalized title and its normalized author list.
 */
function normalizedParts(parts: SourcePart[]): Array<{ titleKey: string; authorKey: string }> {
  const unique = new Map<string, { titleKey: string; authorKey: string }>();
  for (const part of parts) {
    const titleKey = normalizeName(stripSourceType(part.title));
    if (!titleKey) continue;
    const authorKey = authorKeyOf(part.author);
    unique.set(`${titleKey}::${authorKey}`, { titleKey, authorKey });
  }
  return Array.from(unique.values()).sort((a, b) => (`${a.titleKey}::${a.authorKey}` < `${b.titleKey}::${b.authorKey}` ? -1 : 1));
}

/**
 * Identifies a book by its source type, title and author ("type::title::authors"), ignoring case, accents, punctuation and author order.
 * Lessons from the same source share one book whatever category they are in. The same title by another author is a different book.
 */
export function sourceKey(parts: SourcePart[], type: string): string {
  return `${type}::${normalizedParts(parts).map((part) => `${part.titleKey}::${part.authorKey}`).join(" | ")}`;
}

/**
 * Returns the stored key fields for a book: sourceSummary (the unique key), plus titleKey and authorKey for lookups by title.
 */
export function bookKeyFields(parts: SourcePart[], type: string): { sourceSummary: string; titleKey: string; authorKey: string } {
  const normalized = normalizedParts(parts);
  return {
    sourceSummary: sourceKey(parts, type),
    titleKey: normalized.map((part) => part.titleKey).join(" | "),
    authorKey: normalized.map((part) => part.authorKey).join(" | "),
  };
}

/**
 * Returns a book's source names: its title split on " | " when it covers several sources.
 */
export function sourceNamesOf(title: string): string[] {
  return title.split(" | ").map((name) => name.trim()).filter(Boolean);
}

/**
 * Finds or creates the one book for these sources. A header is stored only when the book has none yet, so an existing shared header is kept.
 */
export async function sharedBookForSource(
  client: Prisma.TransactionClient,
  parts: SourcePart[],
  header: { svg: string | null; statement: string | null },
  type: string,
) {
  const fields = bookKeyFields(parts, type);
  const book = await client.source.upsert({
    where: { sourceSummary: fields.sourceSummary },
    create: {
      title: parts.map((part) => stripSourceType(part.title)).join(" | "),
      author: parts.length === 1 ? normalizeAuthors(parts[0].author ?? "") || null : null,
      ...fields,
      sourceType: type,
      headerSvg: header.svg,
      headerPromptDraft: header.statement,
    },
    update: {},
  });
  if (book.headerSvg || !header.svg) return book;
  return client.source.update({ where: { id: book.id }, data: { headerSvg: header.svg, headerPromptDraft: header.statement } });
}


async function setLessonsHeader(tx: Prisma.TransactionClient, where: Prisma.LessonWhereInput, svg: string | null): Promise<number> {
  // headerSource is null for lessons without a recorded source; SQL "<> 'custom'" would skip them, so include nulls explicitly.
  const lessons = await tx.lesson.findMany({ where: { ...where, OR: [{ headerSource: null }, { headerSource: { not: "custom" } }] }, select: { id: true } });
  const lessonIds = lessons.map((lesson) => lesson.id);
  if (!lessonIds.length) return 0;
  await tx.lessonContent.deleteMany({ where: { lessonId: { in: lessonIds }, type: "header" } });
  if (svg) {
    await tx.lessonContent.createMany({ data: lessonIds.map((lessonId) => ({ lessonId, type: "header", content: svg, order: -3 })) });
  }
  await tx.lesson.updateMany({ where: { id: { in: lessonIds } }, data: { headerSource: svg ? "book" : null } });
  return lessonIds.length;
}

/**
 * Removes a book's shared header. Lessons that use it fall back to the built-in design; lessons with a custom header keep it.
 * Returns how many lessons lost the shared header.
 */
export async function clearBookHeader(bookId: string): Promise<number> {
  return prisma.$transaction(async (tx) => {
    await tx.source.update({ where: { id: bookId }, data: { headerSvg: null } });
    return setLessonsHeader(tx, { sourceId: bookId }, null);
  });
}

/**
 * Works out where a lesson's header now comes from: "book" when it matches the book's shared header, "custom" when it is a different image, and null when there is no header or no book.
 */
export async function headerSourceFor(bookId: string | null | undefined, svg: string | null): Promise<string | null> {
  if (!bookId || !svg) return null;
  const book = await prisma.source.findUnique({ where: { id: bookId }, select: { headerSvg: true } });
  if (!book) return null;
  return book.headerSvg === svg ? "book" : "custom";
}
