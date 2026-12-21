"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertTriangle, ArrowLeft, BookOpen, Check, Download, Eye, Loader2, Paperclip, Play, Sparkles, Square, Trash2, X, XCircle } from "lucide-react";
import ThemeToggle from "@/components/ThemeToggle";
import LessonsTab from "@/components/tutor/LessonsTab";
import { LessonPanelContent } from "@/components/LessonPanelView";
import LessonCoverStylePicker from "@/components/tutor/LessonCoverStylePicker";
import { downloadLessonSlidesPptx } from "@/lib/pptx-export";
import type {
  GeneratedCodeExample,
  GeneratedShortLesson,
  GeneratedSlide,
} from "@/app/api/tutor/lessons/generate/route";

type ClassroomOption = { id: string; name: string; subject: string };
type SourceLessonOption = { id: string; title: string; categoryName: string };
type ProviderOption = { provider: string; label: string; models: string[] };

type Props = {
  classrooms: ClassroomOption[];
  sourceLessons: SourceLessonOption[];
};

export default function TutorLessonManagementPage({ classrooms, sourceLessons }: Props) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<"ai" | "lessons">("ai");

  // Assigned LLM state & inline switcher
  const [assignedLLM, setAssignedLLM] = useState<{ provider: string; providerLabel: string; model: string } | null>(null);
  const [availableProviders, setAvailableProviders] = useState<ProviderOption[]>([]);
  const [changingModel, setChangingModel] = useState(false);
  const [draftProvider, setDraftProvider] = useState("");
  const [draftModel, setDraftModel] = useState("");
  const [savingModel, setSavingModel] = useState(false);

  // Generation form state
  const [topic, setTopic] = useState("");
  const [subject, setSubject] = useState("");
  const [difficulty, setDifficulty] = useState<"beginner" | "intermediate" | "advanced">("beginner");
  const ALL_FORMATS = ["SHORT_LESSON", "SLIDES", "CODE_EXAMPLES", "FLASH_CARDS", "QUIZ"];
  const [allFormats, setAllFormats] = useState(true);
  const [formats, setFormats] = useState<string[]>([]);
  const [slideCount, setSlideCount] = useState(5);
  const [codeExampleCount, setCodeExampleCount] = useState(2);
  const [prompt, setPrompt] = useState("");
  const [suppliedMaterials, setSuppliedMaterials] = useState("");
  const [selectedSourceLessonIds, setSelectedSourceLessonIds] = useState<string[]>([]);
  const [attachedFiles, setAttachedFiles] = useState<File[]>([]);

  // Review & approval state
  const [reviewTitle, setReviewTitle] = useState("");
  const [reviewSubject, setReviewSubject] = useState("");
  const [reviewDifficulty, setReviewDifficulty] = useState<"beginner" | "intermediate" | "advanced">("beginner");
  const [reviewSummary, setReviewSummary] = useState("");
  const [reviewCoverImageUrl, setReviewCoverImageUrl] = useState<string | null>(null);
  const [shortLesson, setShortLesson] = useState<GeneratedShortLesson | null>(null);
  const [slides, setSlides] = useState<GeneratedSlide[]>([]);
  const [codeExamples, setCodeExamples] = useState<GeneratedCodeExample[]>([]);
  const [flashCards, setFlashCards] = useState<Array<{ id: string; front: string; back: string }>>([]);
  const [quizQuestions, setQuizQuestions] = useState<Array<{ id: string; prompt: string; options: string[]; correctAnswer: number; explanation: string }>>([]);
  const [hasReviewDraft, setHasReviewDraft] = useState(false);
  const [usedLLM, setUsedLLM] = useState(true);
  const [assignClassroomIds, setAssignClassroomIds] = useState<string[]>([]);

  const [busy, setBusy] = useState(false);
  const [approving, setApproving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [progressPercent, setProgressPercent] = useState(0);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [progressMessage, setProgressMessage] = useState("");
  const [interrupted, setInterrupted] = useState(false);
  const [interruptedMessage, setInterruptedMessage] = useState("");
  const [previewOpen, setPreviewOpen] = useState(false);
  const [hydrated, setHydrated] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const [savedLessonUrlKey, setSavedLessonUrlKey] = useState<string | null>(null);
  const [savedLessonId, setSavedLessonId] = useState<string | null>(null);

  const STORAGE_KEY = "studylea:tutor-lesson-gen-state";

  // Restore saved form entries, draft, and interrupted state across reloads
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const saved = JSON.parse(raw);
        if (typeof saved.topic === "string") setTopic(saved.topic);
        if (typeof saved.subject === "string") setSubject(saved.subject);
        if (saved.difficulty === "beginner" || saved.difficulty === "intermediate" || saved.difficulty === "advanced") {
          setDifficulty(saved.difficulty);
        }
        if (typeof saved.allFormats === "boolean") setAllFormats(saved.allFormats);
        if (Array.isArray(saved.formats)) setFormats(saved.formats);
        if (typeof saved.prompt === "string") setPrompt(saved.prompt);
        if (typeof saved.suppliedMaterials === "string") setSuppliedMaterials(saved.suppliedMaterials);
        if (Array.isArray(saved.selectedSourceLessonIds)) setSelectedSourceLessonIds(saved.selectedSourceLessonIds);
        if (typeof saved.interrupted === "boolean") setInterrupted(saved.interrupted);
        if (typeof saved.interruptedMessage === "string") setInterruptedMessage(saved.interruptedMessage);
        if (saved.hasReviewDraft) {
          if (typeof saved.reviewTitle === "string") setReviewTitle(saved.reviewTitle);
          if (typeof saved.reviewSubject === "string") setReviewSubject(saved.reviewSubject);
          if (saved.reviewDifficulty === "beginner" || saved.reviewDifficulty === "intermediate" || saved.reviewDifficulty === "advanced") {
            setReviewDifficulty(saved.reviewDifficulty);
          }
          if (typeof saved.reviewSummary === "string") setReviewSummary(saved.reviewSummary);
          setShortLesson(saved.shortLesson ?? null);
          setSlides(Array.isArray(saved.slides) ? saved.slides : []);
          setCodeExamples(Array.isArray(saved.codeExamples) ? saved.codeExamples : []);
          setFlashCards(Array.isArray(saved.flashCards) ? saved.flashCards : []);
          setQuizQuestions(Array.isArray(saved.quizQuestions) ? saved.quizQuestions : []);
          setHasReviewDraft(true);
        }
      }
    } catch { /* ignore invalid localStorage */ }
    setHydrated(true);
  }, []);

  // Persist form entries & draft so nothing is lost until the tutor clicks Clear
  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          topic,
          subject,
          difficulty,
          allFormats,
          formats,
          prompt,
          suppliedMaterials,
          selectedSourceLessonIds,
          interrupted,
          interruptedMessage,
          hasReviewDraft,
          reviewTitle,
          reviewSubject,
          reviewDifficulty,
          reviewSummary,
          shortLesson,
          slides,
          codeExamples,
          flashCards,
          quizQuestions,
        }),
      );
    } catch { /* ignore quota errors */ }
  }, [
    hydrated,
    topic,
    subject,
    difficulty,
    allFormats,
    formats,
    prompt,
    suppliedMaterials,
    selectedSourceLessonIds,
    interrupted,
    interruptedMessage,
    hasReviewDraft,
    reviewTitle,
    reviewSubject,
    reviewDifficulty,
    reviewSummary,
    shortLesson,
    slides,
    codeExamples,
    flashCards,
    quizQuestions,
  ]);

  useEffect(() => {
    if (!busy) return;
    setProgressPercent(8);
    setElapsedSeconds(0);
    setProgressMessage("Preparing lesson prompt, notes, and attached materials…");
    const startedAt = Date.now();
    const timer = window.setInterval(() => {
      const secs = Math.floor((Date.now() - startedAt) / 1000);
      setElapsedSeconds(secs);
      if (secs < 4) {
        setProgressPercent(Math.min(28, 10 + secs * 5));
        setProgressMessage("Preparing lesson prompt, notes, and attached materials…");
      } else if (secs < 10) {
        setProgressPercent(Math.min(55, 28 + (secs - 4) * 4));
        setProgressMessage("Generating lesson content with AI…");
      } else if (secs < 20) {
        setProgressPercent(Math.min(82, 55 + (secs - 10) * 2.5));
        setProgressMessage("Structuring selected resources into lesson panels…");
      } else {
        setProgressPercent(Math.min(95, 82 + Math.floor((secs - 20) / 3)));
        setProgressMessage("Finalizing draft lesson materials for review…");
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [busy]);

  useEffect(() => {
    fetch("/api/tutor/llm", { cache: "no-store" })
      .then((res) => res.json())
      .then((data) => {
        if (data.assigned) {
          setAssignedLLM(data.assigned);
          setDraftProvider(data.assigned.provider);
          setDraftModel(data.assigned.model);
        }
        if (Array.isArray(data.availableProviders)) {
          setAvailableProviders(data.availableProviders);
        }
      })
      .catch(() => {});
  }, []);

  async function saveLLMSelection() {
    if (!draftProvider || !draftModel.trim()) return;
    setSavingModel(true);
    setError("");
    try {
      const response = await fetch("/api/tutor/llm", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ provider: draftProvider, model: draftModel.trim() }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not update LLM model.");
      if (data.assigned) {
        setAssignedLLM(data.assigned);
        setDraftProvider(data.assigned.provider);
        setDraftModel(data.assigned.model);
      }
      setChangingModel(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update LLM model.");
    } finally {
      setSavingModel(false);
    }
  }

  function selectAllFormats() {
    setAllFormats(true);
    setFormats([]);
  }

  function toggleFormat(fmt: string) {
    setAllFormats(false);
    setFormats((curr) => {
      const next = curr.includes(fmt) ? curr.filter((f) => f !== fmt) : [...curr, fmt];
      if (next.length === 0) {
        setAllFormats(true);
        return [];
      }
      return next;
    });
  }

  function handleClearAll() {
    if (!window.confirm("Clear all lesson generation form entries and any draft?")) return;
    abortRef.current?.abort();
    setTopic("");
    setSubject("");
    setDifficulty("beginner");
    setAllFormats(true);
    setFormats([]);
    setPrompt("");
    setSuppliedMaterials("");
    setSelectedSourceLessonIds([]);
    setAttachedFiles([]);
    setHasReviewDraft(false);
    setShortLesson(null);
    setSlides([]);
    setCodeExamples([]);
    setFlashCards([]);
    setQuizQuestions([]);
    setInterrupted(false);
    setInterruptedMessage("");
    setError("");
    setNotice("");
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch { /* ignore */ }
  }

  function handleAbortGeneration() {
    abortRef.current?.abort();
    setBusy(false);
    setInterrupted(true);
    setInterruptedMessage("Lesson generation was aborted before completion. Your form entries are preserved so you can resume anytime or abort & clear.");
  }

  function handleRejectDraft() {
    if (!window.confirm("Reject this generated draft? Your form entries will be kept so you can adjust and regenerate.")) return;
    setHasReviewDraft(false);
    setShortLesson(null);
    setSlides([]);
    setCodeExamples([]);
    setFlashCards([]);
    setQuizQuestions([]);
    setPreviewOpen(false);
    setNotice("Draft rejected. Your form entries have been kept so you can edit and regenerate.");
  }

  async function runGeneration() {
    if (!topic.trim()) {
      setError("Please enter a Lesson title.");
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setBusy(true);
    setInterrupted(false);
    setInterruptedMessage("");
    setError("");
    setNotice("");
    setSavedLessonUrlKey(null);
    try {
      const formData = new FormData();
      formData.append("topic", topic.trim());
      formData.append("subject", subject.trim() || topic.trim());
      formData.append("difficulty", difficulty);
      formData.append("instructions", prompt);
      formData.append("suppliedMaterials", suppliedMaterials);
      const effectiveFormats = allFormats || formats.length === 0 ? ALL_FORMATS : formats;
      formData.append("formats", JSON.stringify(effectiveFormats));
      formData.append("lessonIds", JSON.stringify(selectedSourceLessonIds));
      for (const f of attachedFiles) {
        formData.append("files", f);
      }

      const response = await fetch("/api/tutor/lessons/generate", {
        method: "POST",
        body: formData,
        signal: controller.signal,
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not generate lesson materials.");

      const gen = data.generated;
      setReviewTitle(gen.shortLesson?.title || gen.topic);
      setReviewSubject(gen.subject || gen.topic);
      setReviewDifficulty(gen.difficulty || difficulty);
      setReviewSummary(gen.shortLesson?.summary || `Lesson materials for ${gen.topic}.`);
      setShortLesson(gen.shortLesson ?? null);
      setSlides(Array.isArray(gen.slides) ? gen.slides : []);
      setCodeExamples(Array.isArray(gen.codeExamples) ? gen.codeExamples : []);
      setFlashCards(Array.isArray(gen.flashCards) ? gen.flashCards : []);
      setQuizQuestions(Array.isArray(gen.quizQuestions) ? gen.quizQuestions : []);
      setUsedLLM(Boolean(data.usedLLM));
      setHasReviewDraft(true);
      setInterrupted(false);
      setInterruptedMessage("");
      if (data.warning) setNotice(data.warning);
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        setInterrupted(true);
        setInterruptedMessage("Lesson generation was aborted before completion. Your form entries are preserved so you can resume anytime or abort & clear.");
      } else {
        const msg = err instanceof Error ? err.message : "Could not generate lesson materials.";
        setError(msg);
        setInterrupted(true);
        setInterruptedMessage(`Generation stopped unexpectedly: ${msg}`);
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleGenerate(event: React.FormEvent) {
    event.preventDefault();
    await runGeneration();
  }

  function buildApprovedLessonContent(): string {
    const blocks: string[] = [];

    if (shortLesson && shortLesson.sections.length > 0) {
      for (const sec of shortLesson.sections) {
        if (!sec.body.trim()) continue;
        blocks.push(sec.heading.trim() ? `## ${sec.heading.trim()}\n${sec.body.trim()}` : sec.body.trim());
      }
    }

    if (codeExamples.length > 0) {
      blocks.push("## Code Examples");
      for (const ex of codeExamples) {
        const parts = [`### ${ex.title.trim()}`];
        if (ex.code.trim()) {
          parts.push(`\`\`\`${ex.language || "javascript"}\n${ex.code.trim()}\n\`\`\``);
        }
        if (ex.explanation.trim()) {
          parts.push(ex.explanation.trim());
        }
        blocks.push(parts.join("\n\n"));
      }
    }

    if (blocks.length === 0 && slides.length > 0) {
      blocks.push(`Presentation slides for ${reviewTitle.trim() || topic.trim()}.`);
    }

    return blocks.join("\n\n");
  }

  function buildApprovedPanels() {
    const panels: Array<{ id: string; panelType: "richtext" | "markdown"; caption: string; content: string }> = [];

    if (shortLesson && shortLesson.sections.length > 0) {
      shortLesson.sections.forEach((sec, idx) => {
        if (!sec.body.trim()) return;
        panels.push({
          id: `gen-sec-${Date.now()}-${idx}`,
          panelType: "richtext",
          caption: sec.heading.trim(),
          content: sec.body.trim(),
        });
      });
    }

    if (codeExamples.length > 0) {
      codeExamples.forEach((ex, idx) => {
        const parts: string[] = [];
        if (ex.code.trim()) {
          parts.push(`\`\`\`${ex.language || "javascript"}\n${ex.code.trim()}\n\`\`\``);
        }
        if (ex.explanation.trim()) {
          parts.push(ex.explanation.trim());
        }
        if (parts.length > 0) {
          panels.push({
            id: `gen-code-${Date.now()}-${idx}`,
            panelType: "markdown",
            caption: ex.title.trim() || `Code Example ${idx + 1}`,
            content: parts.join("\n\n"),
          });
        }
      });
    }

    if (flashCards.length > 0) {
      const md = flashCards
        .map((fc, idx) => `**Card ${idx + 1}:** ${fc.front}\n\n- **Answer:** ${fc.back}`)
        .join("\n\n---\n\n");
      panels.push({
        id: `gen-fc-${Date.now()}`,
        panelType: "markdown",
        caption: `Flash Cards (${flashCards.length})`,
        content: md,
      });
    }

    if (quizQuestions.length > 0) {
      const md = quizQuestions
        .map((q, idx) => {
          const opts = q.options
            .map((o, i) => `- ${i === q.correctAnswer ? `**${o} (Correct)**` : o}`)
            .join("\n");
          return `**Q${idx + 1}. ${q.prompt}**\n\n${opts}${q.explanation ? `\n\n*Explanation:* ${q.explanation}` : ""}`;
        })
        .join("\n\n---\n\n");
      panels.push({
        id: `gen-quiz-${Date.now()}`,
        panelType: "markdown",
        caption: `Quick Quiz (${quizQuestions.length})`,
        content: md,
      });
    }

    if (panels.length === 0 && slides.length > 0) {
      panels.push({
        id: `gen-slides-intro-${Date.now()}`,
        panelType: "richtext",
        caption: "Overview",
        content: `Presentation slides for ${reviewTitle.trim() || topic.trim()}.`,
      });
    }

    return panels;
  }

  async function handleApproveAndSave() {
    const panels = buildApprovedPanels();
    const content = buildApprovedLessonContent();
    if (!reviewTitle.trim() || !reviewSubject.trim() || (panels.length === 0 && slides.length === 0)) {
      setError("Lesson title, topic, and at least one approved material section are required.");
      return;
    }

    setApproving(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/tutor/lessons", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: reviewTitle.trim(),
          subject: reviewSubject.trim(),
          summary: reviewSummary.trim(),
          content,
          panels,
          slides,
          difficulty: reviewDifficulty,
          coverImageUrl: reviewCoverImageUrl,
          isPublished: assignClassroomIds.length > 0,
          classroomIds: assignClassroomIds,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not approve and save lesson.");

      setSavedLessonUrlKey(data.lesson?.urlKey ?? null);
      setSavedLessonId(data.lesson?.id ?? null);
      setHasReviewDraft(false);
      setReviewCoverImageUrl(null);
      setShortLesson(null);
      setSlides([]);
      setCodeExamples([]);
      setFlashCards([]);
      setQuizQuestions([]);
      router.push("/tutor/lessons/management");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not approve and save lesson.");
    } finally {
      setApproving(false);
    }
  }

  const activeProviderModels = availableProviders.find((p) => p.provider === draftProvider)?.models ?? [];

  return (
    <main className="min-h-screen bg-[#f5f7f2] dark:bg-[#101a1a]">
      <header className="sticky top-0 z-20 border-b border-gray-200 bg-white/85 backdrop-blur-xl dark:border-white/10 dark:bg-[#172625]/90">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
          <Link href="/tutor/lessons/management" className="inline-flex shrink-0 items-center gap-2 text-sm font-semibold text-gray-600 hover:text-teal-700 dark:text-slate-300 dark:hover:text-teal-300">
            <ArrowLeft className="h-4 w-4" /> <span className="hidden sm:inline">Lesson Management</span>
          </Link>
          <span className="min-w-0 truncate text-sm font-bold text-gray-900 dark:text-white sm:text-base">Lesson Generation</span>
          <div className="shrink-0"><ThemeToggle /></div>
        </div>
      </header>

      <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
        <section className="rounded-3xl border border-emerald-400 bg-gradient-to-br from-emerald-100 via-white to-teal-100 p-6 dark:border-emerald-300/15 dark:from-[#153d37] dark:via-slate-800 dark:to-[#153444]">
          <p className="text-sm font-extrabold uppercase tracking-[.16em] text-emerald-900 dark:text-emerald-300">Tutor space</p>
          <h1 className="mt-1 text-3xl font-black tracking-tight text-gray-900 dark:text-white">
            Lesson Generation
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-gray-700 dark:text-slate-300">
            Generate slides, code examples, and short lessons with AI from your prompts and materials, review &amp; approve them, and assign them to classrooms for students.
          </p>

          <div className="mt-5 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setActiveTab("ai")}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-bold transition ${
                activeTab === "ai"
                  ? "bg-teal-700 text-white shadow-sm"
                  : "border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 dark:border-white/15 dark:bg-slate-900 dark:text-slate-200"
              }`}
            >
              <Sparkles className="h-4 w-4" /> Lesson Generation with AI
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("lessons")}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-bold transition ${
                activeTab === "lessons"
                  ? "bg-teal-700 text-white shadow-sm"
                  : "border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 dark:border-white/15 dark:bg-slate-900 dark:text-slate-200"
              }`}
            >
              <BookOpen className="h-4 w-4" /> Manage Lessons
            </button>
          </div>
        </section>

        {error && (
          <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-semibold text-red-700 dark:border-red-300/20 dark:bg-red-950/40 dark:text-red-200">
            {error}
          </div>
        )}
        {notice && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-teal-200 bg-teal-50 p-3 text-sm font-semibold text-teal-900 dark:border-teal-300/20 dark:bg-teal-300/10 dark:text-teal-100">
            <span>{notice}</span>
            <div className="flex flex-wrap items-center gap-3">
              {savedLessonId && (
                <Link href={`/tutor/lessons/${savedLessonId}/edit`} className="underline underline-offset-2">
                  Edit / add resources →
                </Link>
              )}
              {savedLessonUrlKey && (
                <Link href={`/lessons/${savedLessonUrlKey}`} className="underline underline-offset-2">
                  Preview published lesson →
                </Link>
              )}
            </div>
          </div>
        )}

        {activeTab === "lessons" ? (
          <LessonsTab />
        ) : (
          <div className="space-y-6">
            <form onSubmit={handleGenerate} className="space-y-5 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm dark:border-white/10 dark:bg-slate-800 sm:p-8">
              <div className="space-y-4">
                <label className="block text-sm font-bold text-slate-700 dark:text-slate-200">
                  Lesson *
                  <input
                    required
                    maxLength={200}
                    value={topic}
                    onChange={(e) => setTopic(e.target.value)}
                    placeholder="e.g. Introduction to Binary Search and Divide & Conquer"
                    className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-normal text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white"
                  />
                </label>
                <div className="grid gap-4 sm:grid-cols-2">
                  <label className="block text-sm font-bold text-slate-700 dark:text-slate-200">
                    Topic
                    <input
                      maxLength={100}
                      value={subject}
                      onChange={(e) => setSubject(e.target.value)}
                      placeholder="e.g. ST0533, Data Structures"
                      className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-normal text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white"
                    />
                  </label>
                  <label className="block text-sm font-bold text-slate-700 dark:text-slate-200">
                    Difficulty
                    <select
                      value={difficulty}
                      onChange={(e) => setDifficulty(e.target.value as "beginner" | "intermediate" | "advanced")}
                      className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-normal text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white"
                    >
                      <option value="beginner">Beginner</option>
                      <option value="intermediate">Intermediate</option>
                      <option value="advanced">Advanced</option>
                    </select>
                  </label>
                </div>
              </div>

              {/* Material types */}
              <div className="space-y-2">
                <span className="block text-sm font-bold text-slate-700 dark:text-slate-200">Materials to Generate</span>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={selectAllFormats}
                    className={`rounded-full border px-3.5 py-1.5 text-xs font-bold transition ${
                      allFormats
                        ? "border-teal-700 bg-teal-700 text-white"
                        : "border-slate-300 bg-white text-slate-700 hover:border-teal-400 dark:border-white/15 dark:bg-slate-900 dark:text-slate-200"
                    }`}
                  >
                    All
                  </button>
                  {[
                    { key: "SHORT_LESSON", label: "Lesson Sections" },
                    { key: "SLIDES", label: "Slides" },
                    { key: "CODE_EXAMPLES", label: "Code Examples" },
                    { key: "FLASH_CARDS", label: "Flash Cards" },
                    { key: "QUIZ", label: "Quiz" },
                  ].map((item) => {
                    const active = !allFormats && formats.includes(item.key);
                    return (
                      <button
                        key={item.key}
                        type="button"
                        onClick={() => toggleFormat(item.key)}
                        className={`rounded-full border px-3.5 py-1.5 text-xs font-bold transition ${
                          active
                            ? "border-teal-700 bg-teal-700 text-white"
                            : "border-slate-300 bg-white text-slate-700 hover:border-teal-400 dark:border-white/15 dark:bg-slate-900 dark:text-slate-200"
                        }`}
                      >
                        {item.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Prompt + Assigned LLM */}
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label htmlFor="lesson-ai-prompt" className="text-sm font-bold text-slate-700 dark:text-slate-200">
                    Prompt for LLM
                  </label>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700 dark:bg-slate-900 dark:text-slate-300">
                      LLM: {assignedLLM ? `${assignedLLM.providerLabel} · ${assignedLLM.model}` : "Admin default"}
                    </span>
                    <button
                      type="button"
                      onClick={() => setChangingModel((v) => !v)}
                      className="text-xs font-bold text-teal-700 hover:underline dark:text-teal-300"
                    >
                      {changingModel ? "Cancel" : "Change LLM model"}
                    </button>
                  </div>
                </div>

                {changingModel && (
                  <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-white/10 dark:bg-slate-900">
                    <select
                      value={draftProvider}
                      onChange={(e) => {
                        const next = e.target.value;
                        setDraftProvider(next);
                        const models = availableProviders.find((p) => p.provider === next)?.models ?? [];
                        setDraftModel(models[0] ?? "");
                      }}
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold dark:border-white/10 dark:bg-slate-800 dark:text-white"
                    >
                      {availableProviders.map((p) => (
                        <option key={p.provider} value={p.provider}>{p.label}</option>
                      ))}
                    </select>
                    <input
                      list="lesson-llm-models"
                      value={draftModel}
                      onChange={(e) => setDraftModel(e.target.value)}
                      placeholder="Model name"
                      className="min-w-[200px] flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-white/10 dark:bg-slate-800 dark:text-white"
                    />
                    <datalist id="lesson-llm-models">
                      {activeProviderModels.map((m) => <option key={m} value={m} />)}
                    </datalist>
                    <button
                      type="button"
                      disabled={savingModel}
                      onClick={() => void saveLLMSelection()}
                      className="rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-teal-800 disabled:opacity-50"
                    >
                      {savingModel ? "Saving…" : "Apply"}
                    </button>
                  </div>
                )}

                <textarea
                  id="lesson-ai-prompt"
                  rows={4}
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  placeholder="Describe the learning objectives, target audience, tone, or specific concepts to cover..."
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white"
                />
              </div>

              {/* Supplied & Attached Materials */}
              <div className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-4 dark:border-white/10 dark:bg-white/[0.03]">
                <p className="text-sm font-bold text-slate-800 dark:text-white">Supplied &amp; Attached Materials</p>
                <textarea
                  rows={3}
                  value={suppliedMaterials}
                  onChange={(e) => setSuppliedMaterials(e.target.value)}
                  placeholder="Optional: paste lecture notes, syllabus outlines, or reference text here..."
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white"
                />

                <div>
                  <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-white/15 dark:bg-slate-900 dark:text-slate-200">
                    <Paperclip className="h-3.5 w-3.5" /> Attach files (PDF, Text, Slides .pptx, Excel .xlsx, Word .docx)
                    <input
                      type="file"
                      multiple
                      accept=".pdf,.txt,.md,.csv,.json,.pptx,.xlsx,.xls,.docx"
                      onChange={(e) => {
                        const files = Array.from(e.target.files ?? []);
                        if (files.length > 0) setAttachedFiles((curr) => [...curr, ...files]);
                      }}
                      className="hidden"
                    />
                  </label>
                  {attachedFiles.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-2">
                      {attachedFiles.map((file, idx) => (
                        <span key={`${file.name}-${idx}`} className="inline-flex items-center gap-1.5 rounded-full bg-teal-100 px-3 py-1 text-xs font-bold text-teal-900 dark:bg-teal-400/20 dark:text-teal-100">
                          {file.name}
                          <button
                            type="button"
                            onClick={() => setAttachedFiles((curr) => curr.filter((_, i) => i !== idx))}
                            aria-label={`Remove ${file.name}`}
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                {sourceLessons.length > 0 && (
                  <div>
                    <p className="mb-1.5 text-xs font-bold text-slate-600 dark:text-slate-300">Existing lessons (optional source):</p>
                    <div className="flex max-h-28 flex-wrap gap-2 overflow-y-auto">
                      {sourceLessons.map((l) => {
                        const checked = selectedSourceLessonIds.includes(l.id);
                        return (
                          <label key={l.id} className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs dark:border-white/10 dark:bg-slate-900">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() =>
                                setSelectedSourceLessonIds((curr) =>
                                  checked ? curr.filter((x) => x !== l.id) : [...curr, l.id],
                                )
                              }
                            />
                            <span>{l.title}</span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {interrupted && !busy && (
                <div className="flex flex-col gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-900 dark:border-amber-400/30 dark:bg-amber-400/10 dark:text-amber-100 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-start gap-2 font-semibold">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{interruptedMessage || "Lesson generation was interrupted."}</span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => void runGeneration()}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3 py-1.5 font-bold text-white hover:bg-teal-800"
                    >
                      <Play className="h-3.5 w-3.5" /> Resume / Retry
                    </button>
                    <button
                      type="button"
                      onClick={handleClearAll}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-red-300 bg-white px-3 py-1.5 font-bold text-red-700 hover:bg-red-50 dark:bg-slate-900 dark:text-red-300"
                    >
                      <Trash2 className="h-3.5 w-3.5" /> Abort &amp; Clear
                    </button>
                  </div>
                </div>
              )}

              {busy && (
                <div className="space-y-2.5 rounded-2xl border border-teal-300 bg-teal-50/70 p-4 dark:border-teal-300/25 dark:bg-teal-950/30">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-sm font-black text-teal-900 dark:text-teal-200">
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>Generating Lesson…</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-bold text-teal-800 dark:text-teal-300">
                        {Math.round(progressPercent)}% · {elapsedSeconds}s
                      </span>
                      <button
                        type="button"
                        onClick={handleAbortGeneration}
                        className="inline-flex items-center gap-1 rounded-lg border border-red-300 bg-white px-2.5 py-1 text-[11px] font-bold text-red-700 hover:bg-red-50 dark:bg-slate-900 dark:text-red-300"
                      >
                        <Square className="h-3 w-3" /> Stop
                      </button>
                    </div>
                  </div>
                  <div className="relative h-3 w-full overflow-hidden rounded-full bg-teal-200/70 dark:bg-white/10">
                    <div
                      className="relative h-full overflow-hidden rounded-full bg-gradient-to-r from-teal-600 via-emerald-500 to-cyan-500 transition-all duration-500 ease-out"
                      style={{ width: `${Math.max(8, progressPercent)}%` }}
                    >
                      <div className="absolute inset-0 animate-pulse bg-gradient-to-r from-transparent via-white/35 to-transparent" />
                    </div>
                  </div>
                  <p className="truncate text-xs font-medium text-slate-700 dark:text-slate-200">
                    {progressMessage}
                  </p>
                </div>
              )}

              <div className="flex flex-wrap justify-between gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleClearAll}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-bold text-slate-600 hover:border-red-300 hover:text-red-700 disabled:opacity-50 dark:border-white/15 dark:bg-slate-900 dark:text-slate-300 dark:hover:text-red-300"
                >
                  <Trash2 className="h-4 w-4" /> Clear
                </button>
                <div className="flex flex-wrap gap-2">
                  <Link
                    href="/tutor/lessons/management"
                    className="inline-flex items-center rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-bold text-slate-700 hover:bg-slate-50 dark:border-white/15 dark:bg-slate-900 dark:text-slate-200"
                  >
                    Cancel
                  </Link>
                  <button
                    type="submit"
                    disabled={busy}
                    className="inline-flex items-center gap-2 rounded-xl bg-teal-700 px-5 py-2.5 text-sm font-bold text-white hover:bg-teal-800 disabled:opacity-50"
                  >
                    {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                    {busy ? "Generating lesson…" : "Generate Lesson"}
                  </button>
                </div>
              </div>
            </form>

            {/* Review, Edit, Approve & Assign to Classroom */}
            {hasReviewDraft && (
              <section className="space-y-6 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm dark:border-white/10 dark:bg-slate-800 sm:p-8">
                <div className="border-b border-slate-200 pb-4 dark:border-white/10">
                  <h2 className="text-xl font-black text-navy dark:text-white">Review, Edit &amp; Approve Lesson Materials</h2>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    Review and edit the generated short lesson, slides, and code examples below, select classrooms to assign, and click Approve &amp; Save Lesson.
                  </p>
                  {!usedLLM && (
                    <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800 dark:bg-amber-400/10 dark:text-amber-200">
                      Generated using editable template fallback (LLM was unavailable).
                    </p>
                  )}
                </div>

                <div className="grid gap-4 sm:grid-cols-3">
                  <label className="block text-sm font-bold text-slate-700 dark:text-slate-200">
                    Lesson Title *
                    <input
                      value={reviewTitle}
                      onChange={(e) => setReviewTitle(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-normal dark:border-white/10 dark:bg-slate-900 dark:text-white"
                    />
                  </label>
                  <label className="block text-sm font-bold text-slate-700 dark:text-slate-200">
                    Subject / Category *
                    <input
                      value={reviewSubject}
                      onChange={(e) => setReviewSubject(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-normal dark:border-white/10 dark:bg-slate-900 dark:text-white"
                    />
                  </label>
                  <label className="block text-sm font-bold text-slate-700 dark:text-slate-200">
                    Difficulty
                    <select
                      value={reviewDifficulty}
                      onChange={(e) => setReviewDifficulty(e.target.value as "beginner" | "intermediate" | "advanced")}
                      className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-normal dark:border-white/10 dark:bg-slate-900 dark:text-white"
                    >
                      <option value="beginner">Beginner</option>
                      <option value="intermediate">Intermediate</option>
                      <option value="advanced">Advanced</option>
                    </select>
                  </label>
                </div>

                <label className="block text-sm font-bold text-slate-700 dark:text-slate-200">
                  Summary
                  <textarea
                    rows={2}
                    value={reviewSummary}
                    onChange={(e) => setReviewSummary(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-normal dark:border-white/10 dark:bg-slate-900 dark:text-white"
                  />
                </label>

                {/* Short Lesson Sections */}
                {shortLesson && shortLesson.sections.length > 0 && (
                  <div className="space-y-3">
                    <h3 className="text-base font-black text-navy dark:text-white">Short Lesson Sections ({shortLesson.sections.length})</h3>
                    {shortLesson.sections.map((sec, idx) => (
                      <div key={sec.id} className="space-y-2 rounded-2xl border border-slate-200 bg-slate-50/70 p-4 dark:border-white/10 dark:bg-white/[0.03]">
                        <div className="flex items-center justify-between gap-2">
                          <input
                            value={sec.heading}
                            onChange={(e) =>
                              setShortLesson((curr) =>
                                curr
                                  ? {
                                      ...curr,
                                      sections: curr.sections.map((s, i) => (i === idx ? { ...s, heading: e.target.value } : s)),
                                    }
                                  : curr,
                              )
                            }
                            className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-bold dark:border-white/10 dark:bg-slate-900 dark:text-white"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setShortLesson((curr) =>
                                curr ? { ...curr, sections: curr.sections.filter((_, i) => i !== idx) } : curr,
                              )
                            }
                            className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2.5 py-1 text-xs font-bold text-red-700 hover:bg-red-50 dark:border-red-300/30 dark:text-red-300"
                          >
                            <Trash2 className="h-3.5 w-3.5" /> Remove
                          </button>
                        </div>
                        <textarea
                          rows={3}
                          value={sec.body}
                          onChange={(e) =>
                            setShortLesson((curr) =>
                              curr
                                ? {
                                    ...curr,
                                    sections: curr.sections.map((s, i) => (i === idx ? { ...s, body: e.target.value } : s)),
                                  }
                                : curr,
                            )
                          }
                          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs dark:border-white/10 dark:bg-slate-900 dark:text-white"
                        />
                      </div>
                    ))}
                  </div>
                )}

                {/* Slides */}
                {slides.length > 0 && (
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-base font-black text-navy dark:text-white">Slides ({slides.length})</h3>
                      <button
                        type="button"
                        onClick={() => void downloadLessonSlidesPptx(reviewTitle.trim() || topic.trim() || "Lesson Slides", slides)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-teal-700 bg-white px-3 py-1.5 text-xs font-bold text-teal-800 hover:bg-teal-50 dark:border-teal-300/40 dark:bg-slate-900 dark:text-teal-200"
                      >
                        <Download className="h-3.5 w-3.5" /> Download PowerPoint (.pptx)
                      </button>
                    </div>
                    {slides.map((slide, idx) => (
                      <div key={slide.id} className="space-y-2 rounded-2xl border border-slate-200 bg-slate-50/70 p-4 dark:border-white/10 dark:bg-white/[0.03]">
                        <div className="flex items-center justify-between gap-2">
                          <input
                            value={slide.title}
                            onChange={(e) =>
                              setSlides((curr) => curr.map((s, i) => (i === idx ? { ...s, title: e.target.value } : s)))
                            }
                            className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-bold dark:border-white/10 dark:bg-slate-900 dark:text-white"
                          />
                          <button
                            type="button"
                            onClick={() => setSlides((curr) => curr.filter((_, i) => i !== idx))}
                            className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2.5 py-1 text-xs font-bold text-red-700 hover:bg-red-50 dark:border-red-300/30 dark:text-red-300"
                          >
                            <Trash2 className="h-3.5 w-3.5" /> Remove
                          </button>
                        </div>
                        <textarea
                          rows={3}
                          value={slide.bulletPoints.join("\n")}
                          onChange={(e) =>
                            setSlides((curr) =>
                              curr.map((s, i) =>
                                i === idx ? { ...s, bulletPoints: e.target.value.split("\n") } : s,
                              ),
                            )
                          }
                          placeholder="One bullet point per line"
                          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs dark:border-white/10 dark:bg-slate-900 dark:text-white"
                        />
                        <input
                          value={slide.speakerNotes ?? ""}
                          onChange={(e) =>
                            setSlides((curr) =>
                              curr.map((s, i) => (i === idx ? { ...s, speakerNotes: e.target.value } : s)),
                            )
                          }
                          placeholder="Speaker notes (optional)"
                          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs dark:border-white/10 dark:bg-slate-900 dark:text-white"
                        />
                      </div>
                    ))}
                  </div>
                )}

                {/* Code Examples */}
                {codeExamples.length > 0 && (
                  <div className="space-y-3">
                    <h3 className="text-base font-black text-navy dark:text-white">Code Examples ({codeExamples.length})</h3>
                    {codeExamples.map((ex, idx) => (
                      <div key={ex.id} className="space-y-2 rounded-2xl border border-slate-200 bg-slate-50/70 p-4 dark:border-white/10 dark:bg-white/[0.03]">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <input
                            value={ex.title}
                            onChange={(e) =>
                              setCodeExamples((curr) => curr.map((c, i) => (i === idx ? { ...c, title: e.target.value } : c)))
                            }
                            className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-bold dark:border-white/10 dark:bg-slate-900 dark:text-white"
                          />
                          <input
                            value={ex.language}
                            onChange={(e) =>
                              setCodeExamples((curr) => curr.map((c, i) => (i === idx ? { ...c, language: e.target.value } : c)))
                            }
                            placeholder="Language"
                            className="w-32 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-white/10 dark:bg-slate-900 dark:text-white"
                          />
                          <button
                            type="button"
                            onClick={() => setCodeExamples((curr) => curr.filter((_, i) => i !== idx))}
                            className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2.5 py-1 text-xs font-bold text-red-700 hover:bg-red-50 dark:border-red-300/30 dark:text-red-300"
                          >
                            <Trash2 className="h-3.5 w-3.5" /> Remove
                          </button>
                        </div>
                        <textarea
                          rows={5}
                          value={ex.code}
                          onChange={(e) =>
                            setCodeExamples((curr) => curr.map((c, i) => (i === idx ? { ...c, code: e.target.value } : c)))
                          }
                          className="w-full rounded-lg border border-slate-300 bg-slate-950 p-3 font-mono text-xs text-slate-100"
                        />
                        <textarea
                          rows={2}
                          value={ex.explanation}
                          onChange={(e) =>
                            setCodeExamples((curr) => curr.map((c, i) => (i === idx ? { ...c, explanation: e.target.value } : c)))
                          }
                          placeholder="Explanation"
                          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs dark:border-white/10 dark:bg-slate-900 dark:text-white"
                        />
                      </div>
                    ))}
                  </div>
                )}

                {/* Card Cover Style */}
                <LessonCoverStylePicker
                  title={reviewTitle}
                  subject={reviewSubject}
                  value={reviewCoverImageUrl}
                  onChange={setReviewCoverImageUrl}
                />

                {/* Classroom Assignment */}
                <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 dark:border-white/10 dark:bg-white/[0.03]">
                  <p className="text-sm font-bold text-slate-800 dark:text-white">Assign to Classroom(s)</p>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    Select which classrooms will immediately receive this approved lesson for students.
                  </p>
                  {classrooms.length === 0 ? (
                    <p className="mt-2 text-xs text-slate-500">No classrooms created yet.</p>
                  ) : (
                    <div className="mt-2.5 flex flex-wrap gap-2">
                      {classrooms.map((c) => {
                        const checked = assignClassroomIds.includes(c.id);
                        return (
                          <label key={c.id} className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold dark:border-white/10 dark:bg-slate-900">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() =>
                                setAssignClassroomIds((curr) =>
                                  checked ? curr.filter((x) => x !== c.id) : [...curr, c.id],
                                )
                              }
                            />
                            <span>{c.name} ({c.subject})</span>
                          </label>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap justify-end gap-3 border-t border-slate-200 pt-4 dark:border-white/10">
                  <button
                    type="button"
                    onClick={() => setPreviewOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-teal-700 bg-white px-4 py-2.5 text-sm font-bold text-teal-800 hover:bg-teal-50 dark:border-teal-300/40 dark:bg-slate-900 dark:text-teal-200"
                  >
                    <Eye className="h-4 w-4" /> View Student Preview
                  </button>
                  <button
                    type="button"
                    onClick={handleRejectDraft}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-white px-4 py-2.5 text-sm font-bold text-red-700 hover:bg-red-50 dark:border-red-300/30 dark:bg-slate-900 dark:text-red-300"
                  >
                    <XCircle className="h-4 w-4" /> Reject Draft
                  </button>
                  <button
                    type="button"
                    disabled={approving}
                    onClick={() => void handleApproveAndSave()}
                    className="inline-flex items-center gap-2 rounded-xl bg-emerald-700 px-5 py-2.5 text-sm font-bold text-white hover:bg-emerald-800 disabled:opacity-50"
                  >
                    <Check className="h-4 w-4" />
                    {approving ? "Saving & Assigning…" : "Approve & Save Lesson"}
                  </button>
                </div>
              </section>
            )}

            {/* Student View Preview Modal */}
            {previewOpen && (
              <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3 sm:p-5">
                <div className="max-h-[92vh] w-full max-w-4xl space-y-5 overflow-y-auto rounded-3xl bg-[#f5f7f2] p-5 shadow-xl dark:bg-slate-900 sm:p-7">
                  <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-3 dark:border-white/10">
                    <div>
                      <p className="text-[11px] font-extrabold uppercase tracking-wider text-teal-700 dark:text-teal-300">
                        Student View Preview
                      </p>
                      <h3 className="text-xl font-black text-navy dark:text-white">{reviewTitle || topic}</h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => setPreviewOpen(false)}
                      aria-label="Close preview"
                      className="rounded-lg p-1.5 text-slate-500 hover:bg-white dark:hover:bg-white/10"
                    >
                      <X className="h-5 w-5" />
                    </button>
                  </div>

                  <div className="space-y-4">
                    {buildApprovedPanels().map((panel) => (
                      <div
                        key={panel.id}
                        className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-slate-800"
                      >
                        <LessonPanelContent panel={panel} />
                      </div>
                    ))}
                  </div>

                  <div className="flex flex-wrap justify-end gap-2 border-t border-slate-200 pt-4 dark:border-white/10">
                    <button
                      type="button"
                      onClick={handleRejectDraft}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-white px-4 py-2 text-xs font-bold text-red-700 hover:bg-red-50 dark:border-red-300/30 dark:bg-slate-800 dark:text-red-300"
                    >
                      <XCircle className="h-4 w-4" /> Reject
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewOpen(false)}
                      className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-700 dark:border-white/15 dark:bg-slate-800 dark:text-slate-200"
                    >
                      Close Preview
                    </button>
                    <button
                      type="button"
                      disabled={approving}
                      onClick={() => void handleApproveAndSave()}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-5 py-2 text-xs font-bold text-white hover:bg-emerald-800 disabled:opacity-50"
                    >
                      <Check className="h-4 w-4" /> Approve &amp; Save
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </main>
  );
}
