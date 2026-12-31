"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Code2, Loader2, RefreshCw, Save, Sparkles } from "lucide-react";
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

export default function TutorPracticalGeneratePage({
  classrooms,
  lessons,
}: {
  classrooms: ClassroomOption[];
  lessons: LessonOption[];
}) {
  const router = useRouter();
  const [topic, setTopic] = useState("");
  const [difficulty, setDifficulty] = useState("Intermediate");
  const [count, setCount] = useState(5);
  const [instructions, setInstructions] = useState("");
  const [lessonIds, setLessonIds] = useState<string[]>([]);
  const [classroomIds, setClassroomIds] = useState<string[]>([]);
  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [draft, setDraft] = useState<GeneratedDraft | null>(null);

  // Per-question live progress state
  const [currentIndex, setCurrentIndex] = useState(0);
  const [completedCount, setCompletedCount] = useState(0);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [progressMessage, setProgressMessage] = useState("");
  const abortRef = useRef<AbortController | null>(null);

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
    if (!topic.trim()) {
      setError("Please enter a topic.");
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

    let workingTitle = resumeFromExisting && draft ? draft.title : topic.trim();
    let workingFolder = resumeFromExisting && draft ? draft.topicFolder : "";
    let workingSummary = resumeFromExisting && draft ? draft.summary : "";

    if (!resumeFromExisting) {
      setDraft(null);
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
            topic: topic.trim(),
            questionIndex: i,
            totalQuestions: total,
            difficulty,
            instructions: instructions.trim(),
            lessonIds,
            existingTitles: existingQuestions.map((q) => q.title),
          }),
        });

        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(data.error || `Failed to generate question ${i}.`);
        }

        if (i === 1 || !workingFolder) {
          workingTitle = data.title || workingTitle;
          workingFolder = data.topicFolder || workingFolder;
          workingSummary = data.summary || workingSummary;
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

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    void runGeneration(false);
  }

  function handleStop() {
    abortRef.current?.abort();
  }

  async function handleSave() {
    if (!draft || draft.questions.length === 0) return;
    setSaving(true);
    setError("");
    try {
      const res = await fetch("/api/tutor/practicals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: draft.title,
          topicFolder: draft.topicFolder,
          summary: draft.summary,
          questions: draft.questions,
          classroomIds,
          status: "DRAFT",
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
          <span className="font-bold text-gray-900 dark:text-white">Generate Practical with AI</span>
          <ThemeToggle />
        </div>
      </header>

      <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
        <section className="rounded-3xl border border-teal-400/50 bg-gradient-to-br from-teal-100 via-white to-cyan-100 p-6 dark:border-teal-300/15 dark:from-[#153d37] dark:via-slate-800 dark:to-[#153444]">
          <p className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-[.16em] text-teal-800 dark:text-teal-300">
            <Sparkles className="h-4 w-4" /> AI Practical Studio
          </p>
          <h1 className="mt-1 text-3xl font-black tracking-tight text-slate-900 dark:text-white">
            Generate Coding Practical with AI
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-slate-700 dark:text-slate-300">
            Pick reference lessons and generate a complete <code className="rounded bg-black/10 px-1 py-0.5 text-xs">Practical_NN</code> set one question at a time with starter <code className="rounded bg-black/10 px-1 py-0.5 text-xs">code.js</code>, commented solutions, and <code className="rounded bg-black/10 px-1 py-0.5 text-xs">testcases.js</code>.
          </p>
        </section>

        {error && (
          <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-semibold text-red-700 dark:border-red-300/20 dark:bg-red-950/40 dark:text-red-200">
            {error}
          </div>
        )}

        <form
          onSubmit={handleSubmit}
          className="grid gap-6 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm dark:border-white/10 dark:bg-slate-800 lg:grid-cols-2"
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
                      <span
                        className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider ${group.badge}`}
                      >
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
                {generating ? `Generating q${currentIndex}/${targetTotal}…` : draft ? "Regenerate All" : "Generate Practical"}
              </button>
            </div>
          </div>
        </form>

        {generating && (
          <AIGenerationProgress
            title={`Generating Question ${currentIndex} of ${targetTotal}…`}
            progressPercent={progressPercent}
            elapsedSeconds={elapsedSeconds}
            progressMessage={progressMessage}
            onAbort={handleStop}
          />
        )}

        {draft && (
          <section className="space-y-5 rounded-3xl border border-teal-300/60 bg-white p-6 shadow-sm dark:border-teal-400/20 dark:bg-slate-800">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-teal-700 dark:text-teal-300">
                  <Code2 className="h-4 w-4" /> Generated Draft Preview ({draft.questions.length}/{targetTotal})
                </p>
                <h2 className="mt-1 text-2xl font-black text-slate-900 dark:text-white">{draft.title}</h2>
                <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  Folder: {draft.topicFolder}/ · {draft.questions.length} question{draft.questions.length === 1 ? "" : "s"}
                </p>
                <p className="mt-1 text-sm text-slate-700 dark:text-slate-300">{draft.summary}</p>
              </div>
              <button
                type="button"
                disabled={saving || generating}
                onClick={() => void handleSave()}
                className="inline-flex items-center gap-2 rounded-xl bg-teal-700 px-5 py-2.5 text-sm font-bold text-white hover:bg-teal-800 disabled:opacity-50"
              >
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                {saving ? "Saving…" : "Save Draft Practical"}
              </button>
            </div>

            {classrooms.length > 0 && (
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-200">
                  Assign to classrooms (optional)
                </label>
                <div className="mt-1.5 flex flex-wrap gap-2">
                  {classrooms.map((c) => {
                    const checked = classroomIds.includes(c.id);
                    return (
                      <label
                        key={c.id}
                        className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-300 px-3 py-1.5 text-xs font-bold text-slate-800 dark:border-white/15 dark:text-slate-200"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setClassroomIds((curr) =>
                              checked ? curr.filter((x) => x !== c.id) : [...curr, c.id],
                            )
                          }
                          className="h-4 w-4 rounded accent-teal-700"
                        />
                        {c.name}
                      </label>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="space-y-4">
              {draft.questions.map((q) => (
                <div
                  key={q.orderIndex}
                  className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 dark:border-white/10 dark:bg-slate-900/50"
                >
                  <h3 className="text-base font-black text-slate-900 dark:text-white">
                    q{q.orderIndex}: {q.title}
                  </h3>
                  <p className="mt-1 whitespace-pre-line text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                    {q.prompt}
                  </p>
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
              ))}
            </div>
          </section>
        )}
      </div>
    </main>
  );
}
