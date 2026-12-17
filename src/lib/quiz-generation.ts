// Change history
// - 2026-12-17: Added quiz draft generation helpers that seed from lesson quiz content and top up from lesson text.

import type { QuizQuestion } from "@/lib/teacher-classrooms";
import { normalizeQuizQuestion } from "@/lib/teacher-classrooms";

export type QuizSourceLesson = {
  id: string;
  title: string;
  summary: string | null;
  content: string;
  category?: { name: string } | null;
  contents?: { type: string; content: string; order?: number }[];
};

const STOP_WORDS = new Set([
  "about", "above", "after", "again", "against", "because", "before", "being", "below", "between", "could", "doing",
  "during", "every", "further", "having", "their", "there", "these", "thing", "think", "those", "through", "under",
  "where", "which", "while", "would", "other", "should", "first", "second", "often", "using", "based", "example",
  "examples", "important", "different", "simple", "process", "learners", "learner", "students", "student", "teacher",
  "lesson", "lessons", "content", "material", "answer", "question", "questions", "following", "correct", "option",
  "options", "supports", "support", "within", "without", "around", "almost", "always", "never", "still", "also",
  "however", "therefore", "instead", "though", "although", "become", "becomes", "makes", "making", "known", "called",
]);

function hashText(value: string): number {
  let hash = 0;
  for (let index = 0; index < value.length; index++) {
    hash = ((hash << 5) - hash + value.charCodeAt(index)) | 0;
  }
  return Math.abs(hash);
}

function shuffleWithSeed<T>(items: T[], seed: string): T[] {
  const result = [...items];
  let state = hashText(seed) || 1;
  for (let index = result.length - 1; index > 0; index--) {
    state = (state * 1664525 + 1013904223) >>> 0;
    const swapIndex = state % (index + 1);
    [result[index], result[swapIndex]] = [result[swapIndex], result[index]];
  }
  return result;
}

function normalizeKey(value: string): string {
  return value.toLowerCase().replace(/\s+/g, " ").trim();
}

/** Reads quiz-type lesson contents and converts them into teacher quiz question shape. */
export function extractLessonQuizQuestions(lessons: QuizSourceLesson[]): QuizQuestion[] {
  const questions: QuizQuestion[] = [];
  const seen = new Set<string>();
  for (const lesson of lessons) {
    const quizRows = (lesson.contents ?? [])
      .filter((item) => item.type.toLowerCase() === "quiz")
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
    for (const row of quizRows) {
      try {
        const parsed = JSON.parse(row.content) as Record<string, unknown> | null;
        if (!parsed || typeof parsed !== "object") continue;
        const candidate = {
          prompt: typeof parsed.prompt === "string" ? parsed.prompt : typeof parsed.question === "string" ? parsed.question : "",
          options: parsed.options,
          correctAnswer: parsed.correctAnswer ?? parsed.answerIndex,
        };
        const question = normalizeQuizQuestion(candidate);
        if (!question) continue;
        const key = normalizeKey(question.prompt);
        if (seen.has(key)) continue;
        seen.add(key);
        questions.push({ ...question, sourceLessonTitle: lesson.title } as QuizQuestion & { sourceLessonTitle?: string });
      } catch {
        // Ignore malformed lesson quiz content.
      }
    }
  }
  return questions.map(({ prompt, options, correctAnswer }) => ({ prompt, options, correctAnswer }));
}

function lessonTextMaterial(lesson: QuizSourceLesson): string[] {
  const parts: string[] = [];
  if (lesson.summary) parts.push(lesson.summary);
  if (lesson.content) parts.push(...lesson.content.split(/\n\s*\n/).map((part) => part.trim()));
  for (const item of lesson.contents ?? []) {
    if (!item.content?.trim()) continue;
    const type = item.type.toLowerCase();
    if (type === "text" || type === "source") {
      parts.push(item.content.trim());
      continue;
    }
    if (type === "takeaways") {
      try {
        const parsed = JSON.parse(item.content) as unknown;
        if (Array.isArray(parsed)) parts.push(...parsed.filter((entry): entry is string => typeof entry === "string").map((entry) => entry.trim()));
      } catch { /* ignore */ }
      continue;
    }
    if (type === "application") {
      try {
        const parsed = JSON.parse(item.content) as { application?: unknown; useCases?: unknown };
        for (const list of [parsed.application, parsed.useCases]) {
          if (Array.isArray(list)) parts.push(...list.filter((entry): entry is string => typeof entry === "string").map((entry) => entry.trim()));
        }
      } catch { /* ignore */ }
    }
  }
  return parts.filter((part) => part.length > 0);
}

function splitSentences(parts: string[]): string[] {
  const sentences: string[] = [];
  for (const part of parts) {
    const cleaned = part.replace(/^[-*•\d.)\s]+/, "").replace(/\*\*/g, "").replace(/\s+/g, " ").trim();
    for (const sentence of cleaned.split(/(?<=[.!?])\s+/)) {
      const trimmed = sentence.trim();
      if (trimmed.length >= 45 && trimmed.length <= 230 && trimmed.split(" ").length >= 7) {
        sentences.push(trimmed);
      }
    }
  }
  return sentences;
}

function candidateWords(text: string): string[] {
  return Array.from(new Set(
    (text.match(/[A-Za-z][A-Za-z-]{4,}/g) ?? [])
      .map((word) => word.trim())
      .filter((word) => word.length >= 5 && !STOP_WORDS.has(word.toLowerCase()))
  ));
}

/** Builds reviewable cloze-style draft questions from lesson text when stored lesson quizzes are unavailable. */
function fallbackQuestionsFromLessonText(lessons: QuizSourceLesson[], count: number, existingPrompts: Set<string>): QuizQuestion[] {
  const sentences = lessons.flatMap((lesson) => splitSentences(lessonTextMaterial(lesson)).map((sentence) => ({ sentence, lesson })));
  const allWords = candidateWords(lessons.map((lesson) => lessonTextMaterial(lesson).join(" ")).join(" "));
  if (allWords.length < 4) return [];

  const generated: QuizQuestion[] = [];
  for (const { sentence, lesson } of sentences) {
    if (generated.length >= count) break;
    const wordsInSentence = candidateWords(sentence);
    if (wordsInSentence.length === 0) continue;
    // Prefer a distinctive word that occurs once in the sentence.
    const answer = wordsInSentence
      .filter((word) => (sentence.match(new RegExp(`\\b${word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "gi")) ?? []).length === 1)
      .sort((a, b) => b.length - a.length)[0];
    if (!answer) continue;
    const prompt = `Fill in the blank: ${sentence.replace(new RegExp(`\\b${answer.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i"), "_____")}`;
    const promptKey = normalizeKey(prompt);
    if (existingPrompts.has(promptKey) || prompt.length > 1000) continue;

    const decoyPool = shuffleWithSeed(
      allWords.filter((word) => {
        const lower = word.toLowerCase();
        return lower !== answer.toLowerCase() && !sentence.toLowerCase().includes(lower);
      }),
      `${lesson.id}:${prompt}`,
    );
    if (decoyPool.length < 3) continue;
    const options = shuffleWithSeed([answer, ...decoyPool.slice(0, 3)], prompt);
    const normalized = normalizeQuizQuestion({
      prompt,
      options,
      correctAnswer: options.findIndex((option) => option === answer),
    });
    if (!normalized) continue;
    existingPrompts.add(promptKey);
    generated.push(normalized);
  }
  return generated;
}

/** Generates question bank entries for selected lessons, reusing lesson quizzes then topping up from lesson text. */
export function generateQuizQuestionsFromLessons(
  lessons: QuizSourceLesson[],
  count: number,
  existingQuestions: QuizQuestion[] = [],
): QuizQuestion[] {
  const target = Math.max(1, Math.min(50, Math.floor(count)));
  const seen = new Set(existingQuestions.map((question) => normalizeKey(question.prompt)));
  const generated: QuizQuestion[] = [];
  const push = (question: QuizQuestion) => {
    const key = normalizeKey(question.prompt);
    if (seen.has(key)) return;
    seen.add(key);
    generated.push(question);
  };

  for (const question of extractLessonQuizQuestions(lessons)) {
    if (generated.length >= target) break;
    push(question);
  }
  if (generated.length < target) {
    for (const question of fallbackQuestionsFromLessonText(lessons, target - generated.length, seen)) {
      if (generated.length >= target) break;
      generated.push(question);
    }
  }
  return generated.slice(0, target);
}

export function quizSourceLessonsInclude() {
  return {
    orderBy: [{ order: "asc" as const }, { id: "asc" as const }],
    select: { type: true, content: true, order: true },
  };
}
