/*
 * Change history
 * - 2026-12-12: Created. Turns a stored source label into the name shown to people. The type
 *   prefix ("Book: ", "Website: ", "Article: ", "Idea: ") is dropped, and the author comes from
 *   Book.author. Older book labels carry a trailing " by ..." that is trimmed, so the author is
 *   shown once, from the author field.
 * - 2026-12-13: Multiple authors are shown separated by ", " (for example "Benjamin Graham, David Dodd"); the stored form stays "A,B".
 */

const TYPE_PREFIX = /^(Book|Website|Article|Idea):\s*/i;
const BOOK_AUTHOR_SUFFIX = /\s+by\s+[^|]*$/i;

/**
 * Returns the display name for a stored source label, for example
 * "Book: Atomic Habits by James Clear" with author "James Clear" becomes "Atomic Habits by James Clear".
 * Multiple labels ("A | B") are joined without an author.
 */
export function sourceDisplayName(source: string | null | undefined, author?: string | null): string {
  const label = source?.trim() ?? "";
  if (!label) return "";
  const names = label.split(" | ").map((part) => {
    const trimmed = part.trim();
    const type = TYPE_PREFIX.exec(trimmed)?.[1]?.toLowerCase();
    const name = trimmed.replace(TYPE_PREFIX, "");
    // Labels without a prefix are books, matching sourceTypeOf in book-header.ts.
    return type === undefined || type === "book" ? name.replace(BOOK_AUTHOR_SUFFIX, "") : name;
  });
  const bookAuthor = author?.split(",").map((name) => name.trim()).filter(Boolean).join(", ");
  return names.length === 1 && bookAuthor ? `${names[0]} by ${bookAuthor}` : names.join(" | ");
}
