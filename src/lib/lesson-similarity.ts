const STOP_WORDS = new Set(["the", "and", "for", "with", "that", "this", "from", "are", "was", "were", "have", "has", "its", "into", "your", "you", "their", "they", "not", "but", "can", "will", "about", "which", "when", "what", "also"]);

export const SIMILAR_LESSON_THRESHOLD = 0.5;

type LessonText = { title: string; description: string | null; content: string | null; contents: { content: string }[] };

export function lessonWordSet(lesson: LessonText): Set<string> {
  const texts = lesson.contents.length ? lesson.contents.map((part) => part.content) : lesson.content ? [lesson.content] : [];
  const words = [lesson.title, lesson.description ?? "", ...texts].join(" ").normalize("NFKC").toLowerCase().split(/[^a-z0-9\u00c0-\u024f]+/).filter(Boolean);
  return new Set(words.filter((word) => word.length > 2 && !STOP_WORDS.has(word)));
}

// Jaccard similarity: shared words divided by all distinct words across both lessons.
export function wordSimilarity(a: Set<string>, b: Set<string>): number {
  if (!a.size || !b.size) return 0;
  let shared = 0;
  for (const word of Array.from(a)) if (b.has(word)) shared++;
  return shared / (a.size + b.size - shared);
}
