/*
 * Change history
 * - 2026-12-12: Created. Normalizes book author lists to a comma-separated "A,B" form and
 *   builds the "Title by A,B" reference used for book sources.
 * - 2026-12-12: Added normalizeName, authorKeyOf and splitBookLabel for book identity keys. Names are compared
 *   without accents, punctuation or case, and the author list is sorted so its order does not matter.
 */

// Separators users type between authors: commas, semicolons, pipes, ampersands, plus signs, and the word "and".
const AUTHOR_SEPARATORS = /\s*(?:,|;|\||&|\+|\band\b)\s*/i;

/**
 * Normalizes a free-text author list such as "A and B", "A, B", or "A & B" to "A,B".
 * Empty entries are dropped and internal whitespace is collapsed, so equivalent inputs produce the same label.
 */
export function normalizeAuthors(raw: string): string {
  return raw
    .split(new RegExp(AUTHOR_SEPARATORS.source, "gi"))
    .map((name) => name.replace(/\s+/g, " ").trim())
    .filter((name) => name !== "")
    .join(",");
}

/**
 * Builds the book reference "Title by A,B" from a title and an optional author list.
 * Returns just the trimmed title when no author is given.
 */
export function bookReferenceWithAuthors(title: string, authors: string | undefined): string {
  const cleanTitle = title.trim();
  const names = normalizeAuthors(authors ?? "");
  return names ? `${cleanTitle} by ${names}` : cleanTitle;
}

/**
 * Reduces a name or title to a comparable form: accents and punctuation removed, lowercased, single spaces.
 * "José O'Brien" and "jose obrien" give the same result.
 */
export function normalizeName(text: string): string {
  const combiningMarks = new RegExp("\\p{M}", "gu");
  const notLetterOrDigit = new RegExp("[^\\p{L}\\p{N}]+", "gu");
  return text.normalize("NFD").replace(combiningMarks, "").toLowerCase().replace(notLetterOrDigit, " ").trim();
}

/**
 * Builds the author part of a book key from a stored "A,B" list: each name normalized, de-duplicated, sorted, and joined with "; ".
 * The order the authors were typed in does not change the key, so "C, A, B" and "A, B, C" match.
 */
export function authorKeyOf(authors: string | null | undefined): string {
  const names = normalizeAuthors(authors ?? "").split(",").map(normalizeName).filter(Boolean);
  return Array.from(new Set(names)).sort().join("; ");
}

/**
 * Splits a label such as "Title by A,B" into its title and author list. Only used for labels stored before the author
 * was kept apart from the title; the last " by " is taken as the separator. A label without " by " has no author.
 */
export function splitBookLabel(label: string): { title: string; author: string | null } {
  const index = label.toLowerCase().lastIndexOf(" by ");
  if (index <= 0) return { title: label.trim(), author: null };
  return { title: label.slice(0, index).trim(), author: label.slice(index + 4).trim() || null };
}
