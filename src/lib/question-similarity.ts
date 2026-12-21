import type { QuizQuestion } from "@/lib/quiz-types";

export type SimilarQuestionMatch = {
  question: QuizQuestion;
  score: number;
  matchType: "exact" | "similar";
};

const STOP_WORDS = new Set([
  "the", "and", "for", "with", "that", "this", "from", "are", "was", "were",
  "have", "has", "had", "not", "but", "what", "which", "who", "whom", "when",
  "where", "why", "how", "will", "would", "can", "could", "should", "may",
  "might", "shall", "into", "onto", "upon", "about", "after", "before",
  "between", "below", "above", "under", "over", "each", "every", "some",
  "any", "all", "both", "few", "more", "most", "other", "such", "only",
  "own", "same", "than", "too", "very", "just", "also", "then", "there",
  "here", "your", "their", "its", "our", "his", "her", "you", "they",
  "following", "select", "apply", "enter", "answer", "question", "given",
  "blank", "table", "complete", "study", "below", "show", "shown", "value",
  "values", "using", "used", "use", "true", "false", "output", "printed",
  "code", "return", "returns", "result", "does", "did", "done", "make",
]);

function normalizeText(value: string): string {
  return value
    .replace(/\\r\\n/g, " ")
    .replace(/\\n/g, " ")
    .toLowerCase()
    .replace(/[^a-z0-9\s]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function normalizeCode(value?: string | null): string {
  if (!value) return "";
  return value
    .replace(/\/\/.*$/gm, "")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/\s+/g, "")
    .toLowerCase();
}

function significantTokens(value: string): Set<string> {
  const norm = normalizeText(value);
  const words = norm.split(" ").filter((w) => w.length >= 3 && !STOP_WORDS.has(w));
  return new Set(words);
}

function jaccardSimilarity(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let overlap = 0;
  for (const token of Array.from(a)) {
    if (b.has(token)) overlap += 1;
  }
  const union = a.size + b.size - overlap;
  return union === 0 ? 0 : overlap / union;
}

function diceCodeSimilarity(a: string, b: string): number {
  if (!a || !b) return 0;
  if (a === b) return 1;
  if (a.length < 4 || b.length < 4) return a === b ? 1 : 0;
  const bigramsA = new Map<string, number>();
  for (let i = 0; i < a.length - 1; i++) {
    const bg = a.slice(i, i + 2);
    bigramsA.set(bg, (bigramsA.get(bg) ?? 0) + 1);
  }
  let hits = 0;
  for (let i = 0; i < b.length - 1; i++) {
    const bg = b.slice(i, i + 2);
    const count = bigramsA.get(bg) ?? 0;
    if (count > 0) {
      hits += 1;
      bigramsA.set(bg, count - 1);
    }
  }
  return (2 * hits) / (a.length - 1 + (b.length - 1));
}

export function computeQuestionSimilarity(
  candidate: Pick<QuizQuestion, "prompt" | "code">,
  existing: Pick<QuizQuestion, "prompt" | "code">,
): { score: number; matchType: "exact" | "similar" } | null {
  const normA = normalizeText(candidate.prompt);
  const normB = normalizeText(existing.prompt);
  if (!normA || !normB) return null;

  const codeA = normalizeCode(candidate.code);
  const codeB = normalizeCode(existing.code);
  const bothHaveCode = codeA.length > 0 && codeB.length > 0;

  if (normA === normB) {
    if (bothHaveCode) {
      const codeSim = diceCodeSimilarity(codeA, codeB);
      if (codeSim >= 0.95) return { score: 1, matchType: "exact" };
      if (codeSim >= 0.72) return { score: codeSim, matchType: "similar" };
      // Same generic prompt (e.g. "What is printed?") but different code snippets.
      return null;
    }
    return { score: 1, matchType: "exact" };
  }

  const tokensA = significantTokens(candidate.prompt);
  const tokensB = significantTokens(existing.prompt);
  if (tokensA.size === 0 || tokensB.size === 0) return null;

  let shared = 0;
  for (const t of Array.from(tokensA)) {
    if (tokensB.has(t)) shared += 1;
  }

  const jaccard = jaccardSimilarity(tokensA, tokensB);
  const minSize = Math.min(tokensA.size, tokensB.size);
  const containment = minSize > 0 ? shared / minSize : 0;

  // If both prompts are short/generic and both carry code, weigh code similarity heavily.
  if (bothHaveCode && minSize <= 4) {
    const codeSim = diceCodeSimilarity(codeA, codeB);
    if (codeSim >= 0.8) {
      return { score: Math.max(jaccard, codeSim), matchType: codeSim >= 0.97 && jaccard >= 0.9 ? "exact" : "similar" };
    }
    return null;
  }

  // Flag as similar when there is strong token overlap.
  if (shared >= 3 && (jaccard >= 0.62 || (containment >= 0.82 && jaccard >= 0.5))) {
    const score = Math.min(0.99, Math.max(jaccard, containment * 0.9));
    return { score, matchType: "similar" };
  }

  // Very short non-code prompts: require very high similarity.
  if (!bothHaveCode && minSize <= 2 && jaccard >= 0.8) {
    return { score: jaccard, matchType: "similar" };
  }

  return null;
}

export function findSimilarQuestion(
  candidate: QuizQuestion,
  existingQuestions: QuizQuestion[],
  excludeId?: string,
): SimilarQuestionMatch | null {
  let best: SimilarQuestionMatch | null = null;
  for (const existing of existingQuestions) {
    if (excludeId && existing.id === excludeId) continue;
    const match = computeQuestionSimilarity(candidate, existing);
    if (!match) continue;
    if (!best || match.matchType === "exact" && best.matchType !== "exact" || match.score > best.score) {
      best = {
        question: existing,
        score: match.score,
        matchType: match.matchType,
      };
      if (best.matchType === "exact") return best;
    }
  }
  return best;
}

export function buildDuplicateMatches(
  generated: QuizQuestion[],
  existingQuestions: QuizQuestion[],
): Record<string, { existingId: string; existingPrompt: string; matchType?: "exact" | "similar"; score?: number }> {
  const duplicateMatches: Record<
    string,
    { existingId: string; existingPrompt: string; matchType?: "exact" | "similar"; score?: number }
  > = {};
  for (const q of generated) {
    const match = findSimilarQuestion(q, existingQuestions);
    if (match) {
      duplicateMatches[q.id] = {
        existingId: match.question.id,
        existingPrompt: match.question.prompt,
        matchType: match.matchType,
        score: match.score,
      };
    }
  }
  return duplicateMatches;
}
