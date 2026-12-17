export type DeepDive = { paragraphIndex: number; topic: string; body: string };

export const DEEP_DIVE_CONTENT_TYPE = "deepdive";
const MAX_DEEP_DIVES_PER_LESSON = 5;

// paragraphIndex is zero-based and points at the lesson's text paragraphs in order.
export function normalizeDeepDives(input: unknown, paragraphCount: number): DeepDive[] {
  if (!Array.isArray(input)) return [];
  const result: DeepDive[] = [];
  for (const item of input) {
    if (!item || typeof item !== "object") continue;
    const { paragraphIndex, topic, body } = item as Record<string, unknown>;
    if (typeof paragraphIndex !== "number" || !Number.isInteger(paragraphIndex)) continue;
    if (paragraphIndex < 0 || paragraphIndex >= paragraphCount) continue;
    if (typeof topic !== "string" || topic.trim() === "") continue;
    if (typeof body !== "string" || body.trim() === "") continue;
    result.push({ paragraphIndex, topic: topic.trim().slice(0, 160), body: body.trim().slice(0, 3000) });
    if (result.length >= MAX_DEEP_DIVES_PER_LESSON) break;
  }
  return result;
}

export function serializeDeepDive(item: DeepDive): string {
  return JSON.stringify({ paragraphIndex: item.paragraphIndex, topic: item.topic, body: item.body });
}

export function parseDeepDiveContent(content: string): DeepDive | null {
  try {
    const data = JSON.parse(content) as Partial<DeepDive>;
    if (typeof data.paragraphIndex !== "number" || typeof data.topic !== "string" || typeof data.body !== "string") return null;
    return { paragraphIndex: data.paragraphIndex, topic: data.topic, body: data.body };
  } catch {
    return null;
  }
}
