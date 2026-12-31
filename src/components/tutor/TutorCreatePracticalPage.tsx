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
  RefreshCw,
  Save,
  Sparkles,
  Upload,
} from "lucide-react";
import ThemeToggle from "@/components/ThemeToggle";
import TutorLLMSelector from "@/components/tutor/TutorLLMSelector";
import AIGenerationProgress from "@/components/AIGenerationProgress";

type ClassroomOption = { id: string; name: string; subject: string };
type LessonOption = { id: string; title: string; isPublished: boolean };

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

type GeneratedDraft = {
  title: string;
  topicFolder: string;
  summary: string;
  questions: GeneratedQuestion[];
};

export default function TutorCreatePracticalPage({
  classrooms,
  lessons,
}: {
  classrooms: ClassroomOption[];
  lessons: LessonOption[];
}) {
  const router = useRouter();
  const [sourceMode, setSourceMode] = useState<"ai" | "upload">("ai");

  // Shared Practical Settings
  const [practicalTitle, setPracticalTitle] = useState("");
  const [status, setStatus] = useState<"DRAFT" | "PUBLISHED">("DRAFT");
  const [solutionsReleased, setSolutionsReleased] = useState(false);
  const [classroomIds, setClassroomIds] = useState<string[]>([]);

  // Shared feedback
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  // AI Generation State
  const [topic, setTopic] = useState("");
  const [difficulty, setDifficulty] = useState("Intermediate");
  const [count, setCount] = useState(5);
  const [instructions, setInstructions] = useState("");
  const [lessonIds, setLessonIds] = useState<string[]>([]);
  const [generating, setGenerating] = useState(false);
  const [draft, setDraft] = useState<GeneratedDraft | null>(null);
  const [approvedSet, setApprovedSet] = useState<Set<number>>(new Set());

  const [currentIndex, setCurrentIndex] = useState(0);
  const [completedCount, setCompletedCount] = useState(0);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [progressMessage, setProgressMessage] = useState("");
  const abortRef = useRef<AbortController | null>(null);

  // Manual ZIP Upload State
  const [uploadFile, setUploadFile] = useState<File | null>(null);

  useEffect(() => {
    if (!generating) return;
    const started = Date.now();
    const timer = window.setInterval(() => {
      setElapsedSeconds(Math.floor((Date.now() - started) / 1000));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [generating]);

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

  async function runGeneration(resumeFromExisting: boolean) {
    const effectiveTopic = (topic || practicalTitle).trim();
    if (!effectiveTopic) {
      setError("Please enter a topic or practical title.");
      return;
    }

    const total = Math.max(1, Math.min(5, Number(count) || 5));
    const existingQuestions: GeneratedQuestion[] = resumeFromExisting && draft ? [...draft.questions] : [];
    const startIdx = existingQuestions.length + 1;
    if (startIdx > total) return;

    const controller = new AbortController();
    abortRef.current = controller;

    setGenerating(true);
    setError("");
    setElapsedSeconds(0);
    setCompletedCount(existingQuestions.length);

    let workingTitle = resumeFromExisting && draft ? draft.title : practicalTitle.trim() || effectiveTopic;
    let workingFolder = resumeFromExisting && draft ? draft.topicFolder : "";
    let workingSummary = resumeFromExisting && draft ? draft.summary : "";

    if (!resumeFromExisting) {
      setDraft(null);
      setApprovedSet(new Set());
    }

    try {
      for (let i = startIdx; i <= total; i += 1) {
        if (controller.signal.aborted) break;
        setCurrentIndex(i);
        setProgressMessage(`Generating question ${i} of ${total} (code, solution & test cases)…`);

        const res = await fetch("/api/tutor/practicals/generate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({
            topic: effectiveTopic,
            questionIndex: i,
            totalQuestions: total,
            difficulty,
            instructions: instructions.trim(),
            lessonIds,
            existingTitles: existingQuestions.map((q) => q.title),
          }),
        });

        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || `Failed to generate question ${i}.`);

        if (i === 1 || !workingFolder) {
          workingTitle = practicalTitle.trim() || data.title || workingTitle;
          workingFolder = data.topicFolder || workingFolder;
          workingSummary = data.summary || workingSummary;
          if (!practicalTitle.trim() && data.title) setPracticalTitle(data.title);
        }

        existingQuestions.push(data.question as GeneratedQuestion);
        setCompletedCount(existingQuestions.length);
        setDraft({
          title: workingTitle,
          topicFolder: workingFolder,
          summary: workingSummary,
          questions: [...existingQuestions],
        });
      }
      if (!controller.signal.aborted) {
        setProgressMessage(`All ${total} questions generated.`);
      }
    } catch (err) {
      if ((err as Error)?.name === "AbortError") {
        setProgressMessage("Generation stopped. Completed questions were kept below.");
      } else {
        setError(err instanceof Error ? err.message : "AI generation failed.");
      }
    } finally {
      setGenerating(false);
      abortRef.current = null;
    }
  }

  async function handleSaveAiPractical() {
    if (!draft) return;
    const approvedQuestions = draft.questions
      .filter((q) => approvedSet.has(q.orderIndex))
      .map((q, idx) => ({ ...q, orderIndex: idx + 1 }));
    if (approvedQuestions.length === 0) {
      setError("Please approve at least one generated question before saving.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      const res = await fetch("/api/tutor/practicals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: practicalTitle.trim() || draft.title,
          topicFolder: draft.topicFolder,
          summary: draft.summary,
          questions: approvedQuestions,
          classroomIds,
          status,
          solutionsReleased,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not save practical.");
      router.push("/tutor/practicals");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save practical.");
      setSaving(false);
    }
  }

  async function handleUploadZip(e: React.FormEvent) {
    e.preventDefault();
    if (!uploadFile) {
      setError("Please select a .zip file to upload.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      const fd = new FormData();
      fd.append("file", uploadFile);
      if (practicalTitle.trim()) fd.append("title", practicalTitle.trim());
      fd.append("status", status);
      fd.append("solutionsReleased", String(solutionsReleased));
      if (classroomIds.length > 0) fd.append("classroomIds", classroomIds.join(","));

      const res = await fetch("/api/tutor/practicals/import", { method: "POST", body: fd });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "ZIP import failed.");
      router.push("/tutor/practicals");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "ZIP import failed.");
      setSaving(false);
    }
  }

  const targetTotal = Math.max(1, Math.min(5, Number(count) || 5));
  const progressPercent = generating
    ? Math.min(96, ((completedCount + 0.35) / targetTotal) * 100)
    : draft
      ? Math.round((draft.questions.length / targetTotal) * 100)
      : 0;
  const hasRemaining = Boolean(draft && !generating && draft.questions.length < targetTotal);

  return (
    <main className="min-h-screen bg-[#f5f7f2] dark:bg-[#101a1a]">
      <header className="sticky top-0 z-20 border-b border-gray-200 bg-white/85 backdrop-blur-xl dark:border-white/10 dark:bg-[#172625]/90">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
          <Link
            href="/tutor/practicals"
            className="inline-flex items-center gap-2 text-sm font-semibold text-gray-600 hover:text-teal-700 dark:text-slate-300 dark:hover:text-teal-300"
          >
            <ArrowLeft className="h-4 w-4" /> Coding Practicals
          </Link>
          <span className="font-bold text-gray-900 dark:text-white">Create Practical</span>
          <ThemeToggle />
        </div>
      </header>

      <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
        <section className="rounded-3xl border border-teal-400/50 bg-gradient-to-br from-teal-100 via-white to-cyan-100 p-6 dark:border-teal-300/15 dark:from-[#153d37] dark:via-slate-800 dark:to-[#153444]">
          <p className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-[.16em] text-teal-800 dark:text-teal-300">
            <Code2 className="h-4 w-4" /> Tutor space
          </p>
          <h1 className="mt-1 text-3xl font-black tracking-tight text-slate-900 dark:text-white">
            Create Coding Practical
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-slate-700 dark:text-slate-300">
            Configure classroom assignments, publish status, and solution visibility, then build the practical either by generating questions with AI or uploading an existing <code className="rounded bg-black/10 px-1 py-0.5 text-xs">Practical_NN.zip</code> archive.
          </p>
        </section>

        {error && (
          <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-semibold text-red-700 dark:border-red-300/20 dark:bg-red-950/40 dark:text-red-200">
            {error}
          </div>
        )}

        {/* Shared Practical Settings */}
        <section className="grid gap-6 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm dark:border-white/10 dark:bg-slate-800 lg:grid-cols-2">
          <div className="space-y-4">
            <h2 className="text-base font-black text-slate-900 dark:text-white">1. Practical Settings</h2>
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-200">
                Practical Title {sourceMode === "upload" ? "(optional override)" : ""}
              </label>
              <input
                value={practicalTitle}
                onChange={(e) => setPracticalTitle(e.target.value)}
                placeholder="e.g. Practical 6 - Hash Table"
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 dark:border-white/15 dark:bg-slate-900 dark:text-white"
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

          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-200">
              Assign to classrooms{classroomIds.length > 0 ? ` · ${classroomIds.length} selected` : ""}
            </label>
            {classrooms.length === 0 ? (
              <p className="mt-1.5 rounded-xl border border-dashed border-slate-300 p-4 text-xs text-slate-500 dark:border-white/15 dark:text-slate-400">
                No classrooms created yet. You can assign classrooms later.
              </p>
            ) : (
              <div className="mt-1.5 max-h-40 space-y-1 overflow-y-auto rounded-2xl border border-slate-300 bg-slate-50/70 p-3 dark:border-white/15 dark:bg-slate-900/60">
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
        </section>

        {/* Source Mode Switcher */}
        <section className="space-y-6 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm dark:border-white/10 dark:bg-slate-800">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-base font-black text-slate-900 dark:text-white">2. Add Questions &amp; Solutions</h2>
            <div className="inline-flex rounded-xl border border-slate-300 bg-slate-100 p-1 dark:border-white/15 dark:bg-slate-900">
              <button
                type="button"
                onClick={() => setSourceMode("ai")}
                className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-bold transition ${
                  sourceMode === "ai"
                    ? "bg-teal-700 text-white shadow-sm"
                    : "text-slate-600 hover:text-slate-900 dark:text-slate-300"
                }`}
              >
                <Sparkles className="h-3.5 w-3.5" /> Generate with AI
              </button>
              <button
                type="button"
                onClick={() => setSourceMode("upload")}
                className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-bold transition ${
                  sourceMode === "upload"
                    ? "bg-teal-700 text-white shadow-sm"
                    : "text-slate-600 hover:text-slate-900 dark:text-slate-300"
                }`}
              >
                <Upload className="h-3.5 w-3.5" /> Upload ZIP
              </button>
            </div>
          </div>

          {sourceMode === "ai" ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void runGeneration(false);
              }}
              className="grid gap-6 lg:grid-cols-2"
            >
              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-200">Topic</label>
                  <input
                    required
                    value={topic}
                    onChange={(e) => setTopic(e.target.value)}
                    placeholder="e.g. Hash Tables, Dynamic Programming"
                    className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 dark:border-white/15 dark:bg-slate-900 dark:text-white"
                  />
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-200">
                      Number of questions (1–5)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={5}
                      value={count}
                      onChange={(e) => setCount(Number(e.target.value))}
                      className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 dark:border-white/15 dark:bg-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-200">Difficulty</label>
                    <select
                      value={difficulty}
                      onChange={(e) => setDifficulty(e.target.value)}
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
                    rows={4}
                    value={instructions}
                    onChange={(e) => setInstructions(e.target.value)}
                    placeholder="e.g. Include edge cases for empty arrays, duplicate values, and large inputs. Follow wishful-thinking helper style."
                    className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 dark:border-white/15 dark:bg-slate-900 dark:text-white"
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
                      Reference lessons (optional){lessonIds.length > 0 ? ` · ${lessonIds.length} selected` : ""}
                    </label>
                    <div className="mt-1.5 max-h-64 space-y-3 overflow-y-auto rounded-2xl border border-slate-300 bg-slate-50/70 p-3 dark:border-white/15 dark:bg-slate-900/60">
                      {lessonGroups.map((group) => (
                        <div key={group.key} className="space-y-1.5">
                          <span className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider ${group.badge}`}>
                            {group.label} ({group.items.length})
                          </span>
                          <div className="space-y-1">
                            {group.items.map((l) => {
                              const active = lessonIds.includes(l.id);
                              return (
                                <label
                                  key={l.id}
                                  className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-xs font-semibold text-slate-800 transition hover:bg-white dark:text-slate-200 dark:hover:bg-white/5"
                                >
                                  <input
                                    type="checkbox"
                                    checked={active}
                                    onChange={() =>
                                      setLessonIds((curr) =>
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
                  <p className="rounded-2xl border border-dashed border-slate-300 p-4 text-xs text-slate-500 dark:border-white/15 dark:text-slate-400">
                    No lessons found to attach as reference context. You can still generate directly from the topic above.
                  </p>
                )}

                <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
                  <Link
                    href="/tutor/practicals"
                    className="rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-bold text-slate-700 hover:bg-slate-50 dark:border-white/15 dark:text-slate-200 dark:hover:bg-white/5"
                  >
                    Cancel
                  </Link>
                  {hasRemaining && (
                    <button
                      type="button"
                      onClick={() => void runGeneration(true)}
                      className="inline-flex items-center gap-2 rounded-xl border border-teal-600 bg-white px-4 py-2.5 text-sm font-bold text-teal-800 hover:bg-teal-50 dark:border-teal-400/40 dark:bg-slate-900 dark:text-teal-200"
                    >
                      <RefreshCw className="h-4 w-4" />
                      Continue ({draft!.questions.length}/{targetTotal})
                    </button>
                  )}
                  <button
                    type="submit"
                    disabled={generating}
                    className="inline-flex items-center gap-2 rounded-xl bg-teal-700 px-5 py-2.5 text-sm font-bold text-white hover:bg-teal-800 disabled:opacity-50"
                  >
                    {generating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                    {generating ? `Generating q${currentIndex}/${targetTotal}…` : draft ? "Regenerate All" : "Generate Questions"}
                  </button>
                </div>
              </div>
            </form>
          ) : (
            <form onSubmit={handleUploadZip} className="space-y-4">
              <p className="text-xs text-slate-600 dark:text-slate-300">
                Upload a <code className="rounded bg-slate-100 px-1 dark:bg-white/10">.zip</code> matching <code className="rounded bg-slate-100 px-1 dark:bg-white/10">Practical_NN/</code> (with <code className="rounded bg-slate-100 px-1 dark:bg-white/10">Exercises/</code> and <code className="rounded bg-slate-100 px-1 dark:bg-white/10">Solutions/</code>) or a single topic folder like <code className="rounded bg-slate-100 px-1 dark:bg-white/10">1BinarySearch/</code>. Up to 100 MB (bloat folders like <code className="rounded bg-slate-100 px-1 dark:bg-white/10">node_modules/</code> are ignored automatically).
              </p>
              <input
                type="file"
                accept=".zip"
                required
                onChange={(e) => setUploadFile(e.target.files?.[0] ?? null)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm dark:border-white/15 dark:bg-slate-900 dark:text-white"
              />
              <div className="flex flex-wrap justify-end gap-2 pt-2">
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
                  {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
                  {saving ? "Importing…" : `Create Practical (${status === "PUBLISHED" ? "Published" : "Draft"})`}
                </button>
              </div>
            </form>
          )}
        </section>

        {sourceMode === "ai" && generating && (
          <AIGenerationProgress
            title={`Generating Question ${currentIndex} of ${targetTotal}…`}
            progressPercent={progressPercent}
            elapsedSeconds={elapsedSeconds}
            progressMessage={progressMessage}
            onAbort={() => abortRef.current?.abort()}
          />
        )}

        {sourceMode === "ai" && draft && (() => {
          const approvedCount = draft.questions.filter((q) => approvedSet.has(q.orderIndex)).length;
          return (
            <section className="space-y-5 rounded-3xl border border-teal-300/60 bg-white p-6 shadow-sm dark:border-teal-400/20 dark:bg-slate-800">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <p className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-teal-700 dark:text-teal-300">
                    <Code2 className="h-4 w-4" /> Review &amp; Approve ({approvedCount}/{draft.questions.length} approved)
                  </p>
                  <h2 className="mt-1 text-2xl font-black text-slate-900 dark:text-white">
                    {practicalTitle.trim() || draft.title}
                  </h2>
                  <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    Folder: {draft.topicFolder}/ · {status === "PUBLISHED" ? "Will publish immediately" : "Will save as Draft"} · {solutionsReleased ? "Solutions Released" : "Solutions Locked"}
                  </p>
                  <p className="mt-1 text-sm text-slate-700 dark:text-slate-300">{draft.summary}</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={generating || draft.questions.length === 0}
                    onClick={() => setApprovedSet(new Set(draft.questions.map((q) => q.orderIndex)))}
                    className="rounded-xl border border-emerald-500/50 bg-emerald-50 px-3.5 py-2.5 text-xs font-bold text-emerald-800 hover:bg-emerald-100 disabled:opacity-50 dark:border-emerald-400/30 dark:bg-emerald-400/15 dark:text-emerald-200"
                  >
                    Approve All
                  </button>
                  <button
                    type="button"
                    disabled={saving || generating || approvedCount === 0}
                    onClick={() => void handleSaveAiPractical()}
                    className="inline-flex items-center gap-2 rounded-xl bg-teal-700 px-5 py-2.5 text-sm font-bold text-white hover:bg-teal-800 disabled:opacity-50"
                  >
                    {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                    {saving ? "Saving…" : `Save ${approvedCount} Approved (${status === "PUBLISHED" ? "Published" : "Draft"})`}
                  </button>
                </div>
              </div>

              <div className="space-y-4">
                {draft.questions.map((q) => {
                  const isApproved = approvedSet.has(q.orderIndex);
                  return (
                    <div
                      key={q.orderIndex}
                      className={`rounded-2xl border p-4 transition ${
                        isApproved
                          ? "border-emerald-400 bg-emerald-50/40 dark:border-emerald-400/40 dark:bg-emerald-950/20"
                          : "border-slate-200 bg-slate-50/70 dark:border-white/10 dark:bg-slate-900/50"
                      }`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-base font-black text-slate-900 dark:text-white">
                              q{q.orderIndex}: {q.title}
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
                          <p className="mt-1 whitespace-pre-line text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                            {q.prompt}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              setApprovedSet((curr) => {
                                const next = new Set(curr);
                                if (next.has(q.orderIndex)) next.delete(q.orderIndex);
                                else next.add(q.orderIndex);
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
                              setApprovedSet((curr) => {
                                const next = new Set(curr);
                                next.delete(q.orderIndex);
                                return next;
                              });
                              setDraft((curr) =>
                                curr
                                  ? { ...curr, questions: curr.questions.filter((x) => x.orderIndex !== q.orderIndex) }
                                  : null,
                              );
                            }}
                            className="rounded-lg border border-red-200 px-3 py-1.5 text-xs font-bold text-red-700 hover:bg-red-50 dark:border-red-300/30 dark:text-red-300"
                          >
                            Reject
                          </button>
                        </div>
                      </div>
                      <div className="mt-3 grid gap-3 lg:grid-cols-2">
                        <div>
                          <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                            Starter (Exercises/…/q{q.orderIndex}/code.js)
                          </p>
                          <pre className="mt-1 max-h-48 overflow-auto rounded-xl bg-slate-900 p-3 text-xs text-teal-200">
                            <code>{q.starterCode}</code>
                          </pre>
                        </div>
                        <div>
                          <p className="text-[11px] font-extrabold uppercase tracking-wider text-indigo-700 dark:text-indigo-300">
                            Solution (Solutions/…/q{q.orderIndex}/code.js)
                          </p>
                          <pre className="mt-1 max-h-48 overflow-auto rounded-xl bg-slate-950 p-3 text-xs text-emerald-200">
                            <code>{q.solutionCode}</code>
                          </pre>
                        </div>
                      </div>
                      <details className="mt-3">
                        <summary className="cursor-pointer text-xs font-bold text-teal-700 dark:text-teal-300">
                          View testcases.js
                        </summary>
                        <pre className="mt-1 max-h-48 overflow-auto rounded-xl bg-slate-950 p-3 text-xs text-sky-200">
                          <code>{q.testcasesCode}</code>
                        </pre>
                      </details>
                    </div>
                  );
                })}
              </div>
            </section>
          );
        })()}
      </div>
    </main>
  );
}
