/** Shared multi-format quiz question types, normalization, randomization, and grading helpers. */

import { extractAndSanitizeSvg } from "@/lib/svg-sanitize";
import { isValidImageUrl } from "@/lib/image-utils";

export type QuestionFormat =
  | "MCQ_SINGLE"
  | "MCQ_MULTI"
  | "FILL_BLANK"
  | "MATCHING"
  | "SHORT_ANSWER"
  | "CODE_REVIEW";

export const QUESTION_FORMATS: QuestionFormat[] = [
  "MCQ_SINGLE",
  "MCQ_MULTI",
  "FILL_BLANK",
  "MATCHING",
  "SHORT_ANSWER",
  "CODE_REVIEW",
];

export const QUESTION_FORMAT_LABELS: Record<QuestionFormat, string> = {
  MCQ_SINGLE: "Multiple Choice (Single)",
  MCQ_MULTI: "Multiple Choice (Multiple)",
  FILL_BLANK: "Fill in the Blanks",
  MATCHING: "Matching (Left to Right)",
  SHORT_ANSWER: "Short Answer",
  CODE_REVIEW: "Code Review & Tracing",
};

export type MatchingPair = { left: string; right: string };

export type QuestionStatus = "PUBLISHED" | "DRAFT";

export type QuizQuestion = {
  id: string;
  type: QuestionFormat;
  topic: string;
  isActive: boolean;
  status?: QuestionStatus;
  prompt: string;
  /** Used by MCQ_SINGLE, MCQ_MULTI, and option-based CODE_REVIEW. */
  options?: string[];
  /** Optional image URLs / compressed data URLs aligned by index with options. */
  optionImages?: (string | null)[];
  correctAnswer?: number;
  correctAnswers?: number[];
  /** Used by FILL_BLANK: ordered expected answers matching each ___ blank. */
  blanks?: string[];
  /** Used by MATCHING: ordered left->right pairs. */
  pairs?: MatchingPair[];
  /** Shuffled right-hand choices delivered to the student for MATCHING. */
  rightOptions?: string[];
  /** Used by SHORT_ANSWER and text-based CODE_REVIEW. */
  expectedAnswer?: string;
  acceptedKeywords?: string[];
  /** Used by CODE_REVIEW (and optional for code-tracing questions of any format). */
  code?: string;
  language?: string;
  /** Optional sanitized inline SVG diagram illustrating the question. */
  diagramSvg?: string;
  diagramCaption?: string;
  /** Optional uploaded or external image illustrating the question. */
  imageUrl?: string;
  imageCaption?: string;
  explanation?: string;
};

/** Student answer payload keyed by question id (or numeric index for legacy). */
export type StudentQuizAnswer =
  | number
  | number[]
  | string
  | string[]
  | Record<string, string>;

function makeQuestionId(index?: number): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `q_${index ?? 0}_${rand}`;
}

export function isQuestionFormat(value: unknown): value is QuestionFormat {
  return typeof value === "string" && (QUESTION_FORMATS as string[]).includes(value);
}

/** Validates and normalizes one quiz question across all 6 formats; returns null when invalid. */
export function normalizeQuizQuestion(raw: unknown, index = 0): QuizQuestion | null {
  if (!raw || typeof raw !== "object") return null;
  const item = raw as Record<string, unknown>;

  const type: QuestionFormat = isQuestionFormat(item.type) ? item.type : "MCQ_SINGLE";
  const id = typeof item.id === "string" && item.id.trim() ? item.id.trim().slice(0, 80) : makeQuestionId(index);
  const topic = typeof item.topic === "string" && item.topic.trim() ? item.topic.trim().slice(0, 100) : "General";
  const rawInactive = item.isActive === false || item.status === "DRAFT";
  const isActive = !rawInactive;
  const status: QuestionStatus = isActive ? "PUBLISHED" : "DRAFT";
  const prompt = typeof item.prompt === "string" ? item.prompt.trim() : "";
  const explanation = typeof item.explanation === "string" && item.explanation.trim()
    ? item.explanation.trim().slice(0, 1000)
    : undefined;
  const optionalCode = typeof item.code === "string" && item.code.trim()
    ? item.code.trim().slice(0, 5000)
    : undefined;
  const optionalLanguage = optionalCode && typeof item.language === "string" && item.language.trim()
    ? item.language.trim().slice(0, 40)
    : undefined;
  const codeFields = optionalCode
    ? { code: optionalCode, ...(optionalLanguage ? { language: optionalLanguage } : {}) }
    : {};
  const optionalDiagramSvg = typeof item.diagramSvg === "string" ? extractAndSanitizeSvg(item.diagramSvg) : null;
  const optionalDiagramCaption = optionalDiagramSvg && typeof item.diagramCaption === "string" && item.diagramCaption.trim()
    ? item.diagramCaption.trim().slice(0, 300)
    : undefined;
  const diagramFields = optionalDiagramSvg
    ? { diagramSvg: optionalDiagramSvg, ...(optionalDiagramCaption ? { diagramCaption: optionalDiagramCaption } : {}) }
    : {};
  const optionalImageUrl = isValidImageUrl(item.imageUrl) ? item.imageUrl.trim() : null;
  const optionalImageCaption = optionalImageUrl && typeof item.imageCaption === "string" && item.imageCaption.trim()
    ? item.imageCaption.trim().slice(0, 300)
    : undefined;
  const imageFields = optionalImageUrl
    ? { imageUrl: optionalImageUrl, ...(optionalImageCaption ? { imageCaption: optionalImageCaption } : {}) }
    : {};
  const normalizedOptionImages = (optCount: number): { optionImages?: (string | null)[] } => {
    if (!Array.isArray(item.optionImages)) return {};
    const imgs = Array.from({ length: optCount }, (_, i) => {
      const val = item.optionImages && (item.optionImages as unknown[])[i];
      return isValidImageUrl(val) ? val.trim() : null;
    });
    return imgs.some(Boolean) ? { optionImages: imgs } : {};
  };

  if (!prompt || prompt.length > 2000) return null;

  if (type === "MCQ_SINGLE") {
    const options = normalizeOptions(item.options);
    if (!options) return null;
    const correctAnswer = item.correctAnswer;
    if (typeof correctAnswer !== "number" || !Number.isInteger(correctAnswer) || correctAnswer < 0 || correctAnswer >= options.length) {
      return null;
    }
    return { id, type, topic, isActive, status, prompt, options, ...normalizedOptionImages(options.length), correctAnswer, ...codeFields, ...diagramFields, ...imageFields, ...(explanation ? { explanation } : {}) };
  }

  if (type === "MCQ_MULTI") {
    const options = normalizeOptions(item.options);
    if (!options) return null;
    const rawAnswers = Array.isArray(item.correctAnswers) ? item.correctAnswers : [];
    const correctAnswers = Array.from(
      new Set(
        rawAnswers.filter(
          (idx): idx is number => typeof idx === "number" && Number.isInteger(idx) && idx >= 0 && idx < options.length,
        ),
      ),
    ).sort((a, b) => a - b);
    if (correctAnswers.length === 0) return null;
    return { id, type, topic, isActive, status, prompt, options, ...normalizedOptionImages(options.length), correctAnswers, ...codeFields, ...diagramFields, ...imageFields, ...(explanation ? { explanation } : {}) };
  }

  if (type === "FILL_BLANK") {
    const rawBlanks = Array.isArray(item.blanks) ? item.blanks : [];
    const blanks = rawBlanks
      .filter((b): b is string => typeof b === "string")
      .map((b) => b.trim())
      .filter(Boolean)
      .slice(0, 10);
    if (blanks.length === 0) return null;
    const rawKeywords = Array.isArray(item.acceptedKeywords) ? item.acceptedKeywords : [];
    const acceptedKeywords = rawKeywords
      .filter((k): k is string => typeof k === "string")
      .map((k) => k.trim())
      .slice(0, 20);
    // For single blank, drop empties; for multi-blank, preserve index alignment
    const cleanedKeywords = blanks.length <= 1
      ? acceptedKeywords.filter(Boolean)
      : acceptedKeywords.some(Boolean)
        ? Array.from({ length: blanks.length }, (_, i) => acceptedKeywords[i] ?? "")
        : [];
    return {
      id,
      type,
      topic,
      isActive,
      status,
      prompt,
      blanks,
      ...codeFields,
      ...diagramFields,
      ...imageFields,
      ...(cleanedKeywords.length > 0 ? { acceptedKeywords: cleanedKeywords } : {}),
      ...(explanation ? { explanation } : {}),
    };
  }

  if (type === "MATCHING") {
    const rawPairs = Array.isArray(item.pairs) ? item.pairs : [];
    const pairs: MatchingPair[] = [];
    for (const entry of rawPairs) {
      if (!entry || typeof entry !== "object") continue;
      const rec = entry as Record<string, unknown>;
      const left = typeof rec.left === "string" ? rec.left.trim() : "";
      const right = typeof rec.right === "string" ? rec.right.trim() : "";
      if (left && right) pairs.push({ left: left.slice(0, 300), right: right.slice(0, 300) });
    }
    if (pairs.length < 2 || pairs.length > 10) return null;
    return { id, type, topic, isActive, status, prompt, pairs, ...codeFields, ...diagramFields, ...imageFields, ...(explanation ? { explanation } : {}) };
  }

  if (type === "SHORT_ANSWER") {
    const expectedAnswer = typeof item.expectedAnswer === "string" ? item.expectedAnswer.trim().slice(0, 1000) : "";
    const rawKeywords = Array.isArray(item.acceptedKeywords) ? item.acceptedKeywords : [];
    const acceptedKeywords = rawKeywords
      .filter((k): k is string => typeof k === "string")
      .map((k) => k.trim())
      .filter(Boolean)
      .slice(0, 20);
    if (!expectedAnswer && acceptedKeywords.length === 0) return null;
    return {
      id,
      type,
      topic,
      isActive,
      status,
      prompt,
      expectedAnswer: expectedAnswer || acceptedKeywords[0],
      ...codeFields,
      ...diagramFields,
      ...imageFields,
      ...(acceptedKeywords.length > 0 ? { acceptedKeywords } : {}),
      ...(explanation ? { explanation } : {}),
    };
  }

  // CODE_REVIEW: supports either MCQ options or short expectedAnswer tracing output
  const code = typeof item.code === "string" ? item.code.trim().slice(0, 5000) : "";
  const language = typeof item.language === "string" && item.language.trim() ? item.language.trim().slice(0, 40) : "typescript";
  const options = normalizeOptions(item.options);
  if (options && typeof item.correctAnswer === "number" && Number.isInteger(item.correctAnswer) && item.correctAnswer >= 0 && item.correctAnswer < options.length) {
    return {
      id,
      type,
      topic,
      isActive,
      status,
      prompt,
      code,
      language,
      options,
      ...normalizedOptionImages(options.length),
      correctAnswer: item.correctAnswer,
      ...diagramFields,
      ...imageFields,
      ...(explanation ? { explanation } : {}),
    };
  }
  const expectedAnswer = typeof item.expectedAnswer === "string" ? item.expectedAnswer.trim().slice(0, 1000) : "";
  const rawKeywords = Array.isArray(item.acceptedKeywords) ? item.acceptedKeywords : [];
  const acceptedKeywords = rawKeywords
    .filter((k): k is string => typeof k === "string")
    .map((k) => k.trim())
    .filter(Boolean)
    .slice(0, 20);
  if (!expectedAnswer && acceptedKeywords.length === 0) return null;
  return {
    id,
    type,
    topic,
    isActive,
    status,
    prompt,
    code,
    language,
    expectedAnswer: expectedAnswer || acceptedKeywords[0],
    ...diagramFields,
    ...imageFields,
    ...(acceptedKeywords.length > 0 ? { acceptedKeywords } : {}),
    ...(explanation ? { explanation } : {}),
  };
}

function normalizeOptions(rawOptions: unknown): string[] | null {
  if (!Array.isArray(rawOptions)) return null;
  const options = rawOptions
    .filter((option): option is string => typeof option === "string")
    .map((option) => option.trim())
    .filter(Boolean);
  if (options.length < 2 || options.length > 6 || options.some((option) => option.length > 400)) return null;
  return options;
}

/** Validates and cleans an array of quiz questions (question bank). */
export function normalizeQuizQuestions(value: unknown): QuizQuestion[] | null {
  if (!Array.isArray(value) || value.length === 0 || value.length > 1000) return null;
  const cleaned: QuizQuestion[] = [];
  for (let i = 0; i < value.length; i++) {
    const question = normalizeQuizQuestion(value[i], i);
    if (!question) return null;
    cleaned.push(question);
  }
  return cleaned;
}

export function normalizeTopicCounts(value: unknown): Record<string, number> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const result: Record<string, number> = {};
  for (const [key, rawCount] of Object.entries(value as Record<string, unknown>)) {
    const topic = key.trim();
    const count = Math.floor(Number(rawCount));
    if (topic && Number.isFinite(count) && count > 0) {
      result[topic] = Math.min(100, count);
    }
  }
  return Object.keys(result).length > 0 ? result : null;
}

export function shuffleArray<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/** Shuffles options within a question and remaps correctAnswer / correctAnswers accordingly. */
export function shuffleQuestionOptions(question: QuizQuestion): QuizQuestion {
  if ((question.type === "MCQ_SINGLE" || question.type === "CODE_REVIEW") && question.options && typeof question.correctAnswer === "number") {
    const indexed = question.options.map((text, idx) => ({
      text,
      image: question.optionImages?.[idx] ?? null,
      isCorrect: idx === question.correctAnswer,
    }));
    const shuffled = shuffleArray(indexed);
    const hasImages = shuffled.some((item) => Boolean(item.image));
    return {
      ...question,
      options: shuffled.map((item) => item.text),
      ...(hasImages ? { optionImages: shuffled.map((item) => item.image) } : {}),
      correctAnswer: shuffled.findIndex((item) => item.isCorrect),
    };
  }

  if (question.type === "MCQ_MULTI" && question.options && question.correctAnswers) {
    const correctSet = new Set(question.correctAnswers);
    const indexed = question.options.map((text, idx) => ({
      text,
      image: question.optionImages?.[idx] ?? null,
      isCorrect: correctSet.has(idx),
    }));
    const shuffled = shuffleArray(indexed);
    const hasImages = shuffled.some((item) => Boolean(item.image));
    return {
      ...question,
      options: shuffled.map((item) => item.text),
      ...(hasImages ? { optionImages: shuffled.map((item) => item.image) } : {}),
      correctAnswers: shuffled.flatMap((item, idx) => (item.isCorrect ? [idx] : [])),
    };
  }

  if (question.type === "MATCHING" && question.pairs) {
    return {
      ...question,
      rightOptions: shuffleArray(question.pairs.map((p) => p.right)),
    };
  }

  return question;
}

/**
 * Selects active questions from the bank (respecting topicCounts and/or questionCount),
 * picks randomly per topic, and randomizes question order + option order.
 */
export function pickAndShuffleQuizQuestions(
  bank: QuizQuestion[],
  questionCount?: number | null,
  topicCounts?: Record<string, number> | null,
): QuizQuestion[] {
  const active = bank.filter((q) => q.isActive !== false && q.status !== "DRAFT");
  let selected: QuizQuestion[] = [];

  if (topicCounts && Object.keys(topicCounts).length > 0) {
    const usedIds = new Set<string>();
    for (const [topic, count] of Object.entries(topicCounts)) {
      const pool = shuffleArray(
        active.filter((q) => q.topic.toLowerCase() === topic.toLowerCase() && !usedIds.has(q.id)),
      );
      const picked = pool.slice(0, count);
      for (const q of picked) {
        usedIds.add(q.id);
        selected.push(q);
      }
    }
    selected = shuffleArray(selected);
  } else {
    selected = shuffleArray(active);
  }

  if (typeof questionCount === "number" && questionCount > 0) {
    selected = selected.slice(0, questionCount);
  }

  return selected.map(shuffleQuestionOptions);
}

/** Checks whether a student has entered/selected an answer for the given question. */
export function isQuestionAnswered(question: QuizQuestion, answer: unknown): boolean {
  if (question.type === "MCQ_SINGLE" || (question.type === "CODE_REVIEW" && question.options)) {
    return typeof answer === "number" && Number.isInteger(answer);
  }
  if (question.type === "MCQ_MULTI") {
    return Array.isArray(answer) && answer.length > 0;
  }
  if (question.type === "FILL_BLANK") {
    const count = question.blanks?.length ?? 0;
    return Array.isArray(answer) && answer.length === count && answer.every((v) => typeof v === "string" && v.trim().length > 0);
  }
  if (question.type === "MATCHING") {
    const count = question.pairs?.length ?? 0;
    if (!answer || typeof answer !== "object" || Array.isArray(answer)) return false;
    const record = answer as Record<string, unknown>;
    return (question.pairs ?? []).every((pair) => typeof record[pair.left] === "string" && (record[pair.left] as string).trim().length > 0) &&
      Object.keys(record).length >= count;
  }
  return typeof answer === "string" && answer.trim().length > 0;
}

function normalizeText(value: string): string {
  return value.normalize("NFKC").toLowerCase().replace(/\s+/g, " ").trim();
}

/**
 * Normalizes student and expected text answers for forgiving comparison across
 * casing, whitespace, Unicode superscripts/subscripts, trailing punctuation,
 * and common Big-O / math notation variants (e.g. "O(Log N)" == "O(logn)" == "O(log_2 n)",
 * "O(n²)" == "O(n^2)" == "O(n**2)").
 */
function normalizeAnswer(value: string): string {
  let out = value
    .replace(/²/g, "^2")
    .replace(/³/g, "^3")
    .replace(/¹/g, "^1")
    .replace(/⁰/g, "^0")
    .replace(/⁴/g, "^4")
    .normalize("NFKC")
    .toLowerCase()
    .replace(/\*\*/g, "^")
    .replace(/\s+/g, " ")
    .replace(/[.;]+$/g, "")
    .trim();

  // Collapse spaces around parentheses and common math/operator symbols
  out = out.replace(/\s*([(),^+\-*/=])\s*/g, "$1");

  // Normalize Big-O / logarithm variants such as O(log_2 n), O(log2 n), O(log(n)), O(log n)
  out = out.replace(/log_?2\s*\(?/g, (m) => (m.endsWith("(") ? "log(" : "log"));
  if (/^[oθω]\(/.test(out)) {
    out = out.replace(/log\(([^()]+)\)/g, "log$1").replace(/\s+/g, "");
  }

  return out;
}

/** Grades one student answer against the question's correct answer(s). */
export function gradeQuizQuestion(question: QuizQuestion, answer: unknown): boolean {
  if (question.type === "MCQ_SINGLE" || (question.type === "CODE_REVIEW" && question.options)) {
    return typeof answer === "number" && answer === question.correctAnswer;
  }

  if (question.type === "MCQ_MULTI") {
    if (!Array.isArray(answer) || !question.correctAnswers) return false;
    const submitted = Array.from(new Set(answer.filter((n): n is number => typeof n === "number"))).sort((a, b) => a - b);
    const expected = [...question.correctAnswers].sort((a, b) => a - b);
    return submitted.length === expected.length && submitted.every((val, idx) => val === expected[idx]);
  }

  if (question.type === "FILL_BLANK") {
    if (!Array.isArray(answer) || !question.blanks) return false;
    if (answer.length !== question.blanks.length) return false;
    const rawAlts = question.acceptedKeywords ?? [];
    const isMultiBlank = question.blanks.length > 1;
    return question.blanks.every((expected, idx) => {
      const val = typeof answer[idx] === "string" ? normalizeAnswer(answer[idx]) : "";
      if (!val) return false;
      if (val === normalizeAnswer(expected)) return true;
      const altsForBlank = isMultiBlank
        ? (rawAlts[idx] ?? "").split(",").map(normalizeAnswer).filter(Boolean)
        : rawAlts.map(normalizeAnswer).filter(Boolean);
      return altsForBlank.length > 0 && altsForBlank.some((alt) => val === alt || val.includes(alt));
    });
  }

  if (question.type === "MATCHING") {
    if (!answer || typeof answer !== "object" || Array.isArray(answer) || !question.pairs) return false;
    const record = answer as Record<string, unknown>;
    return question.pairs.every((pair) => {
      const val = typeof record[pair.left] === "string" ? normalizeText(record[pair.left] as string) : "";
      return val === normalizeText(pair.right);
    });
  }

  // SHORT_ANSWER or text-based CODE_REVIEW
  if (typeof answer !== "string") return false;
  const normalized = normalizeAnswer(answer);
  if (!normalized) return false;
  if (question.expectedAnswer && normalized === normalizeAnswer(question.expectedAnswer)) {
    return true;
  }
  if (question.acceptedKeywords && question.acceptedKeywords.length > 0) {
    return question.acceptedKeywords.every((kw) => normalized.includes(normalizeAnswer(kw)));
  }
  return false;
}

export type QuizQuestionResult = {
  questionId: string;
  type: QuestionFormat;
  topic: string;
  prompt: string;
  code?: string;
  diagramSvg?: string;
  diagramCaption?: string;
  imageUrl?: string;
  imageCaption?: string;
  isCorrect: boolean;
  answered: boolean;
  studentAnswer: string;
  correctAnswer: string;
  studentAnswerImages?: string[];
  correctAnswerImages?: string[];
  explanation?: string;
};

export type QuizAttemptDetails = {
  timedOut: boolean;
  elapsedSeconds?: number;
  durationMinutes?: number | null;
  questionResults: QuizQuestionResult[];
};

export function formatQuizQuestionResult(question: QuizQuestion, answer: unknown): QuizQuestionResult {
  const answered = isQuestionAnswered(question, answer);
  const isCorrect = answered && gradeQuizQuestion(question, answer);

  let studentAnswer = "No answer provided";
  let correctAnswer = "";
  let studentAnswerImages: string[] = [];
  let correctAnswerImages: string[] = [];

  if ((question.type === "MCQ_SINGLE" || (question.type === "CODE_REVIEW" && Array.isArray(question.options))) && question.options) {
    if (typeof answer === "number" && Number.isInteger(answer) && question.options[answer] !== undefined) {
      studentAnswer = question.options[answer];
      const img = question.optionImages?.[answer];
      if (img) studentAnswerImages = [img];
    }
    if (typeof question.correctAnswer === "number" && question.options[question.correctAnswer] !== undefined) {
      correctAnswer = question.options[question.correctAnswer];
      const img = question.optionImages?.[question.correctAnswer];
      if (img) correctAnswerImages = [img];
    }
  } else if (question.type === "MCQ_MULTI" && question.options) {
    if (Array.isArray(answer) && answer.length > 0) {
      const pickedIndices = answer.filter(
        (idx): idx is number => typeof idx === "number" && question.options![idx] !== undefined,
      );
      const picked = pickedIndices.map((idx) => question.options![idx]);
      if (picked.length > 0) studentAnswer = picked.join(", ");
      studentAnswerImages = pickedIndices
        .map((idx) => question.optionImages?.[idx])
        .filter((img): img is string => Boolean(img));
    }
    if (question.correctAnswers && question.correctAnswers.length > 0) {
      correctAnswer = question.correctAnswers
        .map((idx) => question.options![idx])
        .filter(Boolean)
        .join(", ");
      correctAnswerImages = question.correctAnswers
        .map((idx) => question.optionImages?.[idx])
        .filter((img): img is string => Boolean(img));
    }
  } else if (question.type === "FILL_BLANK") {
    if (Array.isArray(answer) && answer.some((v) => typeof v === "string" && v.trim())) {
      studentAnswer = answer.map((v) => (typeof v === "string" && v.trim() ? v.trim() : "—")).join(" | ");
    }
    correctAnswer = (question.blanks ?? []).join(" | ");
  } else if (question.type === "MATCHING") {
    if (answer && typeof answer === "object" && !Array.isArray(answer)) {
      const rec = answer as Record<string, unknown>;
      const entries = (question.pairs ?? []).map((p) => `${p.left} → ${typeof rec[p.left] === "string" && (rec[p.left] as string).trim() ? rec[p.left] : "—"}`);
      if (entries.length > 0 && Object.values(rec).some((v) => typeof v === "string" && v.trim())) {
        studentAnswer = entries.join("; ");
      }
    }
    correctAnswer = (question.pairs ?? []).map((p) => `${p.left} → ${p.right}`).join("; ");
  } else {
    if (typeof answer === "string" && answer.trim()) {
      studentAnswer = answer.trim();
    }
    correctAnswer = question.expectedAnswer || (question.acceptedKeywords ?? []).join(", ");
  }

  return {
    questionId: question.id,
    type: question.type,
    topic: question.topic || "General",
    prompt: question.prompt,
    ...(question.code ? { code: question.code } : {}),
    ...(question.diagramSvg ? { diagramSvg: question.diagramSvg, ...(question.diagramCaption ? { diagramCaption: question.diagramCaption } : {}) } : {}),
    ...(question.imageUrl ? { imageUrl: question.imageUrl, ...(question.imageCaption ? { imageCaption: question.imageCaption } : {}) } : {}),
    isCorrect,
    answered,
    studentAnswer,
    correctAnswer,
    ...(studentAnswerImages.length > 0 ? { studentAnswerImages } : {}),
    ...(correctAnswerImages.length > 0 ? { correctAnswerImages } : {}),
    explanation: question.explanation || (correctAnswer ? `Correct answer: ${correctAnswer}` : undefined),
  };
}
