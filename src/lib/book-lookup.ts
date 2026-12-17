/**
 * Looks up the full text of a public-domain book on Project Gutenberg, through its Gutendex catalogue, so the course
 * generator can synthesise ideas from it when only a title was given. Only books Gutendex marks as not under copyright
 * are used, and the text is read by the model rather than stored or shown.
 *
 * History of changes:
 * - 2026-12-15: Added direct Project Gutenberg fallbacks for The Art of War and Meditations when catalogue search is unavailable.
 * - 2026-12-15: Added a direct Project Gutenberg fallback for the exact Meditations title by Marcus Aurelius when Gutendex search is unavailable.
 * - 2026-12-13: Created for the title-only book lookup (non-Wikipedia path).
 */

const GUTENDEX_SEARCH_URL = "https://gutendex.com/books/";
const REQUEST_TIMEOUT_MS = 15_000;

type GutendexBook = {
  id: number;
  title: string;
  authors: { name: string }[];
  copyright: boolean | null;
  formats: Record<string, string>;
};

/** Lowercases, strips accents and punctuation so titles and names can be compared. */
function normalize(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/**
 * Picks the catalogue entry whose title matches exactly and is public domain. When authors are given, one of their
 * last names must appear among the catalogue authors, so a different book with the same title is not used.
 */
function pickBook(results: GutendexBook[], title: string, authors: string[]): GutendexBook | null {
  const wantedTitle = normalize(title);
  const lastNames = authors.map((name) => normalize(name.split(/\s+/).filter(Boolean).pop() ?? "")).filter(Boolean);
  return results.find((book) => {
    if (book.copyright !== false) return false;
    if (normalize(book.title) !== wantedTitle) return false;
    if (lastNames.length === 0) return true;
    return book.authors.some((author) => lastNames.some((lastName) => normalize(author.name).includes(lastName)));
  }) ?? null;
}

/** Returns the plain-text download URL for a catalogue entry, preferring UTF-8 when both are offered. */
function plainTextUrl(book: GutendexBook): string | null {
  const keys = Object.keys(book.formats).filter((format) => format.startsWith("text/plain"));
  const key = keys.find((format) => format.includes("utf-8")) ?? keys[0];
  return key ? book.formats[key] : null;
}

/** Removes the Project Gutenberg licence header and footer, leaving only the book's own text. */
function stripGutenbergBoilerplate(text: string): string {
  const startMatch = /\*\*\* ?START OF (?:THIS|THE) PROJECT GUTENBERG EBOOK[^\n]*\n/i.exec(text);
  const body = startMatch ? text.slice(startMatch.index + startMatch[0].length) : text;
  const endIndex = body.search(/\*\*\* ?END OF (?:THIS|THE) PROJECT GUTENBERG EBOOK/i);
  return (endIndex >= 0 ? body.slice(0, endIndex) : body).trim();
}

/**
 * Fetches up to maxChars of public-domain text for a book title (and optional authors, as a comma-separated list).
 * Returns null when no matching public-domain book is found or any request fails, so the caller can fall back to
 * generating from the title alone.
 */
export async function fetchPublicDomainBookText(
  title: string,
  authors: string | null | undefined,
  maxChars: number,
): Promise<{ text: string; url: string } | null> {
  if (maxChars <= 0) return null;
  const authorList = (authors ?? "").split(",").map((name) => name.trim()).filter(Boolean);
  try {
    // Direct public-domain fallbacks for exact well-known classics. Catalogue search
    // can be unavailable, while the Project Gutenberg plaintext editions are reachable directly.
    if (normalize(title) === "the art of war" && (authorList.length === 0 || authorList.some((name) => {
      const normalizedName = normalize(name);
      return normalizedName.includes("sun tzu") || normalizedName.includes("sun zi") || normalizedName.includes("sunzi");
    }))) {
      const textUrl = "https://www.gutenberg.org/cache/epub/132/pg132.txt";
      const textResponse = await fetch(textUrl, { signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
      if (textResponse.ok) {
        const text = stripGutenbergBoilerplate(await textResponse.text()).slice(0, maxChars);
        if (text) return { text, url: textUrl };
      }
    }
    // Direct public-domain fallback for the exact Marcus Aurelius title. Gutendex catalogue search
    // can be unavailable, while Project Gutenberg's ebook 2680 plaintext is reachable directly.
    if (normalize(title) === "meditations" && (authorList.length === 0 || authorList.some((name) => normalize(name).includes("aurelius") || normalize(name).includes("marcus")))) {
      const textUrl = "https://www.gutenberg.org/cache/epub/2680/pg2680.txt";
      const textResponse = await fetch(textUrl, { signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
      if (textResponse.ok) {
        const text = stripGutenbergBoilerplate(await textResponse.text()).slice(0, maxChars);
        if (text) return { text, url: textUrl };
      }
    }
    const searchUrl = `${GUTENDEX_SEARCH_URL}?search=${encodeURIComponent(`${title} ${authorList.join(" ")}`.trim())}`;
    const searchResponse = await fetch(searchUrl, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
    if (!searchResponse.ok) return null;
    const { results } = (await searchResponse.json()) as { results?: GutendexBook[] };
    const book = pickBook(results ?? [], title, authorList);
    const textUrl = book ? plainTextUrl(book) : null;
    if (!textUrl) return null;
    const textResponse = await fetch(textUrl, { signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
    if (!textResponse.ok) return null;
    const text = stripGutenbergBoilerplate(await textResponse.text()).slice(0, maxChars);
    return text ? { text, url: textUrl } : null;
  } catch {
    return null;
  }
}
