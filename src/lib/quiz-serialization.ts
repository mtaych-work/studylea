// Change history
// - 2026-12-18: Added QuestionBank serialization and resolved quiz question pools from associated question banks.
// - 2026-12-18: Updated quiz serialization for multi-format question banks, topicCounts, questionCount, and classroom assignment availability.
// - 2026-12-17: Added shared quiz serialization for tutor and admin quiz APIs including duration and source lessons.

import { normalizeQuizQuestion, normalizeTopicCounts, type QuizQuestion } from "@/lib/quiz-types";

export function parseStoredQuestions(value: unknown): QuizQuestion[] {
  if (!Array.isArray(value)) return [];
  const parsed: QuizQuestion[] = [];
  for (let i = 0; i < value.length; i++) {
    const q = normalizeQuizQuestion(value[i], i);
    if (q) parsed.push(q);
  }
  return parsed;
}

export type StoredQuestionRow = {
  id: string;
  type: string;
  topic: string;
  isActive: boolean;
  status: string;
  prompt: string;
  options?: unknown;
  correctAnswer?: number | null;
  correctAnswers?: unknown;
  blanks?: unknown;
  pairs?: unknown;
  expectedAnswer?: string | null;
  acceptedKeywords?: unknown;
  code?: string | null;
  language?: string | null;
  diagramSvg?: string | null;
  diagramCaption?: string | null;
  imageUrl?: string | null;
  imageCaption?: string | null;
  optionImages?: unknown;
  explanation?: string | null;
  sortOrder?: number;
};

export function parseBankQuestions(bank: {
  questions?: unknown;
  questionItems?: StoredQuestionRow[] | null;
}): QuizQuestion[] {
  if (Array.isArray(bank.questionItems) && bank.questionItems.length > 0) {
    const sorted = [...bank.questionItems].sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
    const parsed: QuizQuestion[] = [];
    for (let i = 0; i < sorted.length; i++) {
      const q = normalizeQuizQuestion(sorted[i], i);
      if (q) parsed.push(q);
    }
    return parsed;
  }
  return parseStoredQuestions(bank.questions);
}

export function quizQuestionToRowData(
  q: QuizQuestion,
  sortOrder: number,
  preserveId?: string,
) {
  return {
    ...(preserveId ? { id: preserveId } : {}),
    type: q.type,
    topic: q.topic || "General",
    isActive: q.isActive !== false,
    status: q.isActive === false ? "DRAFT" : "PUBLISHED",
    prompt: q.prompt,
    options: q.options ?? undefined,
    correctAnswer: typeof q.correctAnswer === "number" ? q.correctAnswer : null,
    correctAnswers: q.correctAnswers ?? undefined,
    blanks: q.blanks ?? undefined,
    pairs: q.pairs ?? undefined,
    expectedAnswer: q.expectedAnswer ?? null,
    acceptedKeywords: q.acceptedKeywords ?? undefined,
    code: q.code ?? null,
    language: q.language ?? null,
    diagramSvg: q.diagramSvg ?? null,
    diagramCaption: q.diagramCaption ?? null,
    imageUrl: q.imageUrl ?? null,
    imageCaption: q.imageCaption ?? null,
    optionImages: q.optionImages ?? undefined,
    explanation: q.explanation ?? null,
    sortOrder,
  };
}

export type SerializableQuestionBank = {
  id: string;
  name: string;
  moduleCode: string;
  description: string | null;
  status?: string | null;
  questions: unknown;
  questionItems?: StoredQuestionRow[];
  _count?: { quizzes?: number };
  createdAt: Date;
  updatedAt: Date;
};

export function serializeQuestionBank(bank: SerializableQuestionBank) {
  return {
    id: bank.id,
    name: bank.name,
    moduleCode: bank.moduleCode,
    description: bank.description ?? "",
    status: bank.status === "DRAFT" ? "DRAFT" : "PUBLISHED",
    questions: parseBankQuestions(bank),
    quizCount: bank._count?.quizzes ?? 0,
    createdAt: bank.createdAt,
    updatedAt: bank.updatedAt,
  };
}

export type SerializableClassroomAssignment = {
  id?: string;
  classroomId?: string;
  isActive?: boolean;
  availableFrom?: Date | null;
  availableUntil?: Date | null;
  assignedAt?: Date;
  classroom: { id: string; name: string };
};

export type SerializableQuizBankLink = {
  questionBank: {
    id: string;
    name: string;
    moduleCode: string;
    description?: string | null;
    status?: string | null;
    questions: unknown;
    questionItems?: StoredQuestionRow[];
  };
};

export type SerializableQuiz = {
  id: string;
  title: string;
  description: string | null;
  questions: unknown;
  durationMinutes: number | null;
  questionCount?: number | null;
  topicCounts?: unknown;
  status: string;
  classrooms?: SerializableClassroomAssignment[];
  sourceLessons?: { lesson: { id: string; title: string } }[];
  questionBanks?: SerializableQuizBankLink[];
  createdBy?: { id: string; name: string | null; email: string };
  _count?: { classrooms?: number; attempts?: number };
  createdAt: Date;
  updatedAt: Date;
};

/** Combines questions from associated Published QuestionBanks plus any inline/legacy quiz.questions. */
export function resolveQuizQuestionPool(quiz: {
  questions: unknown;
  questionBanks?: {
    questionBank: {
      status?: string | null;
      questions: unknown;
      questionItems?: StoredQuestionRow[];
    };
  }[];
}): QuizQuestion[] {
  const seen = new Set<string>();
  const combined: QuizQuestion[] = [];

  for (const link of quiz.questionBanks ?? []) {
    if (link.questionBank.status === "DRAFT") continue;
    for (const q of parseBankQuestions(link.questionBank)) {
      if (seen.has(q.id)) continue;
      seen.add(q.id);
      combined.push(q);
    }
  }

  for (const q of parseStoredQuestions(quiz.questions)) {
    if (seen.has(q.id)) continue;
    seen.add(q.id);
    combined.push(q);
  }

  return combined;
}

export function serializeQuiz(quiz: SerializableQuiz) {
  const inlineQuestions = parseStoredQuestions(quiz.questions);
  const questionBanks = (quiz.questionBanks ?? []).map((link) => {
    const questions = parseBankQuestions(link.questionBank);
    return {
      id: link.questionBank.id,
      name: link.questionBank.name,
      moduleCode: link.questionBank.moduleCode,
      description: link.questionBank.description ?? "",
      questions,
    };
  });
  const effectiveQuestions = resolveQuizQuestionPool(quiz);

  return {
    id: quiz.id,
    title: quiz.title,
    description: quiz.description ?? "",
    questions: effectiveQuestions,
    inlineQuestions,
    questionBanks,
    durationMinutes: quiz.durationMinutes,
    questionCount: quiz.questionCount ?? null,
    topicCounts: normalizeTopicCounts(quiz.topicCounts),
    status: quiz.status,
    classrooms: (quiz.classrooms ?? []).map((item) => ({
      id: item.classroom.id,
      name: item.classroom.name,
      assignmentId: item.id,
      isActive: item.isActive ?? true,
      availableFrom: item.availableFrom ?? null,
      availableUntil: item.availableUntil ?? null,
      assignedAt: item.assignedAt ?? null,
    })),
    sourceLessons: (quiz.sourceLessons ?? []).map((item) => item.lesson),
    createdBy: quiz.createdBy ?? null,
    attemptCount: quiz._count?.attempts ?? 0,
    createdAt: quiz.createdAt,
    updatedAt: quiz.updatedAt,
  };
}
