import prisma from "@/lib/prisma";
import { Prisma } from "@prisma/client";

export type TutorTrashItemType = "LESSON" | "QUIZ" | "FLASHCARD" | "QUESTION_BANK" | "PRACTICAL";

export const TUTOR_TRASH_TYPE_LABELS: Record<TutorTrashItemType, string> = {
  LESSON: "Lesson",
  QUIZ: "Quiz",
  FLASHCARD: "Flash Card Deck",
  QUESTION_BANK: "Question Bank",
  PRACTICAL: "Coding Practical",
};

type PracticalSnapshot = {
  practical: {
    exerciseNumber: number;
    title: string;
    topicFolder: string;
    summary: string | null;
    readmeMarkdown: string | null;
    readmePdfBase64: string | null;
    packageJsonContent: string | null;
    runnerScriptContent: string | null;
    status: string;
    solutionsReleased: boolean;
    solutionsReleasedAt: string | null;
    createdById: string;
  };
  questions: {
    orderIndex: number;
    title: string;
    prompt: string;
    functionSignature: string;
    hints: string | null;
    examples: string | null;
    explanation: string | null;
    starterCode: string;
    solutionCode: string;
    testcasesCode: string;
  }[];
  classrooms: { classroomId: string; isActive: boolean }[];
};

type LessonSnapshot = {
  lesson: {
    urlKey: string;
    title: string;
    slug: string;
    description: string | null;
    content: string;
    summary: string | null;
    categoryId: string;
    difficulty: string;
    estimatedMinutes: number;
    order: number;
    isPublished: boolean;
    coverImageUrl: string | null;
    createdById: string | null;
  };
  contents: { type: string; content: string; order: number }[];
  classroomIds: string[];
};

type QuizSnapshot = {
  quiz: {
    title: string;
    description: string | null;
    questions: unknown;
    status: string;
    durationMinutes: number | null;
    questionCount: number | null;
    topicCounts: unknown;
    createdById: string;
  };
  questionBankIds: string[];
  classrooms: {
    classroomId: string;
    isActive: boolean;
    availableFrom: string | null;
    availableUntil: string | null;
  }[];
};

type FlashCardSnapshot = {
  deck: {
    title: string;
    description: string | null;
    topics: unknown;
    status: string;
    createdById: string;
  };
  questionBankIds: string[];
  classrooms: {
    classroomId: string;
    isActive: boolean;
    availableFrom: string | null;
    availableUntil: string | null;
  }[];
};

type QuestionBankSnapshot = {
  bank: {
    name: string;
    moduleCode: string;
    description: string | null;
    questions: unknown;
    createdById: string;
  };
  questionItems: {
    type: string;
    topic: string;
    isActive: boolean;
    status: string;
    prompt: string;
    options: unknown;
    correctAnswer: number | null;
    correctAnswers: unknown;
    blanks: unknown;
    pairs: unknown;
    expectedAnswer: string | null;
    acceptedKeywords: unknown;
    code: string | null;
    language: string | null;
    diagramSvg: string | null;
    diagramCaption: string | null;
    imageUrl: string | null;
    imageCaption: string | null;
    optionImages: unknown;
    explanation: string | null;
    sortOrder: number;
  }[];
  classrooms: { classroomId: string; isActive: boolean }[];
};

const TRASH_TRANSACTION_OPTIONS = { maxWait: 10000, timeout: 20000 };

export async function moveTutorLessonToTrash(lessonId: string, ownerId: string): Promise<boolean> {
  // Fetch and serialize outside the transaction so pooled DB connections are not held
  // during large LessonContent reads or JSON serialization.
  const lesson = await prisma.lesson.findUnique({
    where: { id: lessonId },
    include: {
      contents: { orderBy: { order: "asc" } },
      classrooms: { select: { classroomId: true } },
      category: { select: { name: true } },
    },
  });
  if (!lesson) return false;

  const snapshot: LessonSnapshot = {
    lesson: {
      urlKey: lesson.urlKey,
      title: lesson.title,
      slug: lesson.slug,
      description: lesson.description,
      content: lesson.content,
      summary: lesson.summary,
      categoryId: lesson.categoryId,
      difficulty: lesson.difficulty,
      estimatedMinutes: lesson.estimatedMinutes,
      order: lesson.order,
      isPublished: lesson.isPublished,
      coverImageUrl: lesson.coverImageUrl,
      createdById: lesson.createdById,
    },
    contents: lesson.contents.map(({ type, content, order }) => ({ type, content, order })),
    classroomIds: lesson.classrooms.map((c) => c.classroomId),
  };
  const serializedSnapshot = JSON.stringify(snapshot);
  const summary = `${lesson.category.name} · ${lesson.isPublished ? "Published" : "Draft"}`;
  const trashOwnerId = lesson.createdById ?? ownerId;

  try {
    return await prisma.$transaction(async (tx) => {
      // Delete first so concurrent delete attempts hit P2025 instead of creating duplicate trash rows.
      await tx.lesson.delete({ where: { id: lesson.id } });
      await tx.tutorTrashItem.create({
        data: {
          ownerId: trashOwnerId,
          itemType: "LESSON",
          originalId: lesson.id,
          title: lesson.title,
          summary,
          snapshot: serializedSnapshot,
        },
      });
      return true;
    }, TRASH_TRANSACTION_OPTIONS);
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") {
      return false;
    }
    throw error;
  }
}

export async function moveTutorQuizToTrash(quizId: string, ownerId: string): Promise<boolean> {
  return prisma.$transaction(async (tx) => {
    const quiz = await tx.quiz.findUnique({
      where: { id: quizId },
      include: {
        questionBanks: { select: { questionBankId: true } },
        classrooms: { select: { classroomId: true, isActive: true, availableFrom: true, availableUntil: true } },
      },
    });
    if (!quiz) return false;

    const snapshot: QuizSnapshot = {
      quiz: {
        title: quiz.title,
        description: quiz.description,
        questions: quiz.questions,
        status: quiz.status,
        durationMinutes: quiz.durationMinutes,
        questionCount: quiz.questionCount,
        topicCounts: quiz.topicCounts,
        createdById: quiz.createdById,
      },
      questionBankIds: quiz.questionBanks.map((qb) => qb.questionBankId),
      classrooms: quiz.classrooms.map((c) => ({
        classroomId: c.classroomId,
        isActive: c.isActive,
        availableFrom: c.availableFrom ? c.availableFrom.toISOString() : null,
        availableUntil: c.availableUntil ? c.availableUntil.toISOString() : null,
      })),
    };

    await tx.tutorTrashItem.create({
      data: {
        ownerId: quiz.createdById ?? ownerId,
        itemType: "QUIZ",
        originalId: quiz.id,
        title: quiz.title,
        summary: `${quiz.status} · ${quiz.questionCount ?? 0} questions`,
        snapshot: JSON.stringify(snapshot),
      },
    });
    await tx.quiz.delete({ where: { id: quiz.id } });
    return true;
  });
}

export async function moveTutorFlashCardToTrash(deckId: string, ownerId: string): Promise<boolean> {
  return prisma.$transaction(async (tx) => {
    const deck = await tx.flashCardDeck.findUnique({
      where: { id: deckId },
      include: {
        questionBanks: { select: { questionBankId: true } },
        classrooms: { select: { classroomId: true, isActive: true, availableFrom: true, availableUntil: true } },
      },
    });
    if (!deck) return false;

    const snapshot: FlashCardSnapshot = {
      deck: {
        title: deck.title,
        description: deck.description,
        topics: deck.topics,
        status: deck.status,
        createdById: deck.createdById,
      },
      questionBankIds: deck.questionBanks.map((qb) => qb.questionBankId),
      classrooms: deck.classrooms.map((c) => ({
        classroomId: c.classroomId,
        isActive: c.isActive,
        availableFrom: c.availableFrom ? c.availableFrom.toISOString() : null,
        availableUntil: c.availableUntil ? c.availableUntil.toISOString() : null,
      })),
    };

    const topicCount = Array.isArray(deck.topics) ? deck.topics.length : 0;
    await tx.tutorTrashItem.create({
      data: {
        ownerId: deck.createdById ?? ownerId,
        itemType: "FLASHCARD",
        originalId: deck.id,
        title: deck.title,
        summary: `${deck.status} · ${topicCount} topic${topicCount === 1 ? "" : "s"}`,
        snapshot: JSON.stringify(snapshot),
      },
    });
    await tx.flashCardDeck.delete({ where: { id: deck.id } });
    return true;
  });
}

export async function moveTutorQuestionBankToTrash(bankId: string, ownerId: string): Promise<boolean> {
  return prisma.$transaction(async (tx) => {
    const bank = await tx.questionBank.findUnique({
      where: { id: bankId },
      include: {
        questionItems: { orderBy: { sortOrder: "asc" } },
        classrooms: { select: { classroomId: true, isActive: true } },
      },
    });
    if (!bank) return false;

    const snapshot: QuestionBankSnapshot = {
      bank: {
        name: bank.name,
        moduleCode: bank.moduleCode,
        description: bank.description,
        questions: bank.questions,
        createdById: bank.createdById,
      },
      questionItems: bank.questionItems.map((q) => ({
        type: q.type,
        topic: q.topic,
        isActive: q.isActive,
        status: q.status,
        prompt: q.prompt,
        options: q.options,
        correctAnswer: q.correctAnswer,
        correctAnswers: q.correctAnswers,
        blanks: q.blanks,
        pairs: q.pairs,
        expectedAnswer: q.expectedAnswer,
        acceptedKeywords: q.acceptedKeywords,
        code: q.code,
        language: q.language,
        diagramSvg: q.diagramSvg,
        diagramCaption: q.diagramCaption,
        imageUrl: q.imageUrl,
        imageCaption: q.imageCaption,
        optionImages: q.optionImages,
        explanation: q.explanation,
        sortOrder: q.sortOrder,
      })),
      classrooms: bank.classrooms.map((c) => ({ classroomId: c.classroomId, isActive: c.isActive })),
    };

    await tx.tutorTrashItem.create({
      data: {
        ownerId: bank.createdById ?? ownerId,
        itemType: "QUESTION_BANK",
        originalId: bank.id,
        title: bank.name,
        summary: `${bank.moduleCode} · ${bank.questionItems.length} question${bank.questionItems.length === 1 ? "" : "s"}`,
        snapshot: JSON.stringify(snapshot),
      },
    });
    await tx.questionBank.delete({ where: { id: bank.id } });
    return true;
  });
}

export async function restoreTutorTrashItem(trashId: string, ownerId: string): Promise<{ ok: boolean; error?: string }> {
  return prisma.$transaction(async (tx) => {
    const item = await tx.tutorTrashItem.findFirst({
      where: { id: trashId, ownerId },
    });
    if (!item) return { ok: false, error: "Trash item not found." };

    if (item.itemType === "LESSON") {
      const snap = JSON.parse(item.snapshot) as LessonSnapshot;
      const category = await tx.category.findUnique({ where: { id: snap.lesson.categoryId }, select: { id: true } });
      if (!category) return { ok: false, error: "The lesson's category no longer exists." };
      const idTaken = await tx.lesson.findUnique({ where: { id: item.originalId }, select: { id: true } });
      const keyTaken = await tx.lesson.findUnique({ where: { urlKey: snap.lesson.urlKey }, select: { id: true } });
      const created = await tx.lesson.create({
        data: {
          ...(idTaken ? {} : { id: item.originalId }),
          ...snap.lesson,
          urlKey: keyTaken ? undefined : snap.lesson.urlKey,
          contents: { create: snap.contents },
        },
        select: { id: true },
      });
      if (snap.classroomIds.length > 0) {
        const existingClasses = await tx.classroom.findMany({
          where: { id: { in: snap.classroomIds } },
          select: { id: true },
        });
        if (existingClasses.length > 0) {
          await tx.classroomLesson.createMany({
            data: existingClasses.map((c) => ({ classroomId: c.id, lessonId: created.id })),
            skipDuplicates: true,
          });
        }
      }
    } else if (item.itemType === "QUIZ") {
      const snap = JSON.parse(item.snapshot) as QuizSnapshot;
      const idTaken = await tx.quiz.findUnique({ where: { id: item.originalId }, select: { id: true } });
      const created = await tx.quiz.create({
        data: {
          ...(idTaken ? {} : { id: item.originalId }),
          title: snap.quiz.title,
          description: snap.quiz.description,
          questions: (snap.quiz.questions ?? []) as Prisma.InputJsonValue,
          status: snap.quiz.status,
          durationMinutes: snap.quiz.durationMinutes,
          questionCount: snap.quiz.questionCount,
          topicCounts: snap.quiz.topicCounts === null ? Prisma.JsonNull : (snap.quiz.topicCounts as Prisma.InputJsonValue),
          createdById: snap.quiz.createdById,
        },
        select: { id: true },
      });
      if (snap.questionBankIds.length > 0) {
        const banks = await tx.questionBank.findMany({ where: { id: { in: snap.questionBankIds } }, select: { id: true } });
        if (banks.length > 0) {
          await tx.quizQuestionBank.createMany({
            data: banks.map((b) => ({ quizId: created.id, questionBankId: b.id })),
            skipDuplicates: true,
          });
        }
      }
      if (snap.classrooms.length > 0) {
        const existingClasses = await tx.classroom.findMany({
          where: { id: { in: snap.classrooms.map((c) => c.classroomId) } },
          select: { id: true },
        });
        const validSet = new Set(existingClasses.map((c) => c.id));
        const validRows = snap.classrooms.filter((c) => validSet.has(c.classroomId));
        if (validRows.length > 0) {
          await tx.classroomQuiz.createMany({
            data: validRows.map((c) => ({
              quizId: created.id,
              classroomId: c.classroomId,
              isActive: c.isActive,
              availableFrom: c.availableFrom ? new Date(c.availableFrom) : null,
              availableUntil: c.availableUntil ? new Date(c.availableUntil) : null,
            })),
            skipDuplicates: true,
          });
        }
      }
    } else if (item.itemType === "FLASHCARD") {
      const snap = JSON.parse(item.snapshot) as FlashCardSnapshot;
      const idTaken = await tx.flashCardDeck.findUnique({ where: { id: item.originalId }, select: { id: true } });
      const created = await tx.flashCardDeck.create({
        data: {
          ...(idTaken ? {} : { id: item.originalId }),
          title: snap.deck.title,
          description: snap.deck.description,
          topics: snap.deck.topics === null ? Prisma.JsonNull : (snap.deck.topics as Prisma.InputJsonValue),
          status: snap.deck.status,
          createdById: snap.deck.createdById,
        },
        select: { id: true },
      });
      if (snap.questionBankIds.length > 0) {
        const banks = await tx.questionBank.findMany({ where: { id: { in: snap.questionBankIds } }, select: { id: true } });
        if (banks.length > 0) {
          await tx.flashCardQuestionBank.createMany({
            data: banks.map((b) => ({ flashCardDeckId: created.id, questionBankId: b.id })),
            skipDuplicates: true,
          });
        }
      }
      if (snap.classrooms.length > 0) {
        const existingClasses = await tx.classroom.findMany({
          where: { id: { in: snap.classrooms.map((c) => c.classroomId) } },
          select: { id: true },
        });
        const validSet = new Set(existingClasses.map((c) => c.id));
        const validRows = snap.classrooms.filter((c) => validSet.has(c.classroomId));
        if (validRows.length > 0) {
          await tx.classroomFlashCard.createMany({
            data: validRows.map((c) => ({
              flashCardDeckId: created.id,
              classroomId: c.classroomId,
              isActive: c.isActive,
              availableFrom: c.availableFrom ? new Date(c.availableFrom) : null,
              availableUntil: c.availableUntil ? new Date(c.availableUntil) : null,
            })),
            skipDuplicates: true,
          });
        }
      }
    } else if (item.itemType === "QUESTION_BANK") {
      const snap = JSON.parse(item.snapshot) as QuestionBankSnapshot;
      const idTaken = await tx.questionBank.findUnique({ where: { id: item.originalId }, select: { id: true } });
      const created = await tx.questionBank.create({
        data: {
          ...(idTaken ? {} : { id: item.originalId }),
          name: snap.bank.name,
          moduleCode: snap.bank.moduleCode,
          description: snap.bank.description,
          questions: (snap.bank.questions ?? []) as Prisma.InputJsonValue,
          createdById: snap.bank.createdById,
          questionItems: {
            create: snap.questionItems.map((q) => ({
              type: q.type,
              topic: q.topic,
              isActive: q.isActive,
              status: q.status,
              prompt: q.prompt,
              options: q.options === null ? Prisma.JsonNull : (q.options as Prisma.InputJsonValue),
              correctAnswer: q.correctAnswer,
              correctAnswers: q.correctAnswers === null ? Prisma.JsonNull : (q.correctAnswers as Prisma.InputJsonValue),
              blanks: q.blanks === null ? Prisma.JsonNull : (q.blanks as Prisma.InputJsonValue),
              pairs: q.pairs === null ? Prisma.JsonNull : (q.pairs as Prisma.InputJsonValue),
              expectedAnswer: q.expectedAnswer,
              acceptedKeywords: q.acceptedKeywords === null ? Prisma.JsonNull : (q.acceptedKeywords as Prisma.InputJsonValue),
              code: q.code,
              language: q.language,
              diagramSvg: q.diagramSvg,
              diagramCaption: q.diagramCaption,
              imageUrl: q.imageUrl,
              imageCaption: q.imageCaption,
              optionImages: q.optionImages === null ? Prisma.JsonNull : (q.optionImages as Prisma.InputJsonValue),
              explanation: q.explanation,
              sortOrder: q.sortOrder,
            })),
          },
        },
        select: { id: true },
      });
      if (snap.classrooms.length > 0) {
        const existingClasses = await tx.classroom.findMany({
          where: { id: { in: snap.classrooms.map((c) => c.classroomId) } },
          select: { id: true },
        });
        const validSet = new Set(existingClasses.map((c) => c.id));
        const validRows = snap.classrooms.filter((c) => validSet.has(c.classroomId));
        if (validRows.length > 0) {
          await tx.classroomQuestionBank.createMany({
            data: validRows.map((c) => ({
              questionBankId: created.id,
              classroomId: c.classroomId,
              isActive: c.isActive,
            })),
            skipDuplicates: true,
          });
        }
      }
    } else if (item.itemType === "PRACTICAL") {
      const snap = JSON.parse(item.snapshot) as PracticalSnapshot;
      const idTaken = await tx.codingPractical.findUnique({ where: { id: item.originalId }, select: { id: true } });
      const created = await tx.codingPractical.create({
        data: {
          ...(idTaken ? {} : { id: item.originalId }),
          exerciseNumber: snap.practical.exerciseNumber,
          title: snap.practical.title,
          topicFolder: snap.practical.topicFolder,
          summary: snap.practical.summary,
          readmeMarkdown: snap.practical.readmeMarkdown,
          readmePdfBase64: snap.practical.readmePdfBase64,
          packageJsonContent: snap.practical.packageJsonContent,
          runnerScriptContent: snap.practical.runnerScriptContent,
          status: snap.practical.status,
          solutionsReleased: snap.practical.solutionsReleased,
          solutionsReleasedAt: snap.practical.solutionsReleasedAt
            ? new Date(snap.practical.solutionsReleasedAt)
            : null,
          createdById: snap.practical.createdById,
          questions: {
            create: snap.questions.map((q) => ({
              orderIndex: q.orderIndex,
              title: q.title,
              prompt: q.prompt,
              functionSignature: q.functionSignature,
              hints: q.hints,
              examples: q.examples,
              explanation: q.explanation,
              starterCode: q.starterCode,
              solutionCode: q.solutionCode,
              testcasesCode: q.testcasesCode,
            })),
          },
        },
        select: { id: true },
      });
      if (snap.classrooms.length > 0) {
        const existingClasses = await tx.classroom.findMany({
          where: { id: { in: snap.classrooms.map((c) => c.classroomId) } },
          select: { id: true },
        });
        const validSet = new Set(existingClasses.map((c) => c.id));
        const validRows = snap.classrooms.filter((c) => validSet.has(c.classroomId));
        if (validRows.length > 0) {
          await tx.classroomCodingPractical.createMany({
            data: validRows.map((c) => ({
              practicalId: created.id,
              classroomId: c.classroomId,
              isActive: c.isActive,
            })),
            skipDuplicates: true,
          });
        }
      }
    } else {
      return { ok: false, error: `Unsupported trash item type: ${item.itemType}` };
    }

    await tx.tutorTrashItem.delete({ where: { id: item.id } });
    return { ok: true };
  });
}

export async function moveTutorPracticalToTrash(practicalId: string, ownerId: string) {
  const existing = await prisma.codingPractical.findUnique({
    where: { id: practicalId },
    include: {
      questions: { orderBy: { orderIndex: "asc" } },
      classrooms: { select: { classroomId: true, isActive: true } },
    },
  });
  if (!existing) return { ok: false as const, error: "Coding practical not found." };

  const snapshot: PracticalSnapshot = {
    practical: {
      exerciseNumber: existing.exerciseNumber,
      title: existing.title,
      topicFolder: existing.topicFolder,
      summary: existing.summary,
      readmeMarkdown: existing.readmeMarkdown,
      readmePdfBase64: existing.readmePdfBase64,
      packageJsonContent: existing.packageJsonContent,
      runnerScriptContent: existing.runnerScriptContent,
      status: existing.status,
      solutionsReleased: existing.solutionsReleased,
      solutionsReleasedAt: existing.solutionsReleasedAt
        ? existing.solutionsReleasedAt.toISOString()
        : null,
      createdById: existing.createdById,
    },
    questions: existing.questions.map((q) => ({
      orderIndex: q.orderIndex,
      title: q.title,
      prompt: q.prompt,
      functionSignature: q.functionSignature,
      hints: q.hints,
      examples: q.examples,
      explanation: q.explanation,
      starterCode: q.starterCode,
      solutionCode: q.solutionCode,
      testcasesCode: q.testcasesCode,
    })),
    classrooms: existing.classrooms.map((c) => ({
      classroomId: c.classroomId,
      isActive: c.isActive,
    })),
  };

  const exNum = String(Math.max(1, existing.exerciseNumber)).padStart(2, "0");
  await prisma.$transaction(
    async (tx) => {
      await tx.codingPractical.delete({ where: { id: practicalId } });
      await tx.tutorTrashItem.create({
        data: {
          ownerId,
          itemType: "PRACTICAL",
          originalId: existing.id,
          title: `Practical_${exNum}: ${existing.title}`,
          summary: `${existing.questions.length} question${existing.questions.length === 1 ? "" : "s"} · ${existing.status === "PUBLISHED" ? "Published" : "Draft"}`,
          snapshot: JSON.stringify(snapshot),
        },
      });
    },
    { maxWait: 10000, timeout: 20000 },
  );

  return { ok: true as const };
}
