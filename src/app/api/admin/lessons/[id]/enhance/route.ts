/*
 * Change history
 * - 2026-12-16: Application/use-case content participates in enhancement choices; common quiz-answer encodings are normalized before strict validation.
 * - 2026-12-15: Added strict supplied-source grounding to enhancement drafting and review, including source metadata/text and outside-source self-check rules.
 * - 2026-12-14: Enhancement no longer writes a disclaimer into the lesson text; the lesson view shows the general disclaimer itself. Saved disclaimer paragraphs are removed from the prompt input and paragraph budget.
 * - 2026-12-14: Enhancement now requires substantive depth and raises very short lessons to a useful 4–7 paragraph teaching range.
 * - 2026-12-14: The enhancement review gets one retry (two attempts in total) instead of three.
 * - 2026-12-13: Enhancement is scoped to the one lesson: its planned key points, sibling lesson titles, low-confidence caution, and a paragraph budget equal to its current length.
 * - 2026-12-14: Architecture doc added at docs/generation-architecture.md to the one lesson: its planned key points, sibling lesson titles, low-confidence caution, and a paragraph budget equal to its current length.
 * - 2026-12-12: Enhancement uses the same course context as generation: the audience, learning goal and supplied source text from the lesson's generation job, the lesson's sourceBasis, and the same source-grounding rules.
 * - 2026-12-12: Prisma relation renamed from book to source (table Source); lesson sourceId replaces bookId.
 * - 2026-12-12: The book's source names are read with sourceNamesOf, because sourceSummary now starts with "type::".
 * - 2026-12-12: sourceNamesOf now reads the book title, so the select only needs the title.
 * - 2026-12-12: The admin can keep the saved lesson content, key takeaways, or quiz instead of the new draft. PATCH reads kept parts from the database.
 */

import { getActiveSession } from "@/lib/account-access";
import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { callActiveLLM, callReviewLLM, resolveLLMConfig } from "@/lib/llm";
import { jsonrepair } from "jsonrepair";
import { DEEP_DIVE_CONTENT_TYPE, type DeepDive, normalizeDeepDives, parseDeepDiveContent, serializeDeepDive } from "@/lib/deep-dives";
import { isDisclaimerParagraph } from "@/lib/content-disclaimers";

type Quiz = { question: string; options: string[]; correctAnswer: number };

const carefulResearchAssistantContract = `You are a careful research assistant.

Use ONLY the following source metadata and text:

SOURCE TITLE: {SOURCE_TITLE}
SOURCE TYPE: {SOURCE_TYPE}
AUTHOR(S): {AUTHORS}
PUBLICATION DATE / EDITION: {PUBLICATION_OR_EDITION}
URL OR LOCATION: {URL_OR_LOCATION}

PASTED SOURCE TEXT (if applicable):
{PASTED_SOURCE_TEXT}

Rules:
1. Base every answer strictly on the source above. Do NOT import ideas, metaphors, terms, examples, or facts from any other book, article, website, or general knowledge.
2. For every claim you make, ensure you are able to cite the exact location in the source (for example: "Section 2, paragraph 3", "Chapter VIII", "URL #4", or "Pasted text, lines 12-15").
3. If you quote the source, keep the quotation to one sentence or fewer and place it in quotation marks.
4. If you are not certain that a statement comes from the provided source, do not compile a lesson.
5. Organize the output as short lessons based on the key learning ideas from the sources, followed by 3-5 key highlights/summary bullets for the lesson and then a quiz.
6. After drafting, do a brief self-check: list any statement that might come from outside the source and remove it.
Learner-facing output rule: never add source-availability, confidence, verification, or model-caution meta-statements to the lesson. Do not tell the learner that text is unavailable, confidence is low, a chapter or quotation could not be verified, or that the model is uncertain. Keep such warnings in internal metadata only.

Task: enhance this existing short lesson using the source above.
For the enhanced lesson include:
- Lesson title
- 3-5 core highlights/key takeaways, paraphrased, with a source location citation if available
- How to apply it today
- Use cases

Then create a multiple-choice quiz based only on the lesson content and provide the correct answer.`;

type LessonEnhancement = {
  paragraphs: string[];
  application: string[];
  useCases: string[];
  keyTakeaways: string[];
  quiz: Quiz;
  deepDives: DeepDive[];
};

// Parts of the saved lesson the admin chose to keep instead of the new draft.
type ContentKeep = { paragraphs: boolean; application: boolean; keyTakeaways: boolean; quiz: boolean };
const NO_KEEP: ContentKeep = { paragraphs: false, application: false, keyTakeaways: false, quiz: false };

/** Pulls the JSON object out of an LLM reply, repairing minor syntax errors. */
function parseEnhancementJson(text: string): Record<string, unknown> {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end < start) throw new Error("The LLM returned no JSON object.");
  const raw = text.slice(start, end + 1);
  let parsed: unknown;
  try { parsed = JSON.parse(raw); } catch { parsed = JSON.parse(jsonrepair(raw)); }
  if (!parsed || typeof parsed !== "object") throw new Error("The LLM response was not a lesson object.");
  return parsed as Record<string, unknown>;
}

/** Reads the enhancement fields from a parsed object. Counts are checked separately so that kept parts can be skipped. */
function readEnhancementFields(value: Record<string, unknown>): LessonEnhancement {
  const paragraphs = Array.isArray(value.paragraphs) ? value.paragraphs.filter((item): item is string => typeof item === "string" && item.trim().length > 0) : [];
  const application = Array.isArray(value.application) ? value.application.filter((item): item is string => typeof item === "string" && item.trim().length > 0).slice(0, 3) : [];
  const useCases = Array.isArray(value.useCases) ? value.useCases.filter((item): item is string => typeof item === "string" && item.trim().length > 0).slice(0, 3) : [];
  const keyTakeaways = Array.isArray(value.keyTakeaways) ? value.keyTakeaways.filter((item): item is string => typeof item === "string" && item.trim().length > 0) : [];
  const rawQuiz = value.quiz && typeof value.quiz === "object" ? value.quiz as Record<string, unknown> : {};
  const options = Array.isArray(rawQuiz.options) ? rawQuiz.options.filter((item): item is string => typeof item === "string" && item.trim().length > 0) : [];
  const correctAnswer = normalizeCorrectAnswer(rawQuiz.correctAnswer ?? rawQuiz.correctOption ?? rawQuiz.answer, options);
  const quiz = { question: typeof rawQuiz.question === "string" ? rawQuiz.question.trim() : "", options, correctAnswer };
  const deepDives = normalizeDeepDives(value.deepDives, paragraphs.length);
  return { paragraphs: paragraphs.map((item) => item.trim()), application: application.map((item) => item.trim()), useCases: useCases.map((item) => item.trim()), keyTakeaways: keyTakeaways.map((item) => item.trim()), quiz, deepDives };
}

/** Converts common LLM answer encodings to the zero-based option index used by the application. */
function normalizeCorrectAnswer(value: unknown, options: string[]): number {
  if (typeof value === "number") return Number.isInteger(value) ? value : -1;
  if (typeof value !== "string") return -1;
  const normalized = value.trim();
  const labelledOption = normalized.match(/^option\s+([A-Z]|\d+)$/i);
  if (labelledOption) return normalizeCorrectAnswer(labelledOption[1], options);
  if (/^\d+$/.test(normalized)) {
    const numeric = Number(normalized);
    // Numeric strings commonly arrive as one-based human input; zero remains zero-based.
    return numeric > 0 && numeric <= options.length ? numeric - 1 : numeric;
  }
  if (/^[A-Z]$/i.test(normalized)) return normalized.toUpperCase().charCodeAt(0) - 65;
  const optionIndex = options.findIndex((option) => option.trim().toLowerCase() === normalized.toLowerCase());
  return optionIndex;
}

/** Throws when a replaced part breaks the lesson rules. Parts the admin keeps are not checked, because they already exist. */
function checkEnhancementFields(fields: LessonEnhancement, keep: ContentKeep) {
  const { paragraphs, keyTakeaways, quiz } = fields;
  if (!keep.paragraphs && (paragraphs.length < 2 || paragraphs.length > 4)) throw new Error("The enhancement must contain 2–4 concise teaching paragraphs.");
  if (!keep.keyTakeaways && (keyTakeaways.length < 3 || keyTakeaways.length > 5)) throw new Error("The enhancement must contain 3–5 key takeaways.");
  const options = quiz.options;
  if (!keep.quiz && (!quiz.question || options.length < 2 || options.length > 5 || !Number.isInteger(quiz.correctAnswer) || quiz.correctAnswer < 0 || quiz.correctAnswer >= options.length)) throw new Error("The enhancement must contain one valid multiple-choice quiz question.");
}

function parseEnhancement(text: string): LessonEnhancement {
  const fields = readEnhancementFields(parseEnhancementJson(text));
  checkEnhancementFields(fields, NO_KEEP);
  return fields;
}

// A failed header leaves the enhancement without a new header instead of failing the whole update.
/** Reads the enhancement the admin submitted. Kept parts are not count-checked, because the server replaces them with the saved lesson. */
function validateSubmittedEnhancement(input: unknown, keep: ContentKeep): LessonEnhancement | null {
  if (!input || typeof input !== "object") return null;
  try {
    const value = readEnhancementFields(input as Record<string, unknown>);
    checkEnhancementFields(value, keep);
    if (value.paragraphs.some((item) => item.length > 5000) || value.keyTakeaways.some((item) => item.length > 600) || value.quiz.question.length > 1500 || value.quiz.options.some((item) => item.length > 800)) return null;
    return value;
  } catch { return null; }
}

function readContentKeep(value: unknown): ContentKeep {
  const keep = value && typeof value === "object" ? value as Record<string, unknown> : {};
  return { paragraphs: keep.paragraphs === true, application: keep.application === true, keyTakeaways: keep.keyTakeaways === true, quiz: keep.quiz === true };
}

/** The course a lesson came from: the request, supplied source briefs, this lesson's planned points and confidence, and the other lessons' titles. */
type SourceBrief = { label?: unknown; type?: unknown; author?: unknown; location?: unknown; text?: unknown };
type CourseLessonContext = { courseRequest: string | null; sourceBriefs: Array<{ label: string; type: string; author: string; publicationEdition: string; location: string; text: string }>; points: string[]; confidence: string | null; siblingTitles: string[] };
type SavedCourseLesson = { title?: unknown; outlinePoints?: unknown; confidence?: unknown };

/**
 * Reads the course this lesson was generated in, so the enhancement stays on this lesson and sizes its revision to it.
 * The course request is the same text generation used; the "previously processed" note is dropped because it only applies to first-time generation.
 * Returns empty context for lessons without a saved job.
 */
async function courseContextFor(generationJobId: string | null, lessonTitle: string): Promise<CourseLessonContext> {
  const empty: CourseLessonContext = { courseRequest: null, sourceBriefs: [], points: [], confidence: null, siblingTitles: [] };
  if (!generationJobId) return empty;
  const job = await prisma.generationJob.findUnique({ where: { id: generationJobId }, select: { inputJson: true, bookJson: true } });
  if (!job) return empty;
  let courseRequest: string | null = null;
  let sourceBriefs: CourseLessonContext["sourceBriefs"] = [];
  try {
    const input = JSON.parse(job.inputJson) as { userPrompt?: unknown; sourceBriefs?: unknown };
    if (typeof input.userPrompt === "string" && input.userPrompt.trim()) courseRequest = input.userPrompt.split("\n\nThese sources were processed before.")[0].trim();
    if (Array.isArray(input.sourceBriefs)) {
      sourceBriefs = (input.sourceBriefs as SourceBrief[])
        .filter((brief) => typeof brief.text === "string" && brief.text.trim())
        .map((brief) => ({
          label: typeof brief.label === "string" ? brief.label : "",
          type: typeof brief.type === "string" ? brief.type : "",
          author: typeof brief.author === "string" ? brief.author : "",
          publicationEdition: typeof (brief as SourceBrief & { publicationEdition?: unknown }).publicationEdition === "string"
            ? String((brief as SourceBrief & { publicationEdition?: unknown }).publicationEdition)
            : "Not provided",
          location: typeof brief.location === "string" ? brief.location : "",
          text: typeof brief.text === "string" ? brief.text : "",
        }));
    }
  } catch { courseRequest = null; }
  let lessons: SavedCourseLesson[] = [];
  try {
    const book = JSON.parse(job.bookJson || "{}") as { lessons?: unknown };
    if (Array.isArray(book.lessons)) lessons = book.lessons as SavedCourseLesson[];
  } catch { lessons = []; }
  const titleKey = lessonTitle.trim().toLowerCase();
  const own = lessons.find((item) => typeof item.title === "string" && item.title.trim().toLowerCase() === titleKey);
  return {
    courseRequest,
    sourceBriefs,
    points: Array.isArray(own?.outlinePoints) ? own.outlinePoints.filter((point): point is string => typeof point === "string" && point.trim().length > 0) : [],
    confidence: typeof own?.confidence === "string" ? own.confidence : null,
    siblingTitles: lessons.filter((item) => item !== own && typeof item.title === "string").map((item) => item.title as string),
  };
}

/**
 * Describes how far this lesson should be enhanced: its planned points, its paragraph budget, and the other lessons it must not drift into.
 * The paragraph budget is the lesson's current length, so a revision adds depth without growing the lesson into new material.
 */
function lessonScopeNote(context: CourseLessonContext, paragraphCount: number): string {
  const budget = Math.min(4, Math.max(2, paragraphCount));
  const points = context.points.length
    ? `Planned key points this lesson must cover:\n${context.points.map((point) => `- ${point}`).join("\n")}`
    : "No planned key points are saved for this lesson; keep to the existing lesson content.";
  const confidence = context.confidence === "low"
    ? "Confidence in this lesson is low: keep claims to widely accepted ideas and add no specifics you cannot support."
    : "";
  const siblings = context.siblingTitles.length
    ? `Other lessons in this course (do not teach their ideas here):\n${context.siblingTitles.map((title) => `- ${title}`).join("\n")}`
    : "";
  return [
    "Scope: enhance this lesson only. Improve how well it teaches its own points, not the course as a whole.",
    points,
    `Size: revise the lesson into about ${budget} paragraphs. Very short lessons should be expanded to at least 4 paragraphs. State the central idea, explain why it matters, give a realistic use case or worked situation, clarify a distinction or counterexample, show practical application, and finish with a small learner action; do not expand into sibling topics.`,
    "Copyright and source integrity: explain ideas in original words. Do not reproduce substantial source passages, chapter text, lists, poetry, dialogue, or other copyrighted expression. Use only short isolated phrases when necessary for teaching, and never present new wording as a quote.",
    confidence,
    siblings,
  ].filter(Boolean).join("\n\n");
}

/** Reads a stored takeaways row, which holds a JSON array of strings. */
function storedTakeaways(content: string): string[] {
  try {
    const value: unknown = JSON.parse(content);
    return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
  } catch { return []; }
}

/** Reads the separate how-to-apply and use-case fields stored with a lesson. */
function storedApplication(content: string): { application: string[]; useCases: string[] } {
  try {
    const value = JSON.parse(content) as { application?: unknown; useCases?: unknown };
    return {
      application: Array.isArray(value.application) ? value.application.filter((item): item is string => typeof item === "string") : [],
      useCases: Array.isArray(value.useCases) ? value.useCases.filter((item): item is string => typeof item === "string") : [],
    };
  } catch { return { application: [], useCases: [] }; }
}

/** Reads a stored quiz row. Returns null when the row is missing or malformed. */
function storedQuiz(content: string): Quiz | null {
  try {
    const value = JSON.parse(content) as Partial<Quiz> | null;
    if (!value || typeof value.question !== "string" || !Array.isArray(value.options) || typeof value.correctAnswer !== "number") return null;
    return { question: value.question, options: value.options.filter((item): item is string => typeof item === "string"), correctAnswer: value.correctAnswer };
  } catch { return null; }
}

/** Builds the lesson parts to save. Parts the admin keeps come from the saved rows, so the client never supplies kept content. */
function resolveContent(saved: Array<{ type: string; content: string }>, submitted: LessonEnhancement, keep: ContentKeep) {
  const savedDeepDives = saved.filter((row) => row.type === DEEP_DIVE_CONTENT_TYPE).map((row) => parseDeepDiveContent(row.content)).filter((dive): dive is DeepDive => dive !== null);
  const savedParagraphs = saved.filter((row) => row.type === "text").map((row) => row.content);
  const takeawayRow = saved.find((row) => row.type === "takeaways");
  const applicationRow = saved.find((row) => row.type === "application");
  const savedApplication = applicationRow ? storedApplication(applicationRow.content) : { application: [], useCases: [] };
  const quizRow = saved.find((row) => row.type === "quiz");
  return {
    paragraphs: keep.paragraphs ? savedParagraphs : submitted.paragraphs,
    application: keep.application ? savedApplication.application : submitted.application,
    useCases: keep.application ? savedApplication.useCases : submitted.useCases,
    keyTakeaways: keep.keyTakeaways ? (takeawayRow ? storedTakeaways(takeawayRow.content) : []) : submitted.keyTakeaways,
    quiz: keep.quiz ? (quizRow ? storedQuiz(quizRow.content) : null) : submitted.quiz,
    // Learn-more entries point at paragraph numbers, so they follow the paragraphs they were written for.
    deepDives: keep.paragraphs ? savedDeepDives : submitted.deepDives,
  };
}

/** Summarizes lesson text into a condensed form so the enhancement model receives a compact brief instead of the full lesson. */
async function summarizeLessonText(texts: string[]): Promise<string> {
  const joined = texts.map((item, index) => `${index + 1}. ${item}`).join("\n\n");
  if (joined.length <= 2000) return joined;
  const summary = await callActiveLLM(
    "Summarize the following lesson text into a concise brief of no more than 600 words. Preserve the central ideas, key facts, and teaching points. Return only the summary, with no preamble.",
    `Lesson text to summarize:\n\n${joined}`,
    1000,
    { role: "text", stage: "lesson-summary", generationJobId: undefined },
  );
  return summary.trim();
}


export async function POST(_req: Request, { params }: { params: { id: string } }) {
  const session = await getActiveSession();
  if (!session || session.user.role !== "ADMIN") return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const [lesson, config] = await Promise.all([
      prisma.lesson.findUnique({ where: { id: params.id }, include: { category: { select: { name: true }, }, source: { select: { title: true } }, contents: { orderBy: { order: "asc" } } } }),
      resolveLLMConfig(),
    ]);
    if (!lesson) return NextResponse.json({ error: "Lesson not found" }, { status: 404 });
    if (!config.reviewModel.trim() || config.reviewModel.trim() === config.model) return NextResponse.json({ error: "Enhancing lessons requires a distinct review model. Configure and test both models under Admin → LLM Configuration." }, { status: 400 });

    const source = lesson.contents.find((item) => item.type === "source")?.content ?? "No source is recorded. Ground revisions only in the lesson content supplied here; do not add unsupported citations or facts.";
    // A saved disclaimer is shown by the lesson view, so it is not sent to the model as lesson content.
    const paragraphs = lesson.contents.filter((item) => item.type === "text").map((item) => item.content).filter(Boolean).filter((text) => !isDisclaimerParagraph(text));
    const existingText = paragraphs.length ? paragraphs : lesson.content ? [lesson.content] : [];
    if (!existingText.length) return NextResponse.json({ error: "This lesson has no existing lesson content to enhance." }, { status: 400 });
    const courseContext = await courseContextFor(lesson.generationJobId, lesson.title);
    const scopeNote = lessonScopeNote(courseContext, existingText.length);
    const courseRequest = courseContext.courseRequest;
    const basisNote = lesson.sourceBasis === "general"
      ? "Source basis: general knowledge. This basis is no longer sufficient for source-specific drafting; enhance only from the existing lesson and supplied source brief, and remove any unsupported origin or cross-source claim."
      : lesson.sourceBasis === "supplied" ? "Source basis: the supplied source text. Ground the lesson strictly in that text." : "";
    const sourceBriefText = courseContext.sourceBriefs.length
      ? `\n\nSupplied source briefs (the only permitted source evidence):\n${courseContext.sourceBriefs.map((brief) =>
          carefulResearchAssistantContract
            .replace("{SOURCE_TITLE}", brief.label)
            .replace("{SOURCE_TYPE}", brief.type)
            .replace("{AUTHORS}", brief.author || "Not provided")
            .replace("{PUBLICATION_OR_EDITION}", brief.publicationEdition || "Not provided")
            .replace("{URL_OR_LOCATION}", brief.location || "Pasted source text")
            .replace("{PASTED_SOURCE_TEXT}", brief.text),
        ).join("\n\n")}`
      : "";


    const savedApplication = storedApplication(lesson.contents.find((item) => item.type === "application")?.content ?? "");
    const systemPrompt = `You are a careful research assistant and expert learning designer updating one existing microlearning lesson. Answer only from the supplied source briefs below. Do not import metaphors, terms, examples, facts, origins, chapter claims, or quotations from general knowledge or another source. Preserve only source-supported central ideas. Keep quotations to one sentence or fewer and provide exact locations when available. Write 2-4 concise teaching paragraphs totaling roughly 180-300 words. Teach one central idea only. Put 1-3 practical "application" steps for today and 1-3 realistic "useCases" in separate fields, never inside the teaching prose. Provide 3-5 key takeaways and one source-grounded quiz with 3-4 options. The quiz correctAnswer MUST be the zero-based numeric index of the matching option. Remove source-availability, confidence, verification and model-caution statements from learner-facing text. Do not reproduce substantial source passages or invent source labels, chapter names, pages or URLs. Return ONLY a JSON object with exactly these fields: paragraphs (2-4 concise teaching paragraphs, without a disclaimer), application (1-3 concise steps), useCases (1-3 concise situations), keyTakeaways (3-5 concise points), quiz ({question, options, correctAnswer}), and deepDives (0-2 optional source-faithful entries).`;
    const existingApplicationNote = savedApplication.application.length || savedApplication.useCases.length
      ? `\n\nExisting application steps:\n${savedApplication.application.map((item) => `- ${item}`).join("\n") || "- None"}\n\nExisting use cases:\n${savedApplication.useCases.map((item) => `- ${item}`).join("\n") || "- None"}`
      : "";
    const lessonSummary = await summarizeLessonText(existingText);
    const lessonBrief = `Update this lesson while preserving its intended meaning.${courseRequest ? `\n\nOriginal course request (the same context used to generate this lesson):\n${courseRequest}` : ""}${basisNote ? `\n\n${basisNote}` : ""}${sourceBriefText}\n\n${scopeNote}\n\nTitle: ${lesson.title}\nCategory: ${lesson.category.name}\nDescription: ${lesson.description ?? ""}\nRecorded source: ${source}\nExisting lesson text (summarized):\n${lessonSummary}${existingApplicationNote}`;
    let firstDraft: LessonEnhancement | null = null;
    const draftText = await callActiveLLM(systemPrompt, lessonBrief, 32_000, {
      role: "text",
      stage: "enhancement",
      generationJobId: lesson.generationJobId,
    });
    try {
      firstDraft = parseEnhancement(draftText);
    } catch (draftError) {
      throw draftError;
    }
    if (!firstDraft) throw new Error("The enhancement draft did not return a valid lesson update.");
    const reviewSystemPrompt = `You independently review and improve a lesson enhancement. Base every claim only on the supplied source briefs and the existing lesson's source-supported meaning. Do not import metaphors, terms, examples, facts, origins, chapter claims, or quotations from general knowledge or another source. Remove claims that cannot be located in the supplied source, and preserve no cross-work attribution merely because it is related. Verify key takeaways and applications against exact source locations when available. Keep quotations to one sentence or fewer. Preserve the main teaching intent, correct unclear or unsupported claims, never claim exhaustive coverage of a source, and return the complete valid JSON schema requested. Ensure every central idea has a clear explanation, source-supported use case or practical application, useful limitation or distinction, and a small learner action where supported. Reject thin summaries and generic advice disconnected from the source. After reviewing, list internally any statement that may come from outside the source and remove it. Require original paraphrasing and flag close reproduction of substantial source wording. The quiz and key takeaways are mandatory. Every quiz question must be answerable from the lesson's own paragraphs and keyTakeaways; rewrite any question that tests something the lesson does not state.`;
    const reviewPrompt = `${lessonBrief}\n\nReview and improve this proposed update. Return a complete JSON object matching the required schema.\n\nDraft:\n${JSON.stringify(firstDraft)}`;
    let reviewed: LessonEnhancement | null = null;
    const reviewText = await callReviewLLM(reviewSystemPrompt, reviewPrompt, 32_000, {
      role: "review",
      stage: "enhancement-review",
      generationJobId: lesson.generationJobId,
    });
    try {
      reviewed = parseEnhancement(reviewText);
    } catch (reviewError) {
      throw reviewError;
    }
    if (!reviewed) throw new Error("The enhancement review did not return a valid lesson update.");
    // The recorded source is shown separately, so drop any takeaway that just repeats it (keeping at least three).
    const recordedSource = lesson.contents.find((item) => item.type === "source")?.content.trim().toLowerCase() ?? "";
    if (recordedSource) {
      const contentTakeaways = reviewed.keyTakeaways.filter((item) => {
        const normalized = item.trim().toLowerCase();
        return normalized.length < 12 || !recordedSource.includes(normalized);
      });
      if (contentTakeaways.length >= 3) reviewed.keyTakeaways = contentTakeaways;
    }
    const enhancement: LessonEnhancement = reviewed;
    return NextResponse.json({ enhancement, generatorModel: config.model, reviewModel: config.reviewModel });
  } catch (error) {
    const detail = error instanceof Error ? error.message : "Unknown enhancement error";
    console.error("Lesson enhancement failed:", detail);
    return NextResponse.json({ error: detail }, { status: 502 });
  }
}

export async function PATCH(req: Request, { params }: { params: { id: string } }) {
  const session = await getActiveSession();
  if (!session || session.user.role !== "ADMIN") return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const body = await req.json();
    const keep = readContentKeep(body.keep);
    const submitted = validateSubmittedEnhancement(body.enhancement, keep);
    if (!submitted) return NextResponse.json({ error: "The proposed lesson update is invalid. Generate a fresh preview and try again." }, { status: 400 });
    const exists = await prisma.lesson.findUnique({ where: { id: params.id }, select: { id: true, sourceId: true } });
    if (!exists) return NextResponse.json({ error: "Lesson not found" }, { status: 404 });
    const saved = await prisma.lessonContent.findMany({ where: { lessonId: params.id, type: { in: ["text", "takeaways", "application", "quiz", DEEP_DIVE_CONTENT_TYPE] } }, orderBy: { order: "asc" }, select: { type: true, content: true } });
    if (keep.paragraphs && !saved.some((row) => row.type === "text")) return NextResponse.json({ error: "The saved lesson has no lesson content to keep. Use the new lesson content instead." }, { status: 400 });
    const enhancement = resolveContent(saved, submitted, keep);

    await prisma.$transaction(async (tx) => {
      // Preserve the existing header and content illustration — enhancement only revises text.
      await tx.lessonContent.deleteMany({ where: { lessonId: params.id, type: { in: ["text", "quiz", "takeaways", "application", DEEP_DIVE_CONTENT_TYPE] } } });
      await tx.lessonContent.createMany({
        data: [
          { lessonId: params.id, type: "takeaways", content: JSON.stringify(enhancement.keyTakeaways), order: 1 },
          ...(enhancement.application.length || enhancement.useCases.length ? [{
            lessonId: params.id,
            type: "application",
            content: JSON.stringify({ application: enhancement.application, useCases: enhancement.useCases }),
            order: 1,
          }] : []),
          ...enhancement.paragraphs.map((content, index) => ({ lessonId: params.id, type: "text", content, order: index + 2 })),
          ...(enhancement.quiz ? [{ lessonId: params.id, type: "quiz", content: JSON.stringify(enhancement.quiz), order: enhancement.paragraphs.length + 2 }] : []),
          ...enhancement.deepDives.map((item, index) => ({ lessonId: params.id, type: DEEP_DIVE_CONTENT_TYPE, content: serializeDeepDive(item), order: enhancement.paragraphs.length + 3 + index })),
        ],
      });
      await tx.lesson.update({ where: { id: params.id }, data: { content: enhancement.paragraphs.join("\n\n"), summary: enhancement.keyTakeaways.join("\n"), headerPromptDraft: null, visualPromptDraft: null } });
    });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Apply lesson enhancement error:", error);
    return NextResponse.json({ error: "Could not apply the lesson update" }, { status: 500 });
  }
}
