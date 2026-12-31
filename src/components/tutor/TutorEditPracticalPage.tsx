"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Code2,
  Loader2,
  Lock,
  LockOpen,
  Plus,
  Save,
  Sparkles,
  Upload,
} from "lucide-react";
import ThemeToggle from "@/components/ThemeToggle";
import TutorLLMSelector from "@/components/tutor/TutorLLMSelector";
import AIGenerationProgress from "@/components/AIGenerationProgress";

type ClassroomOption = { id: string; name: string; subject: string };
type LessonOption = { id: string; title: string; isPublished: boolean };
type QuestionSummary = { id: string; orderIndex: number; title: string; functionSignature: string };

type GeneratedQuestion = {
  orderIndex: number;
  title: string;
  prompt: string;
  functionSignature: string;
  hints: string;
  examples: string;
  explanation: string;
  starterCode: string;
  solutionCode: string;
  testcasesCode: string;
};

type InitialPractical = {
  id: string;
  exerciseNumber: number;
  title: string;
  topicFolder: string;
  summary: string;
  status: "DRAFT" | "PUBLISHED";
  solutionsReleased: boolean;
  hasPdf: boolean;
  classroomIds: string[];
  questions: QuestionSummary[];
};

function fmtNum(n: number) {
  return String(Math.max(1, n)).padStart(2, "0");
}

export default function TutorEditPracticalPage({
  initial,
  classrooms,
  lessons = [],
}: {
  initial: InitialPractical;
  classrooms: ClassroomOption[];
  lessons?: LessonOption[];
}) {
  const router = useRouter();
  const [title, setTitle] = useState(initial.title);
  const [exerciseNumber, setExerciseNumber] = useState(initial.exerciseNumber);
  const [topicFolder, setTopicFolder] = useState(initial.topicFolder);
  const [summary, setSummary] = useState(initial.summary);
  const [status, setStatus] = useState<"DRAFT" | "PUBLISHED">(initial.status);
  const [solutionsReleased, setSolutionsReleased] = useState(initial.solutionsReleased);
  const [classroomIds, setClassroomIds] = useState<string[]>(initial.classroomIds);
  const [questions, setQuestions] = useState<QuestionSummary[]>(initial.questions);
  const [hasPdf, setHasPdf] = useState(initial.hasPdf);

  const [saving, setSaving] = useState(false);
  const [uploadingTarget, setUploadingTarget] = useState<"exercises" | "solutions" | "both" | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  // Append new questions via AI state
  const [aiDifficulty, setAiDifficulty] = useState("Intermediate");
  const [aiAddCount, setAiAddCount] = useState("1");
  const [aiInstructions, setAiInstructions] = useState("");
  const [aiLessonIds, setAiLessonIds] = useState<string[]>([]);
  const [aiGenerating, setAiGenerating] = useState(false);
  const [aiElapsed, setAiElapsed] = useState(0);
  const [aiCurrentIndex, setAiCurrentIndex] = useState(0);
  const [aiPreviews, setAiPreviews] = useState<GeneratedQuestion[]>([]);
  const [approvedPreviewIndexes, setApprovedPreviewIndexes] = useState<Set<number>>(new Set());
  const [aiError, setAiError] = useState("");
  const [aiNotice, setAiNotice] = useState("");
  const [addingQuestion, setAddingQuestion] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!aiGenerating) return;
    const started = Date.now();
    const timer = window.setInterval(() => {
      setAiElapsed(Math.floor((Date.now() - started) / 1000));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [aiGenerating]);

  const nextQuestionIndex = questions.reduce((m, q) => Math.max(m, q.orderIndex), 0) + 1;
  const clampedAddCount = Math.max(1, Math.min(10, Math.floor(Number(aiAddCount) || 1)));
  const finalTargetIndex = nextQuestionIndex + clampedAddCount - 1;

  const byTitle = (a: LessonOption, b: LessonOption) =>
    a.title.localeCompare(b.title, undefined, { numeric: true, sensitivity: "base" });
  const lessonGroups = [
    {
      key: "PUBLISHED",
      label: "Published",
      items: lessons.filter((l) => l.isPublished).sort(byTitle),
      badge: "bg-emerald-100 text-emerald-800 dark:bg-emerald-400/20 dark:text-emerald-200",
    },
    {
      key: "DRAFT",
      label: "Draft",
      items: lessons.filter((l) => !l.isPublished).sort(byTitle),
      badge: "bg-amber-100 text-amber-800 dark:bg-amber-400/20 dark:text-amber-200",
    },
  ].filter((g) => g.items.length > 0);

  async function handleGenerateNextQuestions(resume = false) {
    setAiGenerating(true);
    setAiElapsed(0);
    setError("");
    setNotice("");
    setAiError("");
    setAiNotice("");
    const collected: GeneratedQuestion[] = resume ? [...aiPreviews] : [];
    if (!resume) {
      setAiPreviews([]);
      setApprovedPreviewIndexes(new Set());
    }

    const controller = new AbortController();
    abortRef.current = controller;

    const totalToGenerate = clampedAddCount;
    const startOffset = collected.length;
    const totalPracticalQuestions = nextQuestionIndex + totalToGenerate - 1;

    try {
      for (let offset = startOffset; offset < totalToGenerate; offset += 1) {
        if (controller.signal.aborted) break;
        const qNum = nextQuestionIndex + offset;
        setAiCurrentIndex(qNum);

        const existingTitles = [
          ...questions.map((q) => q.title),
          ...collected.map((q) => q.title),
        ];
        const existingFunctionNames = collected
          .map((q) => {
            const m = (q.solutionCode || q.starterCode || "").match(/module\.exports\s*=\s*([A-Za-z_$][A-Za-z0-9_$]*)/);
            return m ? m[1] : "";
          })
          .filter(Boolean);

        const res = await fetch("/api/tutor/practicals/generate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({
            practicalId: initial.id,
            topic: title.trim() || topicFolder,
            questionIndex: qNum,
            totalQuestions: Math.min(20, totalPracticalQuestions),
            difficulty: aiDifficulty,
            instructions: aiInstructions.trim(),
            lessonIds: aiLessonIds,
            existingTitles,
            existingFunctionNames,
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || `Failed to generate q${qNum}.`);
        collected.push({ ...(data.question as GeneratedQuestion), orderIndex: qNum });
        setAiPreviews([...collected]);
      }
      if (!controller.signal.aborted && collected.length > 0) {
        setAiNotice(
          `Generated ${collected.length} question${collected.length === 1 ? "" : "s"} below — review and click Approve to add.`,
        );
      }
    } catch (err) {
      if ((err as Error)?.name === "AbortError") {
        setAiNotice("Generation stopped.");
      } else {
        const msg = err instanceof Error ? err.message : "Failed to generate questions.";
        setAiError(msg);
        setError(msg);
      }
    } finally {
      setAiGenerating(false);
      abortRef.current = null;
    }
  }

  async function handleAppendPreviewQuestions() {
    const approvedItems = aiPreviews.filter((p) => approvedPreviewIndexes.has(p.orderIndex));
    if (approvedItems.length === 0) {
      setError("Please approve at least one generated question before adding.");
      return;
    }
    setAddingQuestion(true);
    setError("");
    setNotice("");
    try {
      const added: QuestionSummary[] = [];
      for (const preview of approvedItems) {
        const res = await fetch(`/api/tutor/practicals/${initial.id}/questions`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(preview),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || `Could not add ${preview.title}.`);
        added.push(data.question as QuestionSummary);
      }
      setQuestions((curr) => [...curr, ...added]);
      setAiPreviews([]);
      setApprovedPreviewIndexes(new Set());
      setAiInstructions("");
      setNotice(
        added.length === 1
          ? `Added q${added[0].orderIndex}: ${added[0].title} to Practical_${fmtNum(exerciseNumber)}.`
          : `Added ${added.length} approved questions (q${added[0].orderIndex}–q${added[added.length - 1].orderIndex}) to Practical_${fmtNum(exerciseNumber)}.`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add questions.");
    } finally {
      setAddingQuestion(false);
    }
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) {
      setError("Title is required.");
      return;
    }
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const res = await fetch(`/api/tutor/practicals/${initial.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim(),
          exerciseNumber: Math.max(1, Number(exerciseNumber) || 1),
          topicFolder: topicFolder.trim() || title.trim(),
          summary: summary.trim(),
          status,
          solutionsReleased,
          classroomIds,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not save changes.");
      router.push("/tutor/practicals");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save changes.");
      setSaving(false);
    }
  }

  async function handleZipReplace(target: "exercises" | "solutions" | "both", file: File | null) {
    if (!file) return;
    setUploadingTarget(target);
    setError("");
    setNotice("");
    try {
      const fd = new FormData();
      fd.append("target", target);
      fd.append("file", file);
      const res = await fetch(`/api/tutor/practicals/${initial.id}/upload-zip`, {
        method: "POST",
        body: fd,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "ZIP upload failed.");
      setQuestions(data.questions ?? questions);
      if (data.topicFolder) setTopicFolder(data.topicFolder);
      if (typeof data.hasPdf === "boolean") setHasPdf(data.hasPdf);
      const label =
        target === "both" ? "Full Practical.zip" : target === "exercises" ? "Exercises.zip" : "Solutions.zip";
      setNotice(`Updated ${label} (${data.questionCount} question${data.questionCount === 1 ? "" : "s"}).`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "ZIP upload failed.");
    } finally {
      setUploadingTarget(null);
    }
  }

  return (
    <main className="min-h-screen bg-[#f5f7f2] dark:bg-[#101a1a]">
      <header className="sticky top-0 z-20 border-b border-gray-200 bg-white/85 backdrop-blur-xl dark:border-white/10 dark:bg-[#172625]/90">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-3 px-4 sm:px-6">
          <Link
            href="/tutor/practicals"
            className="inline-flex items-center gap-2 text-sm font-semibold text-gray-600 hover:text-teal-700 dark:text-slate-300 dark:hover:text-teal-300"
          >
            <ArrowLeft className="h-4 w-4" /> Coding Practicals
          </Link>
          <span className="truncate font-bold text-gray-900 dark:text-white">
            Edit Practical_{fmtNum(exerciseNumber)}
          </span>
          <ThemeToggle />
        </div>
      </header>

      <div className="mx-auto max-w-5xl space-y-6 px-4 py-8 sm:px-6">
        <section className="rounded-3xl border border-teal-400/50 bg-gradient-to-br from-teal-100 via-white to-cyan-100 p-6 dark:border-teal-300/15 dark:from-[#153d37] dark:via-slate-800 dark:to-[#153444]">
          <p className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-[.16em] text-teal-800 dark:text-teal-300">
            <Code2 className="h-4 w-4" /> Edit Coding Practical
          </p>
          <h1 className="mt-1 text-3xl font-black tracking-tight text-slate-900 dark:text-white">
            {title || `Practical_${fmtNum(exerciseNumber)}`}
          </h1>
          <p className="mt-1.5 text-sm text-slate-700 dark:text-slate-300">
            Update practical details, classroom assignments, visibility, solution release, or re-attach updated ZIP packages.
          </p>
        </section>

        {error && (
          <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-semibold text-red-700 dark:border-red-300/20 dark:bg-red-950/40 dark:text-red-200">
            {error}
          </div>
        )}
        {notice && (
          <div className="rounded-xl border border-teal-200 bg-teal-50 p-3 text-sm font-semibold text-teal-900 dark:border-teal-300/20 dark:bg-teal-300/10 dark:text-teal-100">
            {notice}
          </div>
        )}

        <form
          onSubmit={handleSave}
          className="grid gap-6 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm dark:border-white/10 dark:bg-slate-800 lg:grid-cols-2"
        >
          <div className="space-y-4">
            <h2 className="text-base font-black text-slate-900 dark:text-white">Practical Details</h2>
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-200">Practical Title</label>
              <input
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 dark:border-white/15 dark:bg-slate-900 dark:text-white"
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-200">Exercise Number</label>
                <input
                  type="number"
                  min={1}
                  value={exerciseNumber}
                  onChange={(e) => setExerciseNumber(Number(e.target.value))}
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 dark:border-white/15 dark:bg-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-200">Topic Folder Name</label>
                <input
                  value={topicFolder}
                  onChange={(e) => setTopicFolder(e.target.value)}
                  placeholder="e.g. HashTables"
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 dark:border-white/15 dark:bg-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-200">Summary (optional)</label>
              <textarea
                rows={2}
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                placeholder="Optional short description shown to students"
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 dark:border-white/15 dark:bg-slate-900 dark:text-white"
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-200">Visibility Status</label>
                <div className="mt-1.5 flex rounded-xl border border-slate-300 bg-slate-100 p-1 dark:border-white/15 dark:bg-slate-900">
                  <button
                    type="button"
                    onClick={() => setStatus("DRAFT")}
                    className={`flex-1 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                      status === "DRAFT"
                        ? "bg-amber-500 text-white shadow-sm"
                        : "text-slate-600 dark:text-slate-300"
                    }`}
                  >
                    Draft
                  </button>
                  <button
                    type="button"
                    onClick={() => setStatus("PUBLISHED")}
                    className={`flex-1 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                      status === "PUBLISHED"
                        ? "bg-emerald-600 text-white shadow-sm"
                        : "text-slate-600 dark:text-slate-300"
                    }`}
                  >
                    Published
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-200">Solutions</label>
                <div className="mt-1.5 flex rounded-xl border border-slate-300 bg-slate-100 p-1 dark:border-white/15 dark:bg-slate-900">
                  <button
                    type="button"
                    onClick={() => setSolutionsReleased(false)}
                    className={`inline-flex flex-1 items-center justify-center gap-1 rounded-lg px-2 py-1.5 text-xs font-bold transition ${
                      !solutionsReleased
                        ? "bg-slate-700 text-white shadow-sm"
                        : "text-slate-600 dark:text-slate-300"
                    }`}
                  >
                    <Lock className="h-3 w-3" /> Lock
                  </button>
                  <button
                    type="button"
                    onClick={() => setSolutionsReleased(true)}
                    className={`inline-flex flex-1 items-center justify-center gap-1 rounded-lg px-2 py-1.5 text-xs font-bold transition ${
                      solutionsReleased
                        ? "bg-indigo-600 text-white shadow-sm"
                        : "text-slate-600 dark:text-slate-300"
                    }`}
                  >
                    <LockOpen className="h-3 w-3" /> Release
                  </button>
                </div>
              </div>
            </div>
          </div>

          <div className="flex flex-col justify-between space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-200">
                Assign to classrooms{classroomIds.length > 0 ? ` · ${classroomIds.length} selected` : ""}
              </label>
              {classrooms.length === 0 ? (
                <p className="mt-1.5 rounded-xl border border-dashed border-slate-300 p-4 text-xs text-slate-500">
                  No classrooms available.
                </p>
              ) : (
                <div className="mt-1.5 max-h-56 space-y-1 overflow-y-auto rounded-2xl border border-slate-300 bg-slate-50/70 p-3 dark:border-white/15 dark:bg-slate-900/60">
                  {classrooms.map((c) => {
                    const checked = classroomIds.includes(c.id);
                    return (
                      <label
                        key={c.id}
                        className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-xs font-semibold text-slate-800 transition hover:bg-white dark:text-slate-200 dark:hover:bg-white/5"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setClassroomIds((curr) =>
                              checked ? curr.filter((x) => x !== c.id) : [...curr, c.id],
                            )
                          }
                          className="h-4 w-4 shrink-0 rounded accent-teal-700"
                        />
                        <span className="min-w-0 flex-1">{c.name}</span>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Link
                href="/tutor/practicals"
                className="rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-bold text-slate-700 hover:bg-slate-50 dark:border-white/15 dark:text-slate-200 dark:hover:bg-white/5"
              >
                Cancel
              </Link>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 rounded-xl bg-teal-700 px-5 py-2.5 text-sm font-bold text-white hover:bg-teal-800 disabled:opacity-50"
              >
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                {saving ? "Saving…" : "Save Changes"}
              </button>
            </div>
          </div>
        </form>

        {/* Add New Question to Existing Practical */}
        <section className="space-y-5 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm dark:border-white/10 dark:bg-slate-800">
          <div>
            <h2 className="inline-flex items-center gap-2 text-base font-black text-slate-900 dark:text-white">
              <Sparkles className="h-4 w-4 text-teal-600 dark:text-teal-300" />
              Add Questions with AI ({clampedAddCount === 1 ? `q${nextQuestionIndex}` : `q${nextQuestionIndex}–q${finalTargetIndex}`})
            </h2>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
              Generate a brand-new coding question (with starter code, solution, and test cases) and append it to this practical without touching existing questions.
            </p>
          </div>

          {questions.length > 0 && (
            <p className="inline-flex items-center rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-bold text-slate-700 dark:border-white/10 dark:bg-slate-900/60 dark:text-slate-200">
              {questions.length} {questions.length === 1 ? "question" : "questions"}
            </p>
          )}

          <div className="grid gap-5 lg:grid-cols-2">
            <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-200">
                    Questions to add (1–10)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={10}
                    inputMode="numeric"
                    value={aiAddCount}
                    onChange={(e) => {
                      const raw = e.target.value;
                      if (raw === "" || /^\d+$/.test(raw)) {
                        setAiAddCount(raw);
                      }
                    }}
                    onBlur={() => {
                      const n = Math.floor(Number(aiAddCount));
                      if (!Number.isFinite(n) || n < 1) setAiAddCount("1");
                      else if (n > 10) setAiAddCount("10");
                      else setAiAddCount(String(n));
                    }}
                    className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 dark:border-white/15 dark:bg-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-200">Difficulty</label>
                  <select
                    value={aiDifficulty}
                    onChange={(e) => setAiDifficulty(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-900 dark:border-white/15 dark:bg-slate-900 dark:text-white"
                  >
                    <option value="Beginner">Beginner</option>
                    <option value="Intermediate">Intermediate</option>
                    <option value="Advanced">Advanced</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-200">
                  Additional instructions (optional)
                </label>
                <textarea
                  rows={3}
                  value={aiInstructions}
                  onChange={(e) => setAiInstructions(e.target.value)}
                  placeholder="e.g. Focus on hash collision handling with separate chaining."
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 dark:border-white/15 dark:bg-slate-900 dark:text-white"
                />
              </div>

              <div className="pt-1">
                <TutorLLMSelector onError={(msg) => setError(msg)} />
              </div>
            </div>

            <div className="flex flex-col justify-between space-y-4">
              {lessons.length > 0 ? (
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-200">
                    Reference lessons (optional){aiLessonIds.length > 0 ? ` · ${aiLessonIds.length} selected` : ""}
                  </label>
                  <div className="mt-1.5 max-h-48 space-y-3 overflow-y-auto rounded-2xl border border-slate-300 bg-slate-50/70 p-3 dark:border-white/15 dark:bg-slate-900/60">
                    {lessonGroups.map((group) => (
                      <div key={group.key} className="space-y-1.5">
                        <span className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider ${group.badge}`}>
                          {group.label} ({group.items.length})
                        </span>
                        <div className="space-y-1">
                          {group.items.map((l) => {
                            const active = aiLessonIds.includes(l.id);
                            return (
                              <label
                                key={l.id}
                                className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-xs font-semibold text-slate-800 transition hover:bg-white dark:text-slate-200 dark:hover:bg-white/5"
                              >
                                <input
                                  type="checkbox"
                                  checked={active}
                                  onChange={() =>
                                    setAiLessonIds((curr) =>
                                      active ? curr.filter((x) => x !== l.id) : [...curr, l.id],
                                    )
                                  }
                                  className="h-4 w-4 shrink-0 rounded accent-teal-700"
                                />
                                <span className="min-w-0 flex-1">{l.title}</span>
                              </label>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <p className="rounded-xl border border-dashed border-slate-300 p-4 text-xs text-slate-500">
                  No lessons available as reference context.
                </p>
              )}

              <div className="flex flex-wrap justify-end gap-2">
                {!aiGenerating && aiPreviews.length > 0 && aiPreviews.length < clampedAddCount && (
                  <button
                    type="button"
                    onClick={() => void handleGenerateNextQuestions(true)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-teal-600 bg-white px-4 py-2.5 text-xs font-bold text-teal-800 hover:bg-teal-50 dark:border-teal-400/40 dark:bg-slate-900 dark:text-teal-200"
                  >
                    Continue ({aiPreviews.length}/{clampedAddCount})
                  </button>
                )}
                <button
                  type="button"
                  disabled={aiGenerating}
                  onClick={() => void handleGenerateNextQuestions(false)}
                  className="inline-flex items-center gap-2 rounded-xl bg-teal-700 px-4 py-2.5 text-xs font-bold text-white hover:bg-teal-800 disabled:opacity-50"
                >
                  {aiGenerating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                  {aiGenerating
                    ? `Generating q${aiCurrentIndex}…`
                    : aiPreviews.length > 0
                      ? `Regenerate ${clampedAddCount === 1 ? `q${nextQuestionIndex}` : `${clampedAddCount} Questions`}`
                      : `Generate ${clampedAddCount === 1 ? `q${nextQuestionIndex}` : `${clampedAddCount} Questions`}`}
                </button>
              </div>
            </div>
          </div>

          {aiGenerating && (
            <AIGenerationProgress
              title={`Generating q${aiCurrentIndex} (${aiPreviews.length + 1} of ${clampedAddCount})…`}
              progressPercent={Math.min(96, ((aiPreviews.length + 0.35) / clampedAddCount) * 100)}
              elapsedSeconds={aiElapsed}
              progressMessage="Generating starter code, solution, and test cases…"
              onAbort={() => abortRef.current?.abort()}
            />
          )}

          {aiError && (
            <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-semibold text-red-700 dark:border-red-300/20 dark:bg-red-950/40 dark:text-red-200">
              {aiError}
            </div>
          )}
          {aiNotice && (
            <div className="rounded-xl border border-teal-200 bg-teal-50 p-3 text-xs font-semibold text-teal-900 dark:border-teal-300/20 dark:bg-teal-300/10 dark:text-teal-100">
              {aiNotice}
            </div>
          )}

          {aiPreviews.length > 0 && (() => {
            const approvedCount = aiPreviews.filter((p) => approvedPreviewIndexes.has(p.orderIndex)).length;
            return (
              <div className="space-y-4 rounded-2xl border border-teal-300/60 bg-slate-50/70 p-4 dark:border-teal-400/25 dark:bg-slate-900/50">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="text-sm font-black text-slate-900 dark:text-white">
                    Review &amp; Approve ({approvedCount}/{aiPreviews.length} approved)
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={aiGenerating}
                      onClick={() => setApprovedPreviewIndexes(new Set(aiPreviews.map((p) => p.orderIndex)))}
                      className="rounded-xl border border-emerald-500/50 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-800 hover:bg-emerald-100 disabled:opacity-50 dark:border-emerald-400/30 dark:bg-emerald-400/15 dark:text-emerald-200"
                    >
                      Approve All
                    </button>
                    <button
                      type="button"
                      disabled={addingQuestion || aiGenerating || approvedCount === 0}
                      onClick={() => void handleAppendPreviewQuestions()}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
                    >
                      {addingQuestion ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
                      {addingQuestion
                        ? "Adding…"
                        : `Add ${approvedCount} Approved to Practical`}
                    </button>
                  </div>
                </div>

                {aiPreviews.map((pv) => {
                  const isApproved = approvedPreviewIndexes.has(pv.orderIndex);
                  return (
                    <div
                      key={pv.orderIndex}
                      className={`space-y-3 rounded-xl border p-4 transition ${
                        isApproved
                          ? "border-emerald-400 bg-emerald-50/40 dark:border-emerald-400/40 dark:bg-emerald-950/20"
                          : "border-slate-200 bg-white dark:border-white/10 dark:bg-slate-800/80"
                      }`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-base font-black text-slate-900 dark:text-white">
                              q{pv.orderIndex}: {pv.title}
                            </h3>
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider ${
                                isApproved
                                  ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-400/20 dark:text-emerald-200"
                                  : "bg-amber-100 text-amber-800 dark:bg-amber-400/20 dark:text-amber-200"
                              }`}
                            >
                              {isApproved ? "Approved" : "Pending review"}
                            </span>
                          </div>
                          <p className="mt-1 whitespace-pre-line text-xs text-slate-700 dark:text-slate-300">
                            {pv.prompt}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              setApprovedPreviewIndexes((curr) => {
                                const next = new Set(curr);
                                if (next.has(pv.orderIndex)) next.delete(pv.orderIndex);
                                else next.add(pv.orderIndex);
                                return next;
                              })
                            }
                            className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                              isApproved
                                ? "border border-emerald-500 bg-emerald-600 text-white"
                                : "border border-emerald-400 bg-white text-emerald-800 hover:bg-emerald-50 dark:bg-slate-800 dark:text-emerald-200"
                            }`}
                          >
                            {isApproved ? "Approved ✓" : "Approve"}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setApprovedPreviewIndexes((curr) => {
                                const next = new Set(curr);
                                next.delete(pv.orderIndex);
                                return next;
                              });
                              setAiPreviews((curr) => curr.filter((x) => x.orderIndex !== pv.orderIndex));
                            }}
                            className="rounded-lg border border-red-200 px-3 py-1.5 text-xs font-bold text-red-700 hover:bg-red-50 dark:border-red-300/30 dark:text-red-300"
                          >
                            Reject
                          </button>
                        </div>
                      </div>
                      <div className="grid gap-3 lg:grid-cols-2">
                        <div>
                          <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                            Starter (q{pv.orderIndex}/code.js)
                          </p>
                          <pre className="mt-1 max-h-48 overflow-auto rounded-xl bg-slate-900 p-3 text-xs text-teal-200">
                            <code>{pv.starterCode}</code>
                          </pre>
                        </div>
                        <div>
                          <p className="text-[11px] font-extrabold uppercase tracking-wider text-indigo-700 dark:text-indigo-300">
                            Solution (q{pv.orderIndex}/code.js)
                          </p>
                          <pre className="mt-1 max-h-48 overflow-auto rounded-xl bg-slate-950 p-3 text-xs text-emerald-200">
                            <code>{pv.solutionCode}</code>
                          </pre>
                        </div>
                      </div>
                      <details>
                        <summary className="cursor-pointer text-xs font-bold text-teal-700 dark:text-teal-300">
                          View testcases.js
                        </summary>
                        <pre className="mt-1 max-h-48 overflow-auto rounded-xl bg-slate-950 p-3 text-xs text-sky-200">
                          <code>{pv.testcasesCode}</code>
                        </pre>
                      </details>
                    </div>
                  );
                })}
              </div>
            );
          })()}
        </section>

        {/* Re-attach ZIP Packages */}
        <section className="space-y-4 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm dark:border-white/10 dark:bg-slate-800">
          <div>
            <h2 className="text-base font-black text-slate-900 dark:text-white">Re-attach ZIP Packages</h2>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
              Currently contains <strong>{questions.length}</strong> question{questions.length === 1 ? "" : "s"} ({fmtNum(exerciseNumber)}{topicFolder}/)
              {hasPdf ? " · README.pdf attached" : ""}. Upload a replacement ZIP below (up to 100 MB).
            </p>
          </div>

          <div className="grid gap-4 md:grid-cols-3">
            {(
              [
                {
                  target: "exercises" as const,
                  title: "Replace Exercises.zip",
                  desc: "Updates starter code.js & testcases.js (keeps existing solutions).",
                },
                {
                  target: "solutions" as const,
                  title: "Replace Solutions.zip",
                  desc: "Updates solution code.js (keeps existing exercises & tests).",
                },
                {
                  target: "both" as const,
                  title: "Replace Full Practical.zip",
                  desc: "Replaces both Exercises/ and Solutions/ together.",
                },
              ]
            ).map((slot) => {
              const busy = uploadingTarget === slot.target;
              return (
                <div
                  key={slot.target}
                  className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-slate-50/70 p-4 dark:border-white/10 dark:bg-slate-900/50"
                >
                  <div>
                    <h3 className="text-sm font-black text-slate-900 dark:text-white">{slot.title}</h3>
                    <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">{slot.desc}</p>
                  </div>
                  <label className="mt-4 inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-teal-600 bg-white px-3 py-2 text-xs font-bold text-teal-800 hover:bg-teal-50 dark:border-teal-400/40 dark:bg-slate-800 dark:text-teal-200">
                    {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
                    {busy ? "Uploading…" : "Choose .zip"}
                    <input
                      type="file"
                      accept=".zip"
                      disabled={uploadingTarget !== null}
                      className="sr-only"
                      onChange={(e) => {
                        const f = e.target.files?.[0] ?? null;
                        e.target.value = "";
                        void handleZipReplace(slot.target, f);
                      }}
                    />
                  </label>
                </div>
              );
            })}
          </div>
        </section>

      </div>
    </main>
  );
}
