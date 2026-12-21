"use client";

/*
 * Change history
 * - 2026-12-16: The Application tab is shown only when the lesson has saved application steps or use cases.
 * - 2026-12-15: Reworded the AI-generated note to name public-domain text, supplied materials (articles or web pages) and general knowledge; removed the repeated "Educational Disclaimer" heading from the disclaimer dialog body.
 * - 2026-12-15: Excluded internal course_group content rows from approval and published lesson rendering so they cannot create empty panels.
 * - 2026-12-15: Admin approval previews exclude whitespace-only text records without changing published learner lesson rendering.
 * - 2026-12-14: Displays topic-specific Health or Financial disclaimers on existing and newly generated sensitive lessons.
 * - 2026-12-14: Applied the lesson category theme to the reader header surface and progress accents.
 * - 2026-12-12: Prisma relation renamed from book to source (table Source); the lesson reader reads lesson.source.author.
 * - 2026-12-12: The AI-generated disclaimer now shows for every lesson, even when no source row exists
 *   (seeded lessons); the "Lesson ideas from" name shows only when a source is stored.
 * - 2026-12-12: Reworded the note shown under "Lesson ideas from" for lessons with
 *   sourceBasis "general" to say the content may come from the AI model's general
 *   knowledge and/or other supplied or related resources.
 * - 2026-12-12: The note now shows for every lesson, not only sourceBasis "general".
 * - 2026-12-12: Reworded the lesson note to: AI-generated from general knowledge of the title,
 *   which may incorporate supplied materials; details may be incomplete or inaccurate.
 * - 2026-12-12: The source name uses sourceDisplayName, so the type prefix is dropped and the book's author is shown.
 * - 2026-12-13: Added the optional showLessonId prop, which shows the lesson ID pill for admins only.
 */

import { useState, type CSSProperties, type ReactNode } from "react";
import { BookOpen, CheckCircle2, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";
import LearnMore from "@/components/LearnMore";
import LessonRichText from "@/components/LessonRichText";
import LessonCoverHeader from "@/components/LessonCoverHeader";
import { coverColorHex, parseCoverPreset } from "@/lib/lesson-cover";
import LessonPanelView from "@/components/LessonPanelView";
import LessonSlideDeck from "@/components/LessonSlideDeck";
import type { LessonSlideItem } from "@/lib/pptx-export";
import { DEEP_DIVE_CONTENT_TYPE, type DeepDive, parseDeepDiveContent } from "@/lib/deep-dives";
import {
  builtinIllustration,
  colorHex,
  isSafeHeaderSvg,
  isSafeSvg,
  lessonSupportingDiagram,
  svgDataUrl,
  svgRelevanceScore,
} from "@/lib/presentation";
import { sourceDisplayName } from "@/lib/source-display";
import {
  GENERAL_DISCLAIMER,
} from "@/lib/content-disclaimers";

export interface ReaderLesson {
  id: string;
  title: string;
  description?: string | null;
  category?: { name: string; color?: string | null } | null;
  estimatedMinutes?: number | null;
  sourceBasis?: string | null;
  coverImageUrl?: string | null;
  contents?: Array<{ id: string; type: string; content: string; order?: number }>;
  /** Book record for this lesson; its author is shown with the source name. */
  source?: { author?: string | null } | null;
}

interface QuizQuestion {
  id: string;
  question: string;
  options: string[];
  correctAnswer: number;
}

interface LessonReaderProps {
  lesson: ReaderLesson;
  /** Extra controls shown under the hero text (for example save or edit buttons). */
  heroFooter?: ReactNode;
  /** Called with the learner's answers when a quiz is submitted. Omit to keep results local. */
  onQuizSubmit?: (answers: Record<string, number>) => Promise<void>;
  /** When true, shows the internal lesson ID as a pill. Pass it only for admin viewers. */
  showLessonId?: boolean;
  /** Hide fallback built-in art in admin approval previews; do not hide real saved headers or content visuals. */
  hideMissingHeader?: boolean;
}

/** The learner's reading view of a lesson. Admins preview with the same component so they see what learners see. */
export default function LessonReader({ lesson, heroFooter, onQuizSubmit, showLessonId = false, hideMissingHeader = false }: LessonReaderProps) {
  const [activeTab, setActiveTab] = useState("content");
  const [quizAnswers, setQuizAnswers] = useState<Record<string, number>>({});
  const [quizResult, setQuizResult] = useState<{ correct: number; total: number } | null>(null);
  const [quizSaveError, setQuizSaveError] = useState("");

  const contents = lesson.contents ?? [];
  const questions: QuizQuestion[] = contents
    .filter((c) => c.type === "quiz")
    .map((c) => {
      try {
        const parsed = JSON.parse(c.content);
        return {
          id: c.id,
          question: parsed.question,
          options: parsed.options,
          correctAnswer: parsed.correctAnswer,
        };
      } catch {
        return null;
      }
    })
    .filter(Boolean) as QuizQuestion[];
  const takeawaysContent = contents.find((item) => item.type === "takeaways");
  let keyTakeaways: string[] = [];
  if (takeawaysContent) {
    try {
      const parsed: unknown = JSON.parse(takeawaysContent.content);
      if (Array.isArray(parsed)) keyTakeaways = parsed.filter((item): item is string => typeof item === "string");
    } catch { keyTakeaways = []; }
  }
  const applicationContent = contents.find((item) => item.type === "application");
  let application: string[] = [];
  let useCases: string[] = [];
  if (applicationContent) {
    try {
      const parsed = JSON.parse(applicationContent.content) as { application?: unknown; useCases?: unknown };
      if (Array.isArray(parsed.application)) application = parsed.application.filter((item): item is string => typeof item === "string" && item.trim().length > 0);
      if (Array.isArray(parsed.useCases)) useCases = parsed.useCases.filter((item): item is string => typeof item === "string" && item.trim().length > 0);
    } catch { application = []; useCases = []; }
  }

  const handleQuizSubmit = async () => {
    let correct = 0;
    questions.forEach((q) => {
      if (quizAnswers[q.id] === q.correctAnswer) correct += 1;
    });
    setQuizResult({ correct, total: questions.length });
    setQuizSaveError("");
    if (!onQuizSubmit) return;
    try {
      await onQuizSubmit(quizAnswers);
    } catch (error) {
      setQuizSaveError(error instanceof Error ? error.message : "Could not save your quiz result");
    }
  };

  const categoryName = lesson.category?.name || "General";
  const coverPreset = parseCoverPreset(lesson.coverImageUrl);
  const heroColor = coverPreset && coverPreset.color !== "auto" ? coverColorHex(coverPreset.color) : colorHex(lesson.category?.color);
  const savedDisclaimerFirst = contents
    .filter((item) => item.type === "text")
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))[0]?.content
    ?.trim();
  const savedDisclaimerOffset = /^\*\*(Health|Financial|Legal|Emergency and Safety|Educational) Disclaimer\*\*/i.test(savedDisclaimerFirst ?? "") ? 1 : 0;
  const slidesContent = contents.find((c) => c.type === "slides")?.content;
  let deckSlides: LessonSlideItem[] = [];
  if (slidesContent) {
    try {
      const parsed = JSON.parse(slidesContent);
      if (Array.isArray(parsed)) {
        deckSlides = parsed.filter(
          (s): s is LessonSlideItem =>
            Boolean(s && typeof s === "object" && typeof s.title === "string" && Array.isArray(s.bulletPoints)),
        );
      }
    } catch { /* ignore invalid slides JSON */ }
  }

  const contentItems = contents
    .filter((c) => c.type !== "quiz" && c.type !== "visual" && c.type !== "source" && c.type !== "takeaways" && c.type !== "application" && c.type !== "header" && c.type !== "course_group" && c.type !== "slides" && c.type !== DEEP_DIVE_CONTENT_TYPE)
    .filter((item) => !hideMissingHeader || item.type !== "text" || item.content.trim().length > 0)
    .filter((item) => item.type !== "illustration" || Boolean(lessonSupportingDiagram([item.content], lesson.category?.color)))
    .filter((item) => item.type !== "text" || !/^\*\*(Health|Financial|Legal|Emergency and Safety|Educational) Disclaimer\*\*/i.test(item.content.trim()));
  const deepDivesByParagraph = new Map<number, DeepDive[]>();
  for (const row of contents) {
    if (row.type !== DEEP_DIVE_CONTENT_TYPE) continue;
    const dive = parseDeepDiveContent(row.content);
    if (!dive) continue;
    const teachingParagraphIndex = dive.paragraphIndex - savedDisclaimerOffset;
    deepDivesByParagraph.set(teachingParagraphIndex, [...(deepDivesByParagraph.get(teachingParagraphIndex) ?? []), dive]);
  }
  const paragraphItems = contentItems.filter((item) => item.type === "text");
  const paragraphIndexById = new Map(paragraphItems.map((item, index) => [item.id, index]));
  const source = contents.find((c) => c.type === "source")?.content;
  const displayedTopicDisclaimer = GENERAL_DISCLAIMER;
  const sourceName = sourceDisplayName(source, lesson.source?.author);
  const savedHeroArt = contents.find((item) => item.type === "header" && isSafeHeaderSvg(item.content))?.content;
  const heroArt = lesson.coverImageUrl || savedHeroArt || !hideMissingHeader;
  const generatedVisualMatch = contents
    .filter((item) => item.type === "visual" && isSafeSvg(item.content))
    .flatMap((visual) => contentItems.filter((item) => item.type === "text").map((paragraph) => ({
      visual,
      paragraph,
      score: svgRelevanceScore(visual.content, paragraph.content),
    })))
    .filter((match) => match.score > 0)
    .sort((a, b) => b.score - a.score)[0];
  const generatedVisual = generatedVisualMatch?.visual;
  const generatedVisualAnchorId = generatedVisualMatch?.paragraph.id;
  const inlineDiagramMatch = generatedVisual ? undefined : contentItems
    .filter((item) => item.type === "text")
    .map((item) => ({ itemId: item.id, svg: lessonSupportingDiagram([item.content], lesson.category?.color) }))
    .find((item) => item.svg);

  return (
    <>
      {/* Lesson header */}
      <div
        className="mb-8 overflow-hidden rounded-3xl shadow-md ring-1 ring-black/5 dark:bg-slate-800 dark:ring-white/10"
        style={{ background: `linear-gradient(145deg, ${heroColor}38, ${heroColor}18)`, border: `1px solid ${heroColor}55` }}
      >
        <div className="h-2 shrink-0" style={{ backgroundColor: heroColor }} aria-hidden="true" />
        {heroArt && (
          <div className="relative h-36 w-full overflow-hidden sm:h-44">
            <span className="pointer-events-none absolute left-5 top-5 z-10 rounded-full border border-white/60 bg-white/80 px-3 py-1 text-sm font-extrabold uppercase tracking-[.16em] text-slate-700 shadow-sm backdrop-blur dark:border-white/10 dark:bg-slate-950/55 dark:text-slate-100">
              Visual guide
            </span>
            <LessonCoverHeader
              title={lesson.title}
              categoryName={lesson.category?.name ?? "General"}
              categoryColor={lesson.category?.color ?? null}
              coverImageUrl={lesson.coverImageUrl}
              visualSvg={savedHeroArt}
            />
          </div>
        )}
        <div className="p-6 sm:p-8">
          {showLessonId && (
            <p className="mb-4 flex flex-wrap items-center gap-2 text-xs font-semibold uppercase tracking-[.12em] text-slate-500 dark:text-slate-400">
              Admin · Lesson ID
              <code className="select-all rounded bg-slate-100 px-2 py-0.5 font-mono normal-case tracking-normal text-slate-700 dark:bg-white/5 dark:text-slate-300">{lesson.id}</code>
            </p>
          )}
          <div className="flex flex-wrap items-center gap-2 mb-3">
            <span
              className="inline-flex items-center rounded-full px-3 py-1 text-sm font-bold text-white shadow-sm"
              style={{ backgroundColor: heroColor }}
            >
              {categoryName}
            </span>
          </div>
          <h1 className="text-3xl font-extrabold text-slate-900 dark:text-white mb-2 tracking-tight">
            {lesson.title}
          </h1>
          {lesson.description && (
            <p className="text-slate-600 dark:text-slate-300 text-lg">{lesson.description}</p>
          )}
          {/* The AI disclaimer shows for every lesson; the source name only when the lesson has a source row (older seeded lessons do not). */}
          <div className="mt-5 border-t border-slate-100 pt-3 dark:border-white/10" title={sourceName ? `Lesson ideas from ${sourceName}` : undefined}>
            <div className="flex min-w-0 items-start gap-2">
              <BookOpen className="mt-0.5 h-3.5 w-3.5 shrink-0 text-teal-700 dark:text-teal-300" />
              <div className="min-w-0">
                {sourceName && (
                  <>
                    <span className="block text-sm font-extrabold uppercase tracking-[.14em] text-slate-700 dark:text-slate-400">Lesson ideas from</span>
                    <span className="mt-0.5 block break-words text-sm font-medium leading-5 text-slate-600 dark:text-slate-300">{sourceName}</span>
                  </>
                )}
                <span className="mt-1 block text-xs leading-5 text-amber-700 dark:text-amber-300">Learning materials may be uploaded by tutors or generated using AI, based on tutor-provided materials, publicly available sources or the AI model&apos;s knowledge. Materials may contain errors or omissions and are not guaranteed to be accurate or complete. Users should independently verify important information against reliable sources.</span>
              </div>
            </div>
          </div>
          {heroFooter && (
            <div className="mt-5 flex flex-col gap-3 border-t border-slate-100 pt-4 dark:border-white/10 sm:flex-row sm:items-center sm:justify-between">
              {heroFooter}
            </div>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 mb-6 border-b border-slate-200 dark:border-white/10">
        <button
          onClick={() => setActiveTab("content")}
          className={cn(
            "px-4 py-3 text-sm font-medium transition-colors border-b-2",
            activeTab === "content"
              ? "border-indigo-600 text-indigo-600 bg-indigo-50 dark:border-indigo-300 dark:text-indigo-200 dark:bg-indigo-300/10"
              : "text-slate-700 hover:text-slate-700 hover:bg-slate-50 dark:text-slate-400 dark:hover:text-slate-200 dark:hover:bg-white/5"
          )}
        >
          Content
        </button>
        {(application.length > 0 || useCases.length > 0) && (
          <button
            onClick={() => setActiveTab("application")}
            className={cn(
              "px-4 py-3 text-sm font-medium transition-colors border-b-2",
              activeTab === "application"
                ? "border-sky-600 text-sky-800 bg-sky-100 dark:border-sky-300 dark:text-sky-200 dark:bg-sky-300/10"
                : "text-slate-700 hover:text-slate-700 hover:bg-slate-50 dark:text-slate-400 dark:hover:text-slate-200 dark:hover:bg-white/5"
            )}
          >
            Application
          </button>
        )}
        {keyTakeaways.length > 0 && (
          <button
            onClick={() => setActiveTab("highlights")}
            className={cn(
              "px-4 py-3 text-sm font-medium transition-colors border-b-2",
              activeTab === "highlights"
                ? "border-amber-600 text-amber-900 bg-amber-200 dark:border-amber-300 dark:text-amber-200 dark:bg-amber-300/10"
                : "text-slate-700 hover:text-slate-700 hover:bg-slate-50 dark:text-slate-400 dark:hover:text-slate-200 dark:hover:bg-white/5"
            )}
          >
            Highlights
          </button>
        )}
        {questions.length > 0 && (
          <button
            onClick={() => setActiveTab("quiz")}
            className={cn(
              "px-4 py-3 text-sm font-medium transition-colors border-b-2",
              activeTab === "quiz"
                ? "border-indigo-600 text-indigo-600 bg-indigo-50"
                : "text-slate-700 hover:text-slate-700 hover:bg-slate-50 dark:text-slate-400 dark:hover:text-slate-200 dark:hover:bg-white/5"
            )}
          >
            Quiz
          </button>
        )}
      </div>

      {/* Content tab */}
      {activeTab === "content" && (
        <div className="space-y-6">
          <details className="rounded-xl border border-amber-400 bg-amber-100 px-4 py-3 text-sm text-amber-950 dark:border-amber-300/20 dark:bg-amber-300/10 dark:text-amber-100" role="note">
            <summary className="cursor-pointer font-bold">Educational disclaimer — general information only</summary>
            <div className="mt-3 whitespace-pre-line border-t border-amber-300/60 pt-3 leading-relaxed dark:border-amber-100/15">
              {displayedTopicDisclaimer.replace(/^\*\*Educational Disclaimer\*\*\s*/i, "").replace(/\*\*([^*]+)\*\*/g, "$1")}
            </div>
          </details>
          {deckSlides.length > 0 && (
            <LessonSlideDeck lessonTitle={lesson.title} slides={deckSlides} />
          )}
          {contentItems.map((item) => {
            const inlineDiagram = item.id === inlineDiagramMatch?.itemId ? inlineDiagramMatch.svg : null;
            return (
              <div key={item.id} className="rounded-2xl bg-emerald-200 shadow-sm border border-emerald-400 p-6 md:p-8 dark:bg-slate-800 dark:border-white/10">
                {item.type === "panel" && (
                  <LessonPanelView rawContent={item.content} fallbackId={item.id} />
                )}
                {item.type === "text" && (
                  <>
                    <LessonRichText content={hideMissingHeader ? item.content.trim() : item.content} />
                    <LearnMore items={deepDivesByParagraph.get(paragraphIndexById.get(item.id) ?? -1) ?? []} />

                    {(inlineDiagram || (generatedVisual && item.id === generatedVisualAnchorId)) && (
                      <figure className="mt-6 border-t border-slate-100 pt-5 dark:border-white/10">
                        <img
                          src={svgDataUrl(generatedVisual && item.id === generatedVisualAnchorId ? generatedVisual.content : inlineDiagram!)}
                          alt={`Visual explanation for ${lesson.title}`}
                          className="mx-auto h-auto w-full max-w-md"
                        />
                        <figcaption className="mt-2 text-center text-sm font-medium text-slate-700 dark:text-slate-400">{generatedVisual && item.id === generatedVisualAnchorId ? "Illustration for this lesson" : "Visual explanation"}</figcaption>
                      </figure>
                    )}
                  </>
                )}
                {item.type === "illustration" && (
                  <div className="flex flex-col items-center gap-4">
                    <img
                      src={svgDataUrl(lessonSupportingDiagram([item.content], lesson.category?.color)!)}
                      alt={`Illustration supporting ${lesson.title}: ${item.content}`}
                      className="mx-auto h-auto w-full max-w-md"
                    />
                    <p className="text-center text-slate-700 dark:text-slate-400 italic">{item.content}</p>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {activeTab === "application" && (application.length > 0 || useCases.length > 0) && (
        <section className="space-y-5" aria-label="How to apply this lesson">
          {application.length > 0 && (
            <div className="rounded-2xl border border-sky-400 bg-sky-100 p-5 dark:border-sky-300/15 dark:bg-sky-300/[0.08] sm:p-7">
              <p className="text-sm font-extrabold uppercase tracking-[.15em] text-sky-900 dark:text-sky-200">How to apply it today</p>
              <h2 className="mt-1 text-2xl font-black text-slate-900 dark:text-white">Practical steps</h2>
              <ol className="mt-5 space-y-3">
                {application.map((item, index) => (
                  <li key={`${index}-${item}`} className="flex gap-3 rounded-xl border border-sky-200 bg-white p-4 text-base font-medium leading-7 text-slate-900 dark:border-white/10 dark:bg-white/[0.04] dark:font-normal dark:text-slate-200">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-sky-300 text-sm font-black text-sky-950 dark:bg-sky-300/20 dark:text-sky-100">{index + 1}</span>
                    <span>{item}</span>
                  </li>
                ))}
              </ol>
            </div>
          )}
          {useCases.length > 0 && (
            <div className="rounded-2xl border border-teal-400 bg-teal-100 p-5 dark:border-teal-300/15 dark:bg-teal-300/[0.08] sm:p-7">
              <p className="text-sm font-extrabold uppercase tracking-[.15em] text-teal-900 dark:text-teal-200">Where it applies</p>
              <h2 className="mt-1 text-2xl font-black text-slate-900 dark:text-white">Use cases</h2>
              <ul className="mt-5 space-y-3">
                {useCases.map((item, index) => (
                  <li key={`${index}-${item}`} className="rounded-xl border border-teal-200 bg-white p-4 text-base font-medium leading-7 text-slate-900 dark:border-white/10 dark:bg-white/[0.04] dark:font-normal dark:text-slate-200">{item}</li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}

      {activeTab === "highlights" && keyTakeaways.length > 0 && (
        <section className="space-y-4" aria-label="Key lesson highlights">
          <div className="rounded-2xl border border-amber-400 bg-gradient-to-br from-amber-100 to-white p-5 dark:border-amber-300/15 dark:from-amber-300/[0.08] dark:to-slate-800 sm:p-7">
            <p className="text-sm font-extrabold uppercase tracking-[.15em] text-amber-900 dark:text-amber-200">Keep these in mind</p>
            <h2 className="mt-1 text-2xl font-black text-slate-900 dark:text-white">Key takeaways</h2>
            <ul className="mt-5 space-y-3">
              {keyTakeaways.map((takeaway, index) => (
                <li key={`${index}-${takeaway}`} className="flex gap-3 rounded-xl border border-amber-200 bg-white p-4 text-base font-medium leading-7 text-slate-900 dark:border-white/10 dark:bg-white/[0.04] dark:font-normal dark:text-slate-200">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-amber-300 text-sm font-black text-amber-950 dark:bg-amber-300/20 dark:text-amber-100">{index + 1}</span>
                  <span>{takeaway}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}

      {/* Quiz tab */}
      {activeTab === "quiz" && questions.length > 0 && (
        <div className="space-y-4">
          {questions.map((q) => (
            <div key={q.id} className="bg-violet-200 rounded-2xl shadow-sm border border-violet-400 p-6 dark:bg-slate-800 dark:border-white/10">
              <p className="text-lg font-bold text-slate-900 mb-4 dark:text-slate-100">{q.question}</p>
              <div className="space-y-2">
                {q.options.map((opt, i) => (
                  <button
                    key={i}
                    onClick={() => setQuizAnswers({ ...quizAnswers, [q.id]: i })}
                    className={cn(
                      "w-full text-left px-4 py-3.5 rounded-xl border transition-all text-base",
                      quizAnswers[q.id] === i
                        ? "border-indigo-600 bg-indigo-200 text-indigo-900 font-semibold dark:border-indigo-300 dark:bg-indigo-300/10 dark:text-indigo-200"
                        : "border-violet-200 bg-white font-medium text-slate-900 hover:border-violet-400 hover:bg-violet-50 dark:border-white/10 dark:bg-transparent dark:font-normal dark:text-slate-300 dark:hover:border-white/20 dark:hover:bg-white/5"
                    )}
                  >
                    {opt}
                  </button>
                ))}
              </div>
            </div>
          ))}
          <div className="pt-4">
            <button
              onClick={handleQuizSubmit}
              disabled={Object.keys(quizAnswers).length !== questions.length}
              className="w-full flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-indigo-600 text-white font-semibold hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed transition"
            >
              <CheckCircle2 className="h-4 w-4" /> Submit Quiz
            </button>
          </div>
        </div>
      )}

      {quizResult && (
        <div className="mt-6 bg-amber-200 rounded-2xl shadow-sm border border-amber-400 p-6 text-center dark:bg-slate-800 dark:border-white/10">
          <div className={`mb-4 h-12 w-12 rounded-full flex items-center justify-center mx-auto ${
            quizResult.correct === quizResult.total
              ? "bg-green-100 text-green-600"
              : "bg-amber-200 text-amber-600 dark:bg-amber-100"
          }`}>
            {quizResult.correct === quizResult.total ? (
              <CheckCircle2 className="h-6 w-6" />
            ) : (
              <Sparkles className="h-6 w-6" />
            )}
          </div>
          <h2 className="text-xl font-bold text-slate-900 mb-2 dark:text-white">
            {quizResult.correct === quizResult.total
              ? "Perfect score!"
              : "Great effort!"}
          </h2>
          <p className="text-slate-600 dark:text-slate-300">
            {quizResult.correct} of {quizResult.total} correct
          </p>
          {quizSaveError && <p className="mt-3 text-sm font-medium text-red-700 dark:text-red-300" role="alert">{quizSaveError}</p>}
        </div>
      )}
    </>
  );
}
