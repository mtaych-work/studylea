// Change history
// - 2026-12-17: Added quiz draft generation helpers that seed from lesson quiz content and top up from lesson text.

import { callActiveLLM, callImageLLM } from "@/lib/llm";
import { callTutorImageLLM, callTutorLLM } from "@/lib/tutor-llm";
import { extractAndSanitizeSvg } from "@/lib/svg-sanitize";
import {
  QUESTION_FORMATS,
  normalizeQuizQuestion,
  type QuestionFormat,
  type QuizQuestion,
} from "@/lib/quiz-types";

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
  "examples", "important", "different", "simple", "process", "learners", "learner", "students", "student", "tutor",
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

/** Reads quiz-type lesson contents and converts them into tutor quiz question shape. */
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
          type: "MCQ_SINGLE",
          topic: lesson.category?.name?.trim() || "General",
          isActive: true,
          prompt: typeof parsed.prompt === "string" ? parsed.prompt : typeof parsed.question === "string" ? parsed.question : "",
          options: parsed.options,
          correctAnswer: parsed.correctAnswer ?? parsed.answerIndex,
        };
        const question = normalizeQuizQuestion(candidate, questions.length);
        if (!question) continue;
        const key = normalizeKey(question.prompt);
        if (seen.has(key)) continue;
        seen.add(key);
        questions.push(question);
      } catch {
        // Ignore malformed lesson quiz content.
      }
    }
  }
  return questions;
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
      type: "MCQ_SINGLE",
      topic: lesson.category?.name?.trim() || "General",
      isActive: true,
      prompt,
      options,
      correctAnswer: options.findIndex((option) => option === answer),
    }, generated.length);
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

function extractJsonArray(raw: string): unknown[] {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  const start = candidate.indexOf("[");
  const end = candidate.lastIndexOf("]");
  if (start === -1 || end === -1 || end <= start) return [];
  try {
    const parsed = JSON.parse(candidate.slice(start, end + 1)) as unknown;
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export type TutorCallerContext = { userId: string; role: string };

export type LLMQuizGenerationOptions = {
  topic: string;
  count: number;
  formats?: QuestionFormat[];
  lessons?: QuizSourceLesson[];
  materials?: { name: string; text: string }[];
  instructions?: string;
  existingQuestions?: QuizQuestion[];
  includeDiagrams?: boolean;
  tutorContext?: TutorCallerContext;
};

const MAX_DIAGRAMS_PER_BATCH = 4;

/**
 * Generates a single clean, self-contained SVG diagram for a quiz question
 * using the configured image LLM role. Returns null when generation fails.
 */
export async function generateQuestionDiagramSvg(input: {
  prompt: string;
  topic?: string;
  visualSpec?: string;
  code?: string;
  tutorContext?: TutorCallerContext;
}): Promise<{ diagramSvg: string; diagramCaption: string } | null> {
  const systemPrompt = [
    "You are an expert educational diagram illustrator.",
    "Return ONLY a single clean, self-contained <svg>...</svg> element (no markdown fences, no commentary).",
    'Use viewBox="0 0 640 320" (or similar landscape ratio) with a clean white background (<rect width="100%" height="100%" fill="#ffffff" />).',
    "Use crisp dark slate strokes/text (#0f172a), subtle slate fills (#f1f5f9, #e2e8f0), and teal accents (#0f766e, #ccfbf1).",
    "Use clean sans-serif fonts (Arial, sans-serif), generous padding, no overlapping labels, and accurate node/edge/arrow geometry.",
    "Do NOT include <script>, <foreignObject>, external links, or interactive event handlers.",
    "Do NOT reveal the final answer directly in the diagram if the diagram is meant to be analyzed by the student.",
  ].join("\n");

  const userPrompt = [
    input.topic ? `Topic: ${input.topic}` : "",
    `Question: ${input.prompt}`,
    input.visualSpec ? `Diagram specification: ${input.visualSpec}` : "",
    input.code ? `Related code:\n${input.code}` : "",
    "Generate a clear, accurate SVG diagram that helps a student understand and solve this question.",
  ]
    .filter(Boolean)
    .join("\n\n");

  try {
    const raw = input.tutorContext
      ? await callTutorImageLLM(
          input.tutorContext.userId,
          input.tutorContext.role,
          systemPrompt,
          userPrompt,
          4000,
          { role: "image", stage: "quiz-diagram" },
        )
      : await callImageLLM(systemPrompt, userPrompt, 4000, {
          role: "image",
          stage: "quiz-diagram",
        });
    const sanitized = extractAndSanitizeSvg(raw);
    if (!sanitized) return null;
    const caption = (input.visualSpec || input.topic || "Question diagram").trim().slice(0, 200);
    return { diagramSvg: sanitized, diagramCaption: caption };
  } catch {
    return null;
  }
}

/**
 * Uses the configured active LLM to generate multi-format quiz questions tagged
 * with the requested topic, falling back to lesson-text extraction if needed.
 */
export async function generateQuizQuestionsWithLLM(
  options: LLMQuizGenerationOptions,
): Promise<{ questions: QuizQuestion[]; usedLLM: boolean; warning?: string }> {
  const topic = options.topic.trim() || "General";
  const target = Math.max(1, Math.min(30, Math.floor(options.count)));
  const formats: QuestionFormat[] =
    options.formats && options.formats.length > 0 ? options.formats : [...QUESTION_FORMATS];
  const lessons = options.lessons ?? [];
  const attachments = (options.materials ?? []).filter((doc) => doc.text.trim().length > 0);

  const rawSources: { label: string; text: string }[] = [];
  for (const lesson of lessons) {
    const text = lessonTextMaterial(lesson).join("\n\n").trim();
    if (text) rawSources.push({ label: `Lesson: ${lesson.title}`, text });
  }
  for (const doc of attachments) {
    rawSources.push({ label: `Attachment: ${doc.name}`, text: doc.text.trim() });
  }

  // Allocate a fair character budget per source so every selected lesson and attached file is included.
  const perSourceLimit = Math.max(1200, Math.floor(14000 / Math.max(1, rawSources.length)));
  const materialParts = rawSources.map(
    (src) => `### ${src.label}\n${src.text.slice(0, perSourceLimit)}`,
  );

  // Build an explicit per-format quota so the LLM covers all selected formats and hits the exact count.
  const formatQuota = new Map<QuestionFormat, number>();
  for (let i = 0; i < target; i++) {
    const fmt = formats[i % formats.length];
    formatQuota.set(fmt, (formatQuota.get(fmt) ?? 0) + 1);
  }
  const quotaSummary = Array.from(formatQuota.entries())
    .map(([fmt, n]) => `${n} ${fmt}`)
    .join(", ");

  const systemPrompt = [
    "You are an expert educational assessment author.",
    "Return ONLY a valid JSON array of quiz question objects (no prose outside JSON).",
    `Allowed question types for this request: ${formats.join(", ")}. Do NOT use any other type.`,
    "Each object MUST include: type, topic, prompt, and the fields for its type:",
    '- "MCQ_SINGLE": { "type":"MCQ_SINGLE", "topic": string, "prompt": string, "options": [4 strings], "correctAnswer": number (0-based index) }',
    '- "MCQ_MULTI": { "type":"MCQ_MULTI", "topic": string, "prompt": string, "options": [4 strings], "correctAnswers": number[] (2+ 0-based indices) }',
    '- "FILL_BLANK": { "type":"FILL_BLANK", "topic": string, "prompt": string (use ___ for each blank), "blanks": string[] (exact expected answer for each blank in order), "acceptedKeywords": string[] (accepted alternatives — comma-separated per blank for multi-blank questions, or flat array for single-blank; synonyms, alternate valid spellings, or equivalent answers accepted for grading) }',
    '- "MATCHING": { "type":"MATCHING", "topic": string, "prompt": string, "pairs": [{ "left": string, "right": string }, ...] (3-5 pairs) }',
    '- "SHORT_ANSWER": { "type":"SHORT_ANSWER", "topic": string, "prompt": string, "expectedAnswer": string, "acceptedKeywords": string[] }',
    '- "CODE_REVIEW": { "type":"CODE_REVIEW", "topic": string, "prompt": string, "code": string, "language": string, "options": [4 strings], "correctAnswer": number } (or "expectedAnswer" + "acceptedKeywords" for tracing output)',
    'IMPORTANT: For ANY code-tracing or code-snippet question (regardless of type, including FILL_BLANK, MCQ_SINGLE, SHORT_ANSWER, or CODE_REVIEW), ALWAYS place the formatted multi-line code inside the "code" field and its language in "language" — NEVER embed raw code inline inside "prompt".',
    'IMPORTANT: For FILL_BLANK, SHORT_ANSWER, and text-based CODE_REVIEW answers, keep expected answers/blanks concise and canonical (e.g., "O(log n)" instead of "O(log n) time complexity"), and populate "acceptedKeywords" with common equivalent spellings, synonyms, and notation variants (e.g., ["O(logn)", "O(log_2 n)", "logarithmic"] for Big-O).',
    ...(options.includeDiagrams
      ? [
          'VISUALS (selective only): Only when a diagram genuinely helps answer the question (e.g. trees/BSTs, linked lists, graphs, stacks/queues, sorting passes, flowcharts, state machines, memory/pointer layouts), add "needsVisual": true and "visualSpec": string (exact nodes, edges, labels, and layout). Do NOT set needsVisual for definitions, Big-O recalls, syntax MCQs, or code-tracing questions.',
        ]
      : []),
    'REQUIRED: Include a clear, detailed "explanation": string explaining why the correct answer is right (and briefly why wrong options are wrong when applicable).',
  ].join("\n");

  const buildUserPrompt = (needed: number, quotaText: string, avoidPrompts: string[]) =>
    [
      `Generate EXACTLY ${needed} distinct, high-quality quiz questions for the topic "${topic}".`,
      `Required format breakdown: ${quotaText}.`,
      options.instructions?.trim() ? `Tutor prompt / instructions: ${options.instructions.trim()}` : "",
      avoidPrompts.length > 0 ? `Do NOT repeat these already generated prompts:\n- ${avoidPrompts.slice(-15).join("\n- ")}` : "",
      materialParts.length > 0
        ? `Draw questions from ALL ${materialParts.length} source(s) below (${rawSources.map((s) => s.label).join("; ")}):\n\n${materialParts.join("\n\n")}`
        : `Create self-contained questions appropriate for studying "${topic}".`,
    ].filter(Boolean).join("\n\n");

  const existingPrompts = new Set(
    (options.existingQuestions ?? []).map((q) => normalizeKey(q.prompt)),
  );
  const allowedFormats = new Set<QuestionFormat>(formats);
  const collected: QuizQuestion[] = [];
  const pendingVisuals: Map<string, string> = new Map();

  const collectFromResponse = (rawResponse: string) => {
    const items = extractJsonArray(rawResponse);
    for (const item of items) {
      if (collected.length >= target) break;
      if (!item || typeof item !== "object") continue;
      const rec = item as Record<string, unknown>;
      const normalized = normalizeQuizQuestion(
        { ...rec, topic, isActive: true },
        collected.length,
      );
      if (!normalized || !allowedFormats.has(normalized.type)) continue;
      const key = normalizeKey(normalized.prompt);
      if (existingPrompts.has(key)) continue;
      existingPrompts.add(key);
      collected.push(normalized);
      if (
        options.includeDiagrams &&
        rec.needsVisual === true &&
        typeof rec.visualSpec === "string" &&
        rec.visualSpec.trim() &&
        pendingVisuals.size < MAX_DIAGRAMS_PER_BATCH
      ) {
        pendingVisuals.set(normalized.id, rec.visualSpec.trim().slice(0, 500));
      }
    }
  };

  const attachPendingVisuals = async () => {
    if (!options.includeDiagrams || pendingVisuals.size === 0) return;
    await Promise.all(
      collected.map(async (q, idx) => {
        const visualSpec = pendingVisuals.get(q.id);
        if (!visualSpec) return;
        const generated = await generateQuestionDiagramSvg({
          prompt: q.prompt,
          topic: q.topic,
          visualSpec,
          code: q.code,
          tutorContext: options.tutorContext,
        });
        if (generated) {
          collected[idx] = {
            ...q,
            diagramSvg: generated.diagramSvg,
            diagramCaption: generated.diagramCaption,
          };
        }
      }),
    );
  };

  const invokeTextLLM = (sys: string, usr: string, maxTokens: number) =>
    options.tutorContext
      ? callTutorLLM(options.tutorContext.userId, options.tutorContext.role, sys, usr, maxTokens)
      : callActiveLLM(sys, usr, maxTokens);

  try {
    const firstResponse = await invokeTextLLM(
      systemPrompt,
      buildUserPrompt(target, quotaSummary, []),
      6000,
    );
    collectFromResponse(firstResponse);

    // If the LLM returned fewer than `target` valid questions, run one top-up pass for the remaining formats.
    if (collected.length > 0 && collected.length < target) {
      const remaining = target - collected.length;
      const haveCounts = new Map<QuestionFormat, number>();
      for (const q of collected) haveCounts.set(q.type, (haveCounts.get(q.type) ?? 0) + 1);
      const missingParts: string[] = [];
      let allocated = 0;
      for (const [fmt, want] of Array.from(formatQuota.entries())) {
        const diff = Math.max(0, want - (haveCounts.get(fmt) ?? 0));
        if (diff > 0) {
          missingParts.push(`${diff} ${fmt}`);
          allocated += diff;
        }
      }
      const missingFormatNames = formats.filter((fmt) => (haveCounts.get(fmt) ?? 0) === 0);
      const topUpQuota =
        missingParts.length > 0 && allocated > 0
          ? missingParts.join(", ")
          : missingFormatNames.length > 0
            ? `prioritize missing format(s): ${missingFormatNames.join(", ")} (total ${remaining})`
            : `${remaining} across ${formats.join(", ")}`;

      const secondResponse = await invokeTextLLM(
        systemPrompt,
        buildUserPrompt(remaining, topUpQuota, collected.map((q) => q.prompt)),
        6000,
      );
      collectFromResponse(secondResponse);
    }

    if (collected.length > 0) {
      await attachPendingVisuals();
      return { questions: collected.slice(0, target), usedLLM: true };
    }
  } catch (err) {
    const warning = err instanceof Error ? err.message : "LLM generation failed; used lesson fallback.";
    if (lessons.length > 0) {
      const fallback = generateQuizQuestionsFromLessons(lessons, target, options.existingQuestions)
        .map((q) => ({ ...q, topic }));
      return { questions: fallback, usedLLM: false, warning };
    }
    return { questions: [], usedLLM: false, warning };
  }

  if (lessons.length > 0) {
    const fallback = generateQuizQuestionsFromLessons(lessons, target, options.existingQuestions)
      .map((q) => ({ ...q, topic }));
    return { questions: fallback, usedLLM: false };
  }

  return { questions: collected, usedLLM: false };
}

export { QUESTION_FORMATS };
