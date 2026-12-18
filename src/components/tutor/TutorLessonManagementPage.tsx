"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, BookOpen, Check, Download, Loader2, Paperclip, Sparkles, Trash2, X } from "lucide-react";
import ThemeToggle from "@/components/ThemeToggle";
import LessonsTab from "@/components/tutor/LessonsTab";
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
  const [formats, setFormats] = useState<string[]>(["SLIDES", "CODE_EXAMPLES", "SHORT_LESSON"]);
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
  const [shortLesson, setShortLesson] = useState<GeneratedShortLesson | null>(null);
  const [slides, setSlides] = useState<GeneratedSlide[]>([]);
  const [codeExamples, setCodeExamples] = useState<GeneratedCodeExample[]>([]);
  const [hasReviewDraft, setHasReviewDraft] = useState(false);
  const [usedLLM, setUsedLLM] = useState(true);
  const [assignClassroomIds, setAssignClassroomIds] = useState<string[]>([]);

  const [busy, setBusy] = useState(false);
  const [approving, setApproving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [savedLessonUrlKey, setSavedLessonUrlKey] = useState<string | null>(null);
  const [savedLessonId, setSavedLessonId] = useState<string | null>(null);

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

  function toggleFormat(fmt: string) {
    setFormats((curr) =>
      curr.includes(fmt) ? (curr.length > 1 ? curr.filter((f) => f !== fmt) : curr) : [...curr, fmt],
    );
  }

  async function handleGenerate(event: React.FormEvent) {
    event.preventDefault();
    if (!topic.trim()) {
      setError("Please enter a topic.");
      return;
    }

    setBusy(true);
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
      formData.append("formats", JSON.stringify(formats));
      formData.append("slideCount", String(slideCount));
      formData.append("codeExampleCount", String(codeExampleCount));
      formData.append("lessonIds", JSON.stringify(selectedSourceLessonIds));
      for (const f of attachedFiles) {
        formData.append("files", f);
      }

      const response = await fetch("/api/tutor/lessons/generate", {
        method: "POST",
        body: formData,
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
      setUsedLLM(Boolean(data.usedLLM));
      setHasReviewDraft(true);
      if (data.warning) setNotice(data.warning);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not generate lesson materials.");
    } finally {
      setBusy(false);
    }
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

  async function handleApproveAndSave() {
    const content = buildApprovedLessonContent();
    if (!reviewTitle.trim() || !reviewSubject.trim() || (!content.trim() && slides.length === 0)) {
      setError("Lesson title, subject, and at least one approved material section are required.");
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
          slides,
          difficulty: reviewDifficulty,
          classroomIds: assignClassroomIds,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not approve and save lesson.");

      setSavedLessonUrlKey(data.lesson?.urlKey ?? null);
      setSavedLessonId(data.lesson?.id ?? null);
      setHasReviewDraft(false);
      setShortLesson(null);
      setSlides([]);
      setCodeExamples([]);
      setNotice(
        assignClassroomIds.length > 0
          ? `Lesson "${data.lesson.title}" approved, published, and assigned to ${assignClassroomIds.length} ${assignClassroomIds.length === 1 ? "classroom" : "classrooms"}.`
          : `Lesson "${data.lesson.title}" approved and published.`,
      );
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
          <Link href="/dashboard" className="inline-flex items-center gap-2 text-sm font-semibold text-gray-600 hover:text-teal-700 dark:text-slate-300 dark:hover:text-teal-300">
            <ArrowLeft className="h-4 w-4" /> Dashboard
          </Link>
          <span className="font-bold text-gray-900 dark:text-white">Lesson Generation</span>
          <ThemeToggle />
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
              <div className="grid gap-4 sm:grid-cols-3">
                <label className="block text-sm font-bold text-slate-700 dark:text-slate-200">
                  Topic *
                  <input
                    required
                    maxLength={150}
                    value={topic}
                    onChange={(e) => setTopic(e.target.value)}
                    placeholder="e.g. Binary Search, CSS Flexbox"
                    className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-normal text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white"
                  />
                </label>
                <label className="block text-sm font-bold text-slate-700 dark:text-slate-200">
                  Subject / Module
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

              {/* Material types */}
              <div className="space-y-2">
                <span className="block text-sm font-bold text-slate-700 dark:text-slate-200">Materials to Generate</span>
                <div className="flex flex-wrap items-center gap-2">
                  {[
                    { key: "SHORT_LESSON", label: "Short Lesson" },
                    { key: "SLIDES", label: "Slides" },
                    { key: "CODE_EXAMPLES", label: "Code Examples" },
                  ].map((item) => {
                    const active = formats.includes(item.key);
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
                  {formats.includes("SLIDES") && (
                    <label className="ml-2 inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 dark:text-slate-300">
                      Slides:
                      <input
                        type="number"
                        min={1}
                        max={15}
                        value={slideCount}
                        onChange={(e) => setSlideCount(Math.max(1, Math.min(15, Number(e.target.value) || 5)))}
                        className="w-16 rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs dark:border-white/10 dark:bg-slate-900 dark:text-white"
                      />
                    </label>
                  )}
                  {formats.includes("CODE_EXAMPLES") && (
                    <label className="ml-2 inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 dark:text-slate-300">
                      Code examples:
                      <input
                        type="number"
                        min={1}
                        max={8}
                        value={codeExampleCount}
                        onChange={(e) => setCodeExampleCount(Math.max(1, Math.min(8, Number(e.target.value) || 2)))}
                        className="w-16 rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs dark:border-white/10 dark:bg-slate-900 dark:text-white"
                      />
                    </label>
                  )}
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

              <div className="flex justify-end gap-2">
                <button
                  type="submit"
                  disabled={busy}
                  className="inline-flex items-center gap-2 rounded-xl bg-teal-700 px-5 py-2.5 text-sm font-bold text-white hover:bg-teal-800 disabled:opacity-50"
                >
                  {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                  {busy ? "Generating lesson materials…" : "Generate for review"}
                </button>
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
                    onClick={() => setHasReviewDraft(false)}
                    className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-bold text-slate-700 hover:bg-slate-50 dark:border-white/15 dark:bg-slate-900 dark:text-slate-200"
                  >
                    Discard Draft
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
          </div>
        )}
      </div>
    </main>
  );
}
