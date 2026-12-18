"use client";

/*
 * Change history
 * - 2026-12-14: The lesson preview in the review queue follows the reader: header art at the top, visuals under their matching paragraph, illustrations in saved order, and no stored disclaimer.
 * - 2026-12-12: The duplicate-book answer sent to the server is renamed from bookChoice to sourceChoice.
 * - 2026-12-12: Prisma relation renamed from book to source (table Source); lesson.source is read for the author.
 * - 2026-12-12: Added an optional "Author(s)" input for Book sources. The author is sent as its
 *   own field; the server normalizes it (A,B) and builds "Title by A,B".
 * - 2026-12-12: Moved the Author(s) input into the title row for Book sources, with a multi-author example.
 * - 2026-12-12: Source names in the review queue show without the type prefix.
 * - 2026-12-12: Review queue lessons show the book's author from the lesson's linked Book row.
 * - 2026-12-12: Source labels on the request, job, and learner draft views show without the type prefix.
 * - 2026-12-12: A book whose title matches an existing book by other authors asks the admin whether to use that
 *   book or create a separate one (SIMILAR_BOOK_FOUND), then resends with bookChoice.
 * - 2026-12-13: Each lesson in the draft review shows its confidence rating (high, medium, low) next to its duration and source.
 */

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, BookOpen, CheckCircle2, Clock3, Eye, LoaderCircle, Plus, Sparkles, Trash2, Users, X } from "lucide-react";
import ThemeToggle from "@/components/ThemeToggle";
import { DraftLessonEditDialog, DraftLessonPreviewDialog, LessonViewDialog } from "@/components/admin/LessonReviewDialogs";
import ActiveModelNote from "@/components/admin/ActiveModelNote";
import { builtinIllustration, isSafeHeaderSvg, isSafeSvg, lessonSupportingDiagram, svgDataUrl, svgRelevanceScore } from "@/lib/presentation";
import { isDisclaimerParagraph } from "@/lib/content-disclaimers";
import { confirmGenerationCredits } from "@/lib/generation-credits";
import { sourceDisplayName } from "@/lib/source-display";

const GENERATION_JOB_KEY = "mindvault.generation.job";
const JSON_HEADERS = { "Content-Type": "application/json" };
const STEP_LABELS: Record<string, string> = {
  draft: "Drafting lessons with the 1st model",
  lessons: "Writing each lesson with the 1st model",
  complete: "Checking the lesson count",
  review: "Reviewing lessons with the 2nd model",
  review_fix: "Fixing review gaps with the second model",
  plans: "Planning each lesson's illustration",
  visuals: "Generating content illustrations",
  headers: "Generating the shared card header",
  save: "Saving lessons to the review queue",
};
const STOPPED_MESSAGE = "The connection to the server stopped before this step finished. Your progress is saved. Resume it from Unfinished generations below.";

type GenerationJobState = { jobId: string; status: "RUNNING" | "DONE" | "FAILED"; step: string; retrying: boolean; lessonProgress: { done: number; total: number } | null; error: string | null; warnings: string[]; result: Record<string, unknown> | null };
type UnfinishedJob = { jobId: string; step: string; createdAt: string; updatedAt: string; sources: string };

class GenerationStoppedError extends Error {}

// Hosting platforms answer with a plain-text page when they stop a function for running too long, so retry before giving up.
async function callGenerationApi(url: string, init?: RequestInit): Promise<GenerationJobState> {
  for (let attempt = 1; ; attempt++) {
    const response = await fetch(url, init);
    const text = await response.text();
    let data: GenerationJobState & { error?: string; code?: string; candidates?: SimilarBookCandidate[] };
    try {
      data = JSON.parse(text);
    } catch {
      if (attempt < 3) {
        await new Promise((resolve) => setTimeout(resolve, 2000));
        continue;
      }
      throw new GenerationStoppedError(STOPPED_MESSAGE);
    }
    if (!response.ok) {
      const error = new Error(data.error || "Generation failed") as Error & { code?: string; candidates?: SimilarBookCandidate[] };
      error.code = data.code;
      error.candidates = data.candidates;
      throw error;
    }
    return data;
  }
}

const SOURCES_ALREADY_PROCESSED = "SOURCES_ALREADY_PROCESSED";
const SIMILAR_BOOK_FOUND = "SIMILAR_BOOK_FOUND";
type SimilarBookCandidate = { id: string; title: string; author: string | null };

function advanceGenerationJob(jobId: string) {
  return callGenerationApi("/api/generate/book", { method: "POST", headers: JSON_HEADERS, body: JSON.stringify({ jobId }) });
}

// The server runs one stage per request, so loop here until the job finishes.
async function driveGenerationJob(first: GenerationJobState, onStep: (label: string) => void): Promise<Record<string, unknown>> {
  sessionStorage.setItem(GENERATION_JOB_KEY, first.jobId);
  let state = first;
  while (state.status === "RUNNING") {
    const label = STEP_LABELS[state.step] ?? "Generating course";
    // The shared header is a single image, so a lesson counter would be misleading.
    const counted = state.lessonProgress && state.step !== "headers" ? `${label} (${Math.min(state.lessonProgress.done + 1, state.lessonProgress.total)} of ${state.lessonProgress.total} lessons)` : label;
    onStep(state.retrying ? `${counted} (retrying)` : counted);
    state = await advanceGenerationJob(state.jobId);
  }
  sessionStorage.removeItem(GENERATION_JOB_KEY);
  if (state.status === "FAILED") throw new Error(state.error || "Generation failed");
  return state.result ?? {};
}

type LessonContent = { id: string; type: string; content: string; order: number };
type PendingLesson = {
  id: string;
  title: string;
  description: string | null;
  estimatedMinutes: number;
  category: { id: string; name: string; color: string };
  contents: LessonContent[];
  source?: { author: string | null } | null;
};
type ReviewCategory = { id: string; name: string };
type LearnerDraftLesson = { title: string; description?: string; source: string; estimatedMinutes?: number; paragraphs: string[]; keyTakeaways: string[]; quiz: { question: string; options: string[]; correctAnswer: number }[]; svg: string | null; confidence?: "high" | "medium" | "low" | null };
type LearnerSubmission = { id: string; categoryName: string; sourceSummary: string; lessonCount: number; createdAt: string; user: { name: string | null; email: string }; request?: { sources?: { type: string; reference: string; content?: string }[]; learningGoal?: string; lessonCount?: number } | null; draft: { category: { name: string }; lessons: LearnerDraftLesson[]; headerSvg?: string | null } | null };
type SourceType = "book" | "website" | "article" | "idea";
type GenerationSource = { id: string; type: SourceType; reference: string; content: string; author?: string };

function newSource(): GenerationSource {
  return { id: `${Date.now()}-${Math.random().toString(36).slice(2)}`, type: "book", reference: "", content: "", author: "" };
}

const DRAFT_STORAGE_KEY = "mindvault.generation.draft";

type SubmissionLessonCardProps = {
  submissionId: string;
  lesson: LearnerDraftLesson;
  index: number;
  busy: boolean;
  onView: () => void;
  onReview: (submissionId: string, index: number, title: string, action: "approveLesson" | "rejectLesson", categoryId?: string) => void;
  categoryId?: string;
};

function SubmissionLessonCard({ submissionId, lesson, index, busy, onView, onReview, categoryId }: SubmissionLessonCardProps) {
  return <article className="rounded-2xl border border-teal-400 bg-teal-200 p-4 dark:border-teal-300/20 dark:bg-teal-300/10">
    <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
      {lesson.svg && isSafeSvg(lesson.svg) && <img src={svgDataUrl(lesson.svg)} alt={`Visual guide for ${lesson.title}`} className="max-h-36 w-full rounded-xl bg-slate-50 object-contain p-2 dark:bg-white/[0.04] sm:w-56" />}
      <div><h4 className="font-bold text-gray-900 dark:text-white">{index + 1}. {lesson.title}</h4>{lesson.description && <p className="mt-1 text-sm text-gray-900 dark:text-white">{lesson.description}</p>}<p className="mt-1 text-sm text-gray-900 dark:text-slate-300">{lesson.estimatedMinutes ?? 3} min · {sourceDisplayName(lesson.source)}</p>{lesson.confidence && <p className={`mt-1 text-sm font-semibold ${lesson.confidence === "low" ? "text-amber-800 dark:text-amber-300" : "text-gray-900 dark:text-slate-300"}`}>Confidence: {lesson.confidence}{lesson.confidence === "low" ? " (mostly general knowledge; check before approving)" : ""}</p>}</div>
    </div>
    <div className="mt-3 space-y-2">{lesson.paragraphs.map((paragraph, paragraphIndex) =>     <p key={paragraphIndex} className="text-sm leading-6 text-gray-900 dark:text-white">{paragraph}</p>)}</div>
        {lesson.keyTakeaways?.length > 0 && <div className="mt-3 rounded-xl bg-amber-200 p-3 dark:bg-amber-300/10"><p className="text-sm font-bold uppercase tracking-wide text-amber-900 dark:text-amber-200">Highlights</p><ul className="mt-1 list-inside list-disc text-sm text-gray-900 dark:text-white">{lesson.keyTakeaways.map((item, takeawayIndex) => <li key={takeawayIndex}>{item}</li>)}</ul></div>}
    {lesson.quiz?.map((quiz, quizIndex) => <div key={quizIndex} className="mt-3 rounded-xl bg-violet-200 p-3 dark:bg-violet-300/10"><p className="text-sm font-bold uppercase tracking-wide text-violet-900 dark:text-violet-200">Quiz · answer {String.fromCharCode(65 + quiz.correctAnswer)}</p><p className="mt-1 text-sm font-semibold text-gray-900 dark:text-white">{quiz.question}</p><ul className="mt-1 list-inside list-disc text-sm text-gray-900 dark:text-white">{quiz.options.map((option, optionIndex) => <li key={optionIndex}>{option}</li>)}</ul></div>)}
    <div className="mt-4 flex justify-end gap-2 border-t border-gray-200 pt-4 dark:border-white/10">
      <button type="button" onClick={onView} disabled={busy} className="inline-flex items-center gap-1.5 rounded-xl border border-teal-400 bg-teal-100 px-3 py-2 text-sm font-bold text-teal-900 hover:bg-teal-200 disabled:opacity-50 dark:border-teal-300/20 dark:bg-teal-300/10 dark:text-teal-300 dark:hover:bg-teal-300/20"><Eye className="h-4 w-4" />View</button>
      <button type="button" onClick={() => onReview(submissionId, index, lesson.title, "rejectLesson")} disabled={busy} className="rounded-xl border border-red-200 px-3 py-2 text-sm font-bold text-red-900 hover:bg-red-50 disabled:opacity-50 dark:border-red-300/20 dark:text-red-300 dark:hover:bg-red-300/10">{busy ? "Saving…" : "Reject lesson"}</button>
      <button type="button" onClick={() => onReview(submissionId, index, lesson.title, "approveLesson", categoryId)} disabled={busy} className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-4 py-2 text-sm font-bold text-white hover:bg-emerald-800 disabled:opacity-50 dark:bg-emerald-300 dark:text-slate-950">{busy ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}{busy ? "Saving…" : "Approve"}</button>
    </div>
  </article>;
}

// Mirrors the lesson reader: the header art opens the lesson, each visual sits under its best-matching paragraph, and illustrations appear where they were saved. Stored disclaimer paragraphs and whitespace-only text rows are hidden.
function LessonPreviewContent({ title, categoryColor, contents }: { title: string; categoryColor?: string | null; contents: { id: string; type: string; content: string; order?: number | null }[] }) {
  const items = contents
    .filter((item) => item.type !== "course_group")
    .filter((item) => !(item.type === "text" && isDisclaimerParagraph(item.content)))
    .filter((item) => item.type !== "text" || item.content.trim().length > 0)
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  const headerArt = items.find((item) => item.type === "header" && isSafeHeaderSvg(item.content))?.content ?? builtinIllustration(title, categoryColor);
  const visual = items.find((item) => item.type === "visual" && isSafeSvg(item.content));
  const visualAnchorId = visual
    ? items
        .filter((item) => item.type === "text")
        .map((paragraph) => ({ id: paragraph.id, score: svgRelevanceScore(visual.content, paragraph.content) }))
        .filter((match) => match.score > 0)
        .sort((a, b) => b.score - a.score)[0]?.id
    : undefined;
  return (
    <>
      <div className="mx-auto aspect-video w-full max-w-lg overflow-hidden rounded-2xl bg-slate-950"><img src={svgDataUrl(headerArt)} alt={`Illustration for ${title}`} className="h-full w-full rounded-2xl object-fill" /></div>
      {items.map((item) => {
        if (item.type === "text") {
          return (
            <div key={item.id} className="space-y-4">
              <p className="text-sm leading-7 text-gray-900 dark:text-white">{item.content}</p>
              {visual && item.id === visualAnchorId && <img src={svgDataUrl(visual.content)} alt={`Visual explanation for ${title}`} className="mx-auto max-h-56 w-full max-w-lg object-contain" />}
            </div>
          );
        }
        if (item.type === "illustration") {
          const diagram = lessonSupportingDiagram([item.content], categoryColor);
          if (!diagram) return null;
          return (
            <figure key={item.id} className="flex flex-col items-center gap-2">
              <img src={svgDataUrl(diagram)} alt={`Illustration supporting ${title}: ${item.content}`} className="mx-auto max-h-56 w-full max-w-md object-contain" />
              <figcaption className="text-center text-sm italic text-gray-900 dark:text-slate-400">{item.content}</figcaption>
            </figure>
          );
        }
        return null;
      })}
    </>
  );
}

function formatQuiz(content: string): string {
  try {
    const quiz = JSON.parse(content) as { question?: string; options?: string[]; correctAnswer?: number };
    const options = Array.isArray(quiz.options) ? quiz.options : [];
    return [quiz.question ?? "Quiz question", ...options.map((option, index) => `${String.fromCharCode(65 + index)}. ${option}`), `Answer: ${options[quiz.correctAnswer ?? -1] ?? "Not provided"}`].join("\n");
  } catch {
    return content;
  }
}

function parseTakeaways(content?: string): string[] {
  if (!content) return [];
  try {
    const value: unknown = JSON.parse(content);
    return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
  } catch {
    return [];
  }
}

export default function GenerationPage() {
  const [sources, setSources] = useState<GenerationSource[]>([newSource()]);
  const [audience, setAudience] = useState("");
  const [learningGoal, setLearningGoal] = useState("");
  const [lessonCount, setLessonCount] = useState(10);
  const [pending, setPending] = useState<PendingLesson[]>([]);
  const [submissions, setSubmissions] = useState<LearnerSubmission[]>([]);
  const [categories, setCategories] = useState<ReviewCategory[]>([]);
  const [submissionCategoryIds, setSubmissionCategoryIds] = useState<Record<string, string>>({});
  const [pendingCategoryIds, setPendingCategoryIds] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [generationLabel, setGenerationLabel] = useState("Starting generation");
  const resumeChecked = useRef(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [editingLessonId, setEditingLessonId] = useState<string | null>(null);
  const [editingDraft, setEditingDraft] = useState<{ submissionId: string; index: number; lesson: LearnerDraftLesson; categoryId?: string; categoryName?: string; headerSvg?: string | null } | null>(null);
  const [previewingDraft, setPreviewingDraft] = useState<{ submissionId: string; index: number; lesson: LearnerDraftLesson; categoryId?: string; categoryName?: string; headerSvg?: string | null } | null>(null);
  const [message, setMessage] = useState<{ text: string; kind: "success" | "warning" | "error" } | null>(null);
  const [draftReady, setDraftReady] = useState(false);
  const [unfinished, setUnfinished] = useState<UnfinishedJob[]>([]);
  const pendingGroups = useMemo(() => {
    const groups = new Map<string, PendingLesson[]>();
    for (const lesson of pending) {
      const groupId = lesson.contents.find((item) => item.type === "course_group")?.content || `category:${lesson.category.id}`;
      groups.set(groupId, [...(groups.get(groupId) ?? []), lesson]);
    }
    return Array.from(groups, ([id, lessons]) => ({ id, lessons }));
  }, [pending]);

  async function loadPending() {
    try {
      const [response, submissionsResponse, categoriesResponse] = await Promise.all([fetch("/api/admin/review"), fetch("/api/admin/submissions", { cache: "no-store" }), fetch("/api/categories")]);
      const [data, submissionsData, categoriesData] = await Promise.all([response.json(), submissionsResponse.json(), categoriesResponse.json()]);
      if (!response.ok) throw new Error(data.error || "Could not load review queue");
      if (!submissionsResponse.ok) throw new Error(submissionsData.error || "Could not load learner submissions");
      setPending(data.lessons ?? []);
      setSubmissions(submissionsData.submissions ?? []);
      setCategories(categoriesData.categories ?? []);
    } catch (error) {
      setMessage({ text: error instanceof Error ? error.message : "Could not load review queue", kind: "error" });
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void loadPending(); void loadUnfinished(); }, []);
  useEffect(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem(DRAFT_STORAGE_KEY) ?? "null");
      if (saved && Array.isArray(saved.sources) && saved.sources.length > 0) {
        setSources(saved.sources);
        setAudience(typeof saved.audience === "string" ? saved.audience : "");
        setLearningGoal(typeof saved.learningGoal === "string" ? saved.learningGoal : "");
        setLessonCount(typeof saved.lessonCount === "number" ? saved.lessonCount : 10);
      }
    } catch {
      sessionStorage.removeItem(DRAFT_STORAGE_KEY);
    }
    setDraftReady(true);
  }, []);
  useEffect(() => {
    if (!draftReady) return;
    sessionStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify({ sources, audience, learningGoal, lessonCount }));
  }, [draftReady, sources, audience, learningGoal, lessonCount]);
  useEffect(() => {
    if (!generating) return;
    const timer = setInterval(() => setElapsed((value) => value + 1), 1000);
    return () => clearInterval(timer);
  }, [generating]);
  useEffect(() => {
    const jobId = sessionStorage.getItem(GENERATION_JOB_KEY);
    if (!jobId || resumeChecked.current) return;
    resumeChecked.current = true;
    void resumeJob(jobId);
  }, []);

  async function loadUnfinished() {
    try {
      const response = await fetch("/api/generate/book", { cache: "no-store" });
      const data = await response.json();
      if (response.ok) setUnfinished(data.jobs ?? []);
    } catch {
      // The list is a convenience; a failed refresh keeps the last known list.
    }
  }

  /** Continues a RUNNING job from the server's saved step. Used on page load and by the Resume button. */
  async function resumeJob(jobId: string) {
    setGenerating(true);
    setElapsed(0);
    setMessage(null);
    setGenerationLabel("Resuming generation");
    try {
      const state = await callGenerationApi(`/api/generate/book?jobId=${encodeURIComponent(jobId)}`);
      await showGenerationResult(await driveGenerationJob(state, setGenerationLabel));
    } catch (error) {
      if (error instanceof GenerationStoppedError) {
        setMessage({ text: error.message, kind: "warning" });
      } else {
        sessionStorage.removeItem(GENERATION_JOB_KEY);
        setMessage({ text: error instanceof Error ? error.message : "Could not resume generation", kind: "error" });
      }
    } finally {
      setGenerating(false);
      void loadUnfinished();
    }
  }

  async function discardJob(jobId: string) {
    if (!window.confirm("Discard this unfinished generation? Its saved progress will be removed and it cannot be resumed.")) return;
    try {
      const response = await fetch(`/api/generate/book?jobId=${encodeURIComponent(jobId)}`, { method: "DELETE" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not discard this generation");
      if (sessionStorage.getItem(GENERATION_JOB_KEY) === jobId) sessionStorage.removeItem(GENERATION_JOB_KEY);
      setMessage({ text: "The unfinished generation was discarded.", kind: "success" });
    } catch (error) {
      setMessage({ text: error instanceof Error ? error.message : "Could not discard this generation", kind: "error" });
    } finally {
      void loadUnfinished();
    }
  }

  async function showGenerationResult(result: Record<string, unknown>) {
    if (typeof result.submissionId === "string") {
      setMessage({ text: `“${result.courseTitle}” was generated and reviewed. Review it below before publishing.`, kind: "success" });
    } else {
      const warnings = Array.isArray(result.warnings) ? (result.warnings as string[]) : [];
      setMessage({
        text: `${result.created} lesson(s) added to the review queue${result.skipped ? `; ${result.skipped} identical lesson(s) skipped` : ""}.${result.reviewModel ? ` Reviewed by ${result.reviewModel}.` : ""}${warnings.length ? ` ${warnings.join(" ")}` : ""}`,
        kind: warnings.length ? "warning" : "success",
      });
      setSources([newSource()]);
    }
    await loadPending();
  }

  /**
   * Starts a generation job. Asks the admin when these sources were processed before (confirmRepeat), and when a book with the same title
   * but other authors already exists: OK uses the existing book, otherwise a second question creates a separate one (sourceChoice "new").
   * Cancelling the last question stops without generating.
   */
  async function startGenerationJob(body: Record<string, unknown>): Promise<GenerationJobState> {
    let confirmRepeat = false;
    let sourceChoice: string | undefined;
    for (;;) {
      try {
        return await callGenerationApi("/api/generate/book", {
          method: "POST",
          headers: JSON_HEADERS,
          body: JSON.stringify({ ...body, confirmRepeat, ...(sourceChoice ? { sourceChoice } : {}) }),
        });
      } catch (error) {
        const failure = error as Error & { code?: string; candidates?: SimilarBookCandidate[] };
        if (failure.code === SOURCES_ALREADY_PROCESSED && !confirmRepeat && window.confirm(`${failure.message}\n\nPress OK to generate different lessons on top of the earlier ones. Press Cancel to stop.`)) {
          confirmRepeat = true;
          continue;
        }
        if (failure.code === SIMILAR_BOOK_FOUND && sourceChoice === undefined && failure.candidates?.length) {
          const [existing] = failure.candidates;
          const existingName = `“${existing.title}”${existing.author ? ` by ${existing.author}` : ""}`;
          const others = failure.candidates.length > 1 ? ` (the oldest of ${failure.candidates.length} matching books)` : "";
          if (window.confirm(`A book with the same title but different authors already exists: ${existingName}${others}.\n\nPress OK to use the existing book, so its lessons share its card header. Press Cancel to create a separate book instead.`)) {
            sourceChoice = existing.id;
            continue;
          }
          if (window.confirm(`Create a separate book for “${existing.title}” with the authors entered here?\n\nPress OK to create it. Press Cancel to stop without generating.`)) {
            sourceChoice = "new";
            continue;
          }
        }
        throw error;
      }
    }
  }

  async function generate(event: React.FormEvent) {
    event.preventDefault();
    if (!(await confirmGenerationCredits(["text", "image"]))) return;
    setGenerating(true);
    setElapsed(0);
    setMessage(null);
    setGenerationLabel("Starting generation");
    try {
      const started = await startGenerationJob({ sources: sources.map(({ type, reference, content, author }) => ({ type, reference, author: type === "book" ? author ?? "" : "", content })), audience, learningGoal, lessonCount });
      await showGenerationResult(await driveGenerationJob(started, setGenerationLabel));
    } catch (error) {
      if (error instanceof GenerationStoppedError) {
        setMessage({ text: error.message, kind: "warning" });
      } else {
        const reason = error instanceof Error ? error.message : "Generation failed";
        setMessage({ text: `${reason} Your sources and brief are kept, so you can adjust them and try again, or use Clear form to start fresh.`, kind: "error" });
      }
    } finally {
      setGenerating(false);
      void loadUnfinished();
    }
  }

  function clearForm() {
    const hasContent = sources.some((item) => item.reference.trim() || item.content.trim()) || audience.trim() || learningGoal.trim();
    if (hasContent && !window.confirm("Clear all sources and the course brief?")) return;
    setSources([newSource()]);
    setAudience("");
    setLearningGoal("");
    setLessonCount(10);
    setMessage(null);
    sessionStorage.removeItem(DRAFT_STORAGE_KEY);
  }

  async function reviewLesson(id: string, action: "approve" | "reject", categoryId?: string, force = false) {
    if (action === "reject" && !window.confirm("Reject this draft lesson? It will be moved to the trash.")) return;
    setBusyId(id);
    setMessage(null);
    try {
      const response = await fetch(`/api/admin/review/${id}`, {
        method: action === "approve" ? "PATCH" : "DELETE",
        ...(action === "approve" ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify({ categoryId, force }) } : {}),
      });
      const data = await response.json();
      if (response.status === 409 && data.similar) {
        setBusyId(null);
        const title = pending.find((item) => item.id === id)?.title ?? "This lesson";
        if (window.confirm(`${data.error}\n\n“${title}” may duplicate existing content. Press OK to publish it anyway. Press Cancel to keep it in the review queue, then reject it if it is a duplicate.`)) {
          return reviewLesson(id, action, categoryId, true);
        }
        return;
      }
      if (!response.ok) throw new Error(data.error || `Could not ${action} lesson`);
      setPending((items) => items.filter((item) => item.id !== id));
      setMessage({ text: action === "approve" ? "Lesson approved and published." : "Draft rejected and moved to the trash.", kind: "success" });
    } catch (error) {
      setMessage({ text: error instanceof Error ? error.message : `Could not ${action} lesson`, kind: "error" });
    } finally {
      setBusyId(null);
    }
  }

  async function generateSubmission(id: string) {
    if (!(await confirmGenerationCredits(["text", "image"]))) return;
    setBusyId(`submission:${id}`);
    setMessage(null);
    try {
      const started = await startGenerationJob({ submissionId: id });
      await showGenerationResult(await driveGenerationJob(started, () => undefined));
    } catch (error) {
      if (error instanceof GenerationStoppedError) {
        setMessage({ text: error.message, kind: "warning" });
      } else {
        setMessage({ text: error instanceof Error ? error.message : "Could not generate requested course", kind: "error" });
      }
    } finally {
      setBusyId(null);
    }
  }

  async function reviewSubmissionLesson(id: string, lessonIndex: number, lessonTitle: string, action: "approveLesson" | "rejectLesson", categoryId?: string) {
    if (action === "rejectLesson" && !window.confirm(`Reject “${lessonTitle}”? This lesson will not be published.`)) return;
    setBusyId(`submission:${id}`);
    setMessage(null);
    try {
      const response = await fetch(`/api/admin/submissions/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, lessonIndex, lessonTitle, ...(categoryId ? { categoryId } : {}) }),
      });
      let data = await response.json();
      let duplicateDiscarded = false;
      if (!response.ok && data.duplicate) {
        const prompt = `${data.error || `“${lessonTitle}” is a duplicate.`}\n\nRemove this duplicate from the request without publishing it?`;
        if (!window.confirm(prompt)) {
          setMessage({ text: data.error || "This lesson duplicates existing course content.", kind: "warning" });
          return;
        }
        const discardResponse = await fetch(`/api/admin/submissions/${id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "rejectLesson", lessonIndex, lessonTitle }),
        });
        data = await discardResponse.json();
        if (!discardResponse.ok) throw new Error(data.error || "Could not remove duplicate lesson");
        duplicateDiscarded = true;
      } else if (!response.ok) {
        throw new Error(data.error || "Could not review this lesson");
      }
      setSubmissions((items) => items.flatMap((item) => {
        if (item.id !== id) return [item];
        if (data.remaining === 0) return [];
        if (!data.draft) return [item];
        return [{ ...item, draft: data.draft }];
      }));
      setMessage({ text: duplicateDiscarded ? `Duplicate “${lessonTitle}” was removed without publishing. ${data.remaining} lesson(s) remain in this request.` : action === "approveLesson" ? `“${lessonTitle}” was published. ${data.remaining} lesson(s) remain in this request.` : `“${lessonTitle}” was rejected. ${data.remaining} lesson(s) remain in this request.`, kind: duplicateDiscarded ? "warning" : "success" });
    } catch (error) {
      setMessage({ text: error instanceof Error ? error.message : "Could not review this lesson", kind: "error" });
    } finally {
      setBusyId(null);
    }
  }

  async function reviewSubmission(id: string, action: "reject") {
    if (!window.confirm("Reject this learner course request? It will not be generated or published.")) return;
    setBusyId(`submission:${id}`);
    setMessage(null);
    try {
      const response = await fetch(`/api/admin/submissions/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || `Could not ${action} course submission`);
      setSubmissions((items) => items.filter((item) => item.id !== id));
      setMessage({ text: "Course request rejected; no lessons were published.", kind: "success" });
    } catch (error) {
      setMessage({ text: error instanceof Error ? error.message : `Could not ${action} course submission`, kind: "error" });
    } finally {
      setBusyId(null);
    }
  }

  function updateSource(id: string, updates: Partial<GenerationSource>) {
    setSources((items) => items.map((item) => item.id === id ? { ...item, ...updates } : item));
  }

  return (
    <main className="min-h-screen bg-[#f5f7f2] dark:bg-[#101a1a]">
      <header className="sticky top-0 z-20 border-b border-gray-200 bg-white/85 backdrop-blur-xl dark:border-white/10 dark:bg-[#172625]/90">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Link href="/dashboard" className="inline-flex items-center gap-2 text-sm font-semibold text-gray-900 hover:text-teal-900 dark:text-slate-300 dark:hover:text-teal-300"><ArrowLeft className="h-4 w-4" /> Dashboard</Link>
          <span className="font-bold text-gray-900 dark:text-white">Content Generation</span><ThemeToggle />
        </div>
      </header>

      {editingLessonId && <LessonViewDialog lessonId={editingLessonId} startEditing={false} hideMissingHeader onClose={() => setEditingLessonId(null)} onSaved={() => void loadPending()} />}
      {previewingDraft && <DraftLessonPreviewDialog lesson={previewingDraft.lesson} headerSvg={previewingDraft.headerSvg} onEdit={() => { const preview = previewingDraft; setPreviewingDraft(null); setEditingDraft(preview); }} onClose={() => setPreviewingDraft(null)} />}
      {editingDraft && <DraftLessonEditDialog submissionId={editingDraft.submissionId} lessonIndex={editingDraft.index} lesson={editingDraft.lesson} categoryId={editingDraft.categoryId} categoryName={editingDraft.categoryName} headerSvg={editingDraft.headerSvg} startViewing={false} onClose={() => setEditingDraft(null)} onSaved={() => void loadPending()} />}

      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
        <div className="mb-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div><p className="text-sm font-extrabold uppercase tracking-[.16em] text-teal-900 dark:text-teal-300">Create · Review · Publish</p><h1 className="mt-1 text-3xl font-black tracking-tight text-gray-900 dark:text-white">Content Generation</h1><p className="mt-2 max-w-2xl text-sm text-gray-900 dark:text-slate-300">Create courses from books, webpages, article text, or your own ideas. New lessons stay unpublished until an admin reviews and approves them.</p></div>
          <div className="flex flex-wrap items-center gap-3">
            <Link href="/admin/generation-history" className="rounded-2xl border border-teal-400 bg-teal-100 px-4 py-3 text-sm font-bold text-teal-900 hover:bg-teal-200 dark:border-teal-300/20 dark:bg-teal-300/10 dark:text-teal-300 dark:hover:bg-teal-300/20">View generation history</Link>
            <div className="rounded-2xl border border-violet-400 bg-violet-200 px-4 py-3 text-sm font-semibold text-violet-900 dark:border-violet-300/15 dark:bg-violet-300/10 dark:text-violet-200"><Sparkles className="mr-2 inline h-4 w-4" />{pending.length + submissions.length} awaiting review</div>
          </div>
        </div>

        <form onSubmit={generate} className="mb-8 rounded-3xl border border-sky-400 bg-sky-200 p-6 shadow-sm dark:border-sky-300/20 dark:bg-sky-300/10 sm:p-8">
          <h2 className="text-lg font-bold text-gray-900 dark:text-white">Generate a mini-course</h2>
          <p className="mt-1 text-sm text-gray-900 dark:text-slate-300">Combine up to five sources into one course. The generation model adds a teaching visual only when it helps explain the lesson, then a separate review model checks the course before it enters the admin approval queue.</p>
          <div className="mt-5 space-y-4">
            {sources.map((item, index) => (
              <div key={item.id} className="rounded-2xl border border-sky-400 bg-sky-300 p-4 dark:border-white/10 dark:bg-white/[0.03]">
                <div className="mb-3 flex items-center justify-between"><h3 className="text-sm font-bold text-gray-900 dark:text-white">Source {index + 1}</h3>{sources.length > 1 && <button type="button" onClick={() => setSources((items) => items.filter((sourceItem) => sourceItem.id !== item.id))} className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-sm font-semibold text-gray-900 hover:bg-red-50 hover:text-red-900 dark:text-slate-400 dark:hover:bg-red-300/10 dark:hover:text-red-200"><X className="h-3.5 w-3.5" />Remove</button>}</div>
                <div className={`grid gap-3 ${item.type === "book" ? "sm:grid-cols-[minmax(0,0.6fr)_minmax(0,1.2fr)_minmax(0,1.2fr)]" : "sm:grid-cols-[minmax(0,0.7fr)_minmax(0,1.3fr)]"}`}>
                  <select aria-label={`Source ${index + 1} type`} value={item.type} onChange={(event) => updateSource(item.id, { type: event.target.value as SourceType })} className="rounded-xl border border-gray-300 bg-white px-4 py-3 text-gray-900 outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 dark:border-white/10 dark:bg-slate-800 dark:text-white">
                    <option value="book">Book</option><option value="website">Website URL</option><option value="article">Article text</option><option value="idea">Idea or topic</option>
                  </select>
                  <input type={item.type === "website" ? "url" : "text"} required value={item.reference} onChange={(event) => updateSource(item.id, { reference: event.target.value })} placeholder={item.type === "book" ? "e.g. The 7 Habits of Highly Effective People" : item.type === "website" ? "https://example.com/article" : item.type === "article" ? "Article title or source name" : "e.g. Building better habits"} className="min-w-0 rounded-xl border border-gray-300 bg-white px-4 py-3 text-gray-900 placeholder:text-gray-800 outline-none transition focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 dark:border-white/10 dark:bg-slate-800 dark:text-white dark:placeholder:text-slate-400" />
                  {item.type === "book" && <input type="text" value={item.author ?? ""} onChange={(event) => updateSource(item.id, { author: event.target.value })} maxLength={300} aria-label={`Source ${index + 1} author`} placeholder="Author(s), optional, e.g. Stephen Covey, Brené Brown" className="min-w-0 rounded-xl border border-gray-300 bg-white px-4 py-3 text-gray-900 placeholder:text-gray-800 outline-none transition focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 dark:border-white/10 dark:bg-slate-800 dark:text-white dark:placeholder:text-slate-400" />}
                </div>
                {(item.type === "article" || item.type === "idea" || item.type === "book") && <textarea required={item.type === "article"} value={item.content} onChange={(event) => updateSource(item.id, { content: event.target.value })} rows={4} maxLength={20000} placeholder={item.type === "article" ? "Paste the article text here (at least 200 characters)…" : item.type === "book" ? "Optional: add your notes, chapter headings, or key points to improve coverage…" : "Add context, your own notes, or the perspective you want covered…"} className="mt-3 w-full resize-y rounded-xl border border-gray-300 bg-white px-4 py-3 text-gray-900 placeholder:text-gray-800 outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 dark:border-white/10 dark:bg-slate-800 dark:text-white dark:placeholder:text-slate-400" />}
                <p className="mt-2 text-sm text-gray-900 dark:text-slate-400">{item.type === "website" ? "Fetches public HTTPS article text. If the site blocks access, add it as an Article and paste its text." : item.type === "article" ? "Paste at least 200 characters. The source name is shown on lessons." : item.type === "idea" ? "Add optional context; the idea itself is the source." : "For broader coverage, add your own notes or key points. A title alone can only produce a best-effort summary of the model’s known ideas."}</p>
              </div>
            ))}
            <button type="button" disabled={sources.length >= 5} onClick={() => setSources((items) => [...items, newSource()])} className="inline-flex items-center gap-2 rounded-xl border border-dashed border-teal-400 px-4 py-2.5 text-sm font-bold text-teal-900 transition hover:bg-teal-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-teal-300/30 dark:text-teal-200 dark:hover:bg-teal-300/10"><Plus className="h-4 w-4" />Add another source <span className="font-medium opacity-70">({sources.length}/5)</span></button>
          </div>
          <div className="mt-6 rounded-2xl border border-sky-400 bg-sky-300 p-4 dark:border-teal-300/20 dark:bg-teal-300/10">
            <h3 className="font-bold text-gray-900 dark:text-white">Course brief <span className="text-sm font-medium text-gray-900 dark:text-slate-300">optional</span></h3>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <label className="text-sm font-semibold text-gray-900 dark:text-white">Audience<input value={audience} onChange={(event) => setAudience(event.target.value)} maxLength={300} placeholder="e.g. first-time managers" className="mt-1.5 w-full rounded-xl border border-gray-300 bg-white px-3 py-2.5 text-sm font-normal text-gray-900 placeholder:text-gray-800 outline-none focus:border-teal-500 dark:border-white/10 dark:bg-slate-800 dark:text-white dark:placeholder:text-slate-400" /></label>
              <label className="text-sm font-semibold text-gray-900 dark:text-white">Number of lessons<select value={lessonCount} onChange={(event) => setLessonCount(Number(event.target.value))} className="mt-1.5 w-full rounded-xl border border-gray-300 bg-white px-3 py-2.5 text-sm font-normal text-gray-900 outline-none focus:border-teal-500 dark:border-white/10 dark:bg-slate-800 dark:text-white">{Array.from({ length: 10 }, (_, index) => index + 3).map((count) => <option key={count} value={count}>{count} lessons</option>)}</select></label>
              <label className="text-sm font-semibold text-gray-900 dark:text-white sm:col-span-2">Learning goal<textarea value={learningGoal} onChange={(event) => setLearningGoal(event.target.value)} maxLength={1000} rows={2} placeholder="What should learners understand or be able to do?" className="mt-1.5 w-full resize-y rounded-xl border border-gray-300 bg-white px-3 py-2.5 text-sm font-normal text-gray-900 placeholder:text-gray-800 outline-none focus:border-teal-500 dark:border-white/10 dark:bg-slate-800 dark:text-white dark:placeholder:text-slate-400" /></label>
            </div>
            <p className="mt-3 text-sm text-gray-900 dark:text-white">The LLM will find shared principles, note meaningful differences, and attach source labels to each lesson. Total pasted text across sources is limited to 40,000 characters.</p>
          </div>
          <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-end">
            <ActiveModelNote role="text" />
            <button type="submit" disabled={generating} className="inline-flex items-center justify-center gap-2 rounded-xl bg-teal-700 px-5 py-3 font-bold text-white shadow-sm transition hover:bg-teal-800 disabled:opacity-60 dark:bg-teal-300 dark:text-slate-950 dark:hover:bg-teal-200"><Sparkles className="h-4 w-4" />{generating ? "Generating…" : "Generate course"}</button>
            <button type="button" onClick={clearForm} disabled={generating} className="inline-flex items-center justify-center gap-2 rounded-xl border border-gray-300 bg-white px-5 py-3 font-bold text-gray-900 transition hover:bg-gray-100 disabled:opacity-60 dark:border-white/10 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-white/5"><Trash2 className="h-4 w-4" />Clear form</button>
          </div>
          {generating && <div className="mt-4" role="status" aria-live="polite"><div role="progressbar" aria-label="Course generation" aria-valuetext="Generation in progress" className="relative h-2 w-full overflow-hidden rounded-full bg-teal-200 dark:bg-teal-300/10"><div aria-hidden="true" className="progress-indeterminate rounded-full bg-teal-600 dark:bg-teal-300" /></div><p className="mt-2 flex items-center gap-2 text-sm text-gray-900 dark:text-slate-400"><LoaderCircle className="h-4 w-4 shrink-0 animate-spin text-teal-900 dark:text-teal-300" /><span>{generationLabel}… {elapsed}s elapsed. Progress is saved if you need to reload.</span></p></div>}
          {message && <p className={`mt-4 text-sm font-medium ${message.kind === "success" ? "text-emerald-900 dark:text-emerald-300" : message.kind === "warning" ? "text-amber-900 dark:text-amber-200" : "text-red-900 dark:text-red-300"}`} role="status" aria-live="polite">{message.text}</p>}
        {unfinished.length > 0 && (
          <div className="mt-6 rounded-2xl border border-amber-400 bg-amber-200 p-4 dark:border-amber-300/20 dark:bg-amber-300/10" aria-label="Unfinished generations">
            <h3 className="font-bold text-gray-900 dark:text-white">Unfinished generations</h3>
            <p className="mt-1 text-sm text-gray-900 dark:text-slate-300">These were interrupted before they finished. Resume continues from the last saved step. Discard removes them permanently.</p>
            <ul className="mt-3 space-y-2">
              {unfinished.map((job) => (
                <li key={job.jobId} className="flex flex-col gap-2 rounded-xl bg-white/70 p-3 dark:bg-white/5 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-gray-900 dark:text-white">{sourceDisplayName(job.sources) || "Sources not recorded"}</p>
                    <p className="text-xs text-gray-900 dark:text-slate-400">Stopped at: {STEP_LABELS[job.step] ?? "Generating course"} · last update {new Date(job.updatedAt).toLocaleString()}</p>
                  </div>
                  <div className="flex shrink-0 gap-2">
                    <button type="button" onClick={() => void resumeJob(job.jobId)} disabled={generating} className="rounded-xl bg-teal-700 px-3 py-2 text-sm font-bold text-white hover:bg-teal-800 disabled:opacity-60 dark:bg-teal-300 dark:text-slate-950">Resume</button>
                    <button type="button" onClick={() => void discardJob(job.jobId)} disabled={generating} className="rounded-xl border border-red-200 px-3 py-2 text-sm font-bold text-red-900 hover:bg-red-50 disabled:opacity-60 dark:border-red-300/20 dark:text-red-300 dark:hover:bg-red-300/10">Discard</button>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}
        </form>

        <section>
          <div className="mb-4 flex items-center gap-2"><BookOpen className="h-5 w-5 text-teal-900 dark:text-teal-300" /><h2 className="text-xl font-black text-gray-900 dark:text-white">Review queue</h2><span className="rounded-full bg-gray-200 px-2.5 py-0.5 text-sm font-bold text-gray-900 dark:bg-white/10 dark:text-slate-200">{pending.length}</span></div>
          {loading ? <p className="rounded-2xl bg-amber-200 p-8 text-center text-gray-900 dark:bg-amber-300/10 dark:text-white">Loading drafts…</p> : pending.length === 0 ? <div className="rounded-3xl border border-dashed border-gray-300 bg-white/60 p-10 text-center dark:border-white/15 dark:bg-white/5"><CheckCircle2 className="mx-auto h-9 w-9 text-emerald-600 dark:text-emerald-300" /><h3 className="mt-3 font-bold text-gray-900 dark:text-white">Nothing to review</h3><p className="mt-1 text-sm text-gray-900 dark:text-slate-400">Generated courses will appear here as drafts.</p></div> : <div className="space-y-5">{pendingGroups.map((group) => <div key={group.id} className="space-y-3 rounded-3xl border border-teal-400 bg-teal-200 p-4 dark:border-teal-300/20 dark:bg-teal-300/10"><div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"><div><h3 className="font-bold text-gray-900 dark:text-white">Course · {group.lessons[0].category.name}</h3><p className="text-sm text-gray-900 dark:text-slate-400">{group.lessons.length} lesson(s) · approve or reject each lesson below</p></div><label className="block min-w-0 text-sm font-semibold text-gray-900 dark:text-slate-200 sm:w-72">Course category<select aria-label={`Category for course ${group.lessons[0].category.name}`} value={pendingCategoryIds[group.id] ?? group.lessons[0].category.id} onChange={(event) => setPendingCategoryIds((values) => ({ ...values, [group.id]: event.target.value }))} className="mt-1 block w-full rounded-xl border border-gray-300 bg-white px-3 py-2 text-gray-900 dark:border-white/10 dark:bg-slate-800 dark:text-white">{categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select></label></div>{group.lessons.map((lesson) => {
            const source = lesson.contents.find((item) => item.type === "source")?.content;
            const quizzes = lesson.contents.filter((item) => item.type === "quiz");
            const takeaways = parseTakeaways(lesson.contents.find((item) => item.type === "takeaways")?.content);
            return <article key={lesson.id} className="overflow-hidden rounded-3xl border border-emerald-400 bg-emerald-200 shadow-sm dark:border-emerald-300/20 dark:bg-emerald-300/10">
              <div className="flex flex-col justify-between gap-4 p-5 sm:flex-row sm:items-start sm:p-6"><div className="min-w-0"><div className="mb-2 flex flex-wrap items-center gap-2"><span className="rounded-full px-3 py-1 text-sm font-bold text-white" style={{ backgroundColor: lesson.category.color }}>{lesson.category.name}</span><span className="inline-flex items-center gap-1 text-sm text-gray-900 dark:text-slate-400"><Clock3 className="h-3.5 w-3.5" />{lesson.estimatedMinutes} min</span>{source && <span className="text-sm text-gray-900 dark:text-slate-400">Lesson ideas from {sourceDisplayName(source, lesson.source?.author)}</span>}</div><h3 className="text-xl font-extrabold text-gray-900 dark:text-white">{lesson.title}</h3>{lesson.description && <p className="mt-2 text-sm leading-6 text-gray-900 dark:text-white">{lesson.description}</p>}<p className="mt-3 text-sm font-bold uppercase tracking-wide text-amber-900 dark:text-amber-300">Pending approval</p></div><div className="flex shrink-0 gap-2">                            <button type="button" onClick={() => setEditingLessonId(lesson.id)} disabled={busyId === lesson.id} className="inline-flex items-center gap-1.5 rounded-xl border border-teal-400 bg-teal-100 px-3 py-2.5 text-sm font-bold text-teal-900 transition hover:bg-teal-200 disabled:opacity-50 dark:border-teal-300/20 dark:bg-teal-300/10 dark:text-teal-300 dark:hover:bg-teal-300/20"><Eye className="h-4 w-4" />View</button>              <button type="button" onClick={() => reviewLesson(lesson.id, "approve", pendingCategoryIds[group.id] ?? group.lessons[0].category.id)} disabled={busyId === lesson.id} className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-emerald-800 disabled:opacity-50 dark:bg-emerald-300 dark:text-slate-950">{busyId === lesson.id ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}{busyId === lesson.id ? "Saving…" : "Approve"}</button><button type="button" onClick={() => reviewLesson(lesson.id, "reject")} disabled={busyId === lesson.id} className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 px-3 py-2.5 text-sm font-bold text-red-900 transition hover:bg-red-50 disabled:opacity-50 dark:border-red-300/20 dark:text-red-300 dark:hover:bg-red-300/10"><Trash2 className="h-4 w-4" />Reject</button></div></div>
              <details className="border-t border-gray-200 dark:border-white/10"><summary className="cursor-pointer px-5 py-3 text-sm font-semibold text-teal-900 hover:bg-teal-100/60 dark:text-teal-300 dark:hover:bg-white/5 sm:px-6">Preview lesson content</summary><div className="space-y-4 bg-white/60 p-5 dark:bg-black/10 sm:p-6"><LessonPreviewContent title={lesson.title} categoryColor={lesson.category.color} contents={lesson.contents} />{takeaways.length > 0 && <div className="rounded-2xl border border-amber-400 bg-amber-200 p-4 dark:border-amber-300/20 dark:bg-amber-300/10"><p className="text-sm font-bold uppercase tracking-wide text-amber-900 dark:text-amber-200">Key takeaways</p><ul className="mt-2 list-inside list-disc space-y-1 text-sm text-gray-900 dark:text-white">{takeaways.map((item, index) => <li key={`${index}-${item}`}>{item}</li>)}</ul></div>}{quizzes.map((item) => <div key={item.id} className="rounded-2xl border border-sky-400 bg-sky-200 p-4 dark:border-sky-300/20 dark:bg-sky-300/10"><p className="text-sm font-bold uppercase tracking-wide text-violet-900 dark:text-violet-300">Quiz preview</p><pre className="mt-2 whitespace-pre-wrap break-words font-sans text-sm text-gray-900 dark:text-white">{formatQuiz(item.content)}</pre></div>)}</div></details>
            </article>;
          })}</div>)}</div>}
        </section>

        <section className="mb-10">
          <div className="mb-4 flex items-center gap-2"><Users className="h-5 w-5 text-violet-900 dark:text-violet-300" /><h2 className="text-xl font-black text-gray-900 dark:text-white">Learner course requests</h2><span className="rounded-full bg-violet-200 px-2.5 py-0.5 text-sm font-bold text-violet-900 dark:bg-violet-300/10 dark:text-violet-200">{submissions.length}</span></div>
          {loading ? <p className="rounded-2xl bg-sky-200 p-6 text-sm text-gray-900 dark:bg-sky-300/10 dark:text-white">Loading learner submissions…</p> : submissions.length === 0 ? <div className="rounded-2xl border border-dashed border-gray-300 bg-white/60 p-6 text-sm text-gray-900 dark:border-white/15 dark:bg-white/5 dark:text-slate-300">No learner submissions are waiting for review.</div> : <div className="space-y-4">{submissions.map((submission) => <article key={submission.id} className="overflow-hidden rounded-3xl border border-violet-400 bg-violet-200 shadow-sm dark:border-violet-300/20 dark:bg-violet-300/10">
            <div className="flex flex-col justify-between gap-4 p-5 sm:flex-row sm:items-start sm:p-6"><div className="min-w-0"><div className="mb-2 flex flex-wrap items-center gap-2"><span className="rounded-full bg-violet-200 px-3 py-1 text-sm font-bold text-violet-900 dark:bg-violet-300/15 dark:text-violet-200">{submission.categoryName}</span><span className="text-sm text-gray-900 dark:text-slate-400">{submission.lessonCount} lessons · Submitted {new Date(submission.createdAt).toLocaleDateString()}</span></div><h3 className="text-xl font-extrabold text-gray-900 dark:text-white">{submission.user.name || submission.user.email}</h3><p className="mt-1 text-sm text-gray-900 dark:text-white">{submission.user.email}</p><p className="mt-2 text-sm text-gray-900 dark:text-slate-400">Requested source: {sourceDisplayName(submission.sourceSummary)}</p>{submission.request?.learningGoal && <p className="mt-1 text-sm text-gray-900 dark:text-slate-400">Learning goal: {submission.request.learningGoal}</p>}<p className="mt-2 text-sm font-bold uppercase tracking-wide text-amber-900 dark:text-amber-300">{submission.request ? "Waiting for admin generation" : "Generated and reviewed · awaiting your decision"}</p></div>{submission.request && <div className="flex shrink-0 gap-2"><button type="button" onClick={() => generateSubmission(submission.id)} disabled={busyId === `submission:${submission.id}`} className="rounded-xl bg-violet-700 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-violet-800 disabled:opacity-50 dark:bg-violet-300 dark:text-slate-950">{busyId === `submission:${submission.id}` ? "Generating…" : "Generate course"}</button><button type="button" onClick={() => reviewSubmission(submission.id, "reject")} disabled={busyId === `submission:${submission.id}`} className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 px-3 py-2.5 text-sm font-bold text-red-900 transition hover:bg-red-50 disabled:opacity-50 dark:border-red-300/20 dark:text-red-300 dark:hover:bg-red-300/10"><Trash2 className="h-4 w-4" />Reject request</button></div>}</div>
            {submission.draft ? <details open className="border-t border-gray-200 dark:border-white/10"><summary className="cursor-pointer px-5 py-3 text-sm font-semibold text-violet-900 hover:bg-violet-100/60 dark:text-violet-300 dark:hover:bg-white/5 sm:px-6">Review each lesson ({submission.draft.lessons.length} awaiting decision)</summary><div className="space-y-4 bg-white/60 p-5 dark:bg-black/10 sm:p-6"><label className="block max-w-md text-sm font-semibold text-gray-900 dark:text-white">Publish course under category<select value={submissionCategoryIds[submission.id] ?? categories.find((category) => category.name === submission.draft?.category.name)?.id ?? ""} onChange={(event) => setSubmissionCategoryIds((values) => ({ ...values, [submission.id]: event.target.value }))} className="mt-1 block w-full rounded-xl border border-gray-300 bg-white px-3 py-2 text-gray-900 dark:border-white/10 dark:bg-slate-800 dark:text-white"><option value="">Use proposed category: {submission.draft.category.name}</option>{categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select></label>{submission.draft.lessons.map((lesson, index) => {
              const categoryId = submissionCategoryIds[submission.id] ?? categories.find((category) => category.name === submission.draft?.category.name)?.id;
              const categoryName = categories.find((category) => category.id === categoryId)?.name ?? submission.draft?.category.name;
              return <SubmissionLessonCard key={`${lesson.title}-${index}`} submissionId={submission.id} lesson={lesson} index={index} busy={busyId === `submission:${submission.id}`} onView={() => setPreviewingDraft({ submissionId: submission.id, index, lesson, categoryId, categoryName, headerSvg: submission.draft?.headerSvg })} onReview={reviewSubmissionLesson} categoryId={categoryId} />;
            })}</div></details> : submission.request ? <p className="border-t border-violet-100 p-4 text-sm text-violet-900 dark:border-violet-300/15 dark:text-violet-200">This request is waiting for an admin to generate its course.</p> : <p className="border-t border-red-200 p-4 text-sm text-red-900 dark:border-red-300/20 dark:text-red-200">The saved course draft could not be read; reject this submission.</p>}
          </article>)}</div>}
        </section>

      </div>
    </main>
  );
}
