/**
 * Extracts and sanitizes inline SVG markup returned by an LLM so it can be
 * rendered safely inside quiz questions and previews.
 */
export function extractAndSanitizeSvg(raw: string): string | null {
  if (!raw || typeof raw !== "string") return null;

  // Extract the first <svg ...>...</svg> block (strips markdown fences or prose).
  const match = raw.match(/<svg[\s\S]*?<\/svg>/i);
  if (!match) return null;

  let svg = match[0];

  // Remove dangerous elements completely.
  svg = svg.replace(/<\s*(script|foreignObject|iframe|object|embed|link|meta|base)\b[\s\S]*?<\s*\/\s*\1\s*>/gi, "");
  svg = svg.replace(/<\s*(script|foreignObject|iframe|object|embed|link|meta|base)\b[^>]*\/?\s*>/gi, "");

  // Remove inline event handlers (onClick, onload, onerror, etc.).
  svg = svg.replace(/\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "");

  // Remove javascript: or data:text/html URLs in href / xlink:href / src attributes.
  svg = svg.replace(
    /\s+(?:xlink:)?(?:href|src)\s*=\s*(?:"\s*(?:javascript:|data:text\/html|vbscript:)[^"]*"|'\s*(?:javascript:|data:text\/html|vbscript:)[^']*')/gi,
    "",
  );

  // Guard against overly huge payloads.
  if (svg.length > 40000) return null;

  return svg.trim();
}
