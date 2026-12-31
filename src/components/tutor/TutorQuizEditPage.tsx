// Change history
// - 2026-12-23: Replaced the in-page quiz preview modal with navigation to a full-page student preview route using the current quiz draft.

"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Eye, Save, Trash2 } from "lucide-react";
import ThemeToggle from "@/components/ThemeToggle";
import TopicMultiSelectPanel from "@/components/tutor/TopicMultiSelectPanel";
import { saveQuizPreviewDraft } from "@/lib/quiz-preview";
import type { QuizQuestion } from "@/lib/quiz-types";

type QuestionBankOption = {
  id: string;
  name: string;
  moduleCode: string;
  status?: "PUBLISHED" | "DRAFT";
  questions: QuizQuestion[];
};

type ClassroomOption = {
  id: string;
  name: string;
  subject: string;
};

type AssignmentDraft = {
  isActive: boolean;
  availableFrom: string;
  availableUntil: string;
};

type InitialQuiz = {
  id: string;
  title: string;
  description: string;
  durationMinutes: number | null;
  questionCount: number | null;
  topicCounts: Record<string, number> | null;
  questionBankIds: string[];
  inlineQuestions: QuizQuestion[];
  classroomAssignments: Record<string, AssignmentDraft>;
};

type Props = {
  initialQuiz: InitialQuiz;
  banks: QuestionBankOption[];
  classrooms: ClassroomOption[];
};

function toDatetimeLocal(iso?: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export default function TutorQuizEditPage({ initialQuiz, banks, classrooms }: Props) {
  const router = useRouter();
  const [title, setTitle] = useState(initialQuiz.title);
  const [description, setDescription] = useState(initialQuiz.description);
  const [durationMinutes, setDurationMinutes] = useState(
    initialQuiz.durationMinutes ? String(initialQuiz.durationMinutes) : "",
  );
  const [questionCount, setQuestionCount] = useState(
    initialQuiz.questionCount ? String(initialQuiz.questionCount) : "",
  );
  const [topicCounts, setTopicCounts] = useState<Record<string, number>>(initialQuiz.topicCounts ?? {});
  const [questionBankIds, setQuestionBankIds] = useState<string[]>(initialQuiz.questionBankIds);
  const [classroomAssignments, setClassroomAssignments] = useState<Record<string, AssignmentDraft>>(() => {
    const formatted: Record<string, AssignmentDraft> = {};
    for (const [cid, cfg] of Object.entries(initialQuiz.classroomAssignments)) {
      formatted[cid] = {
        isActive: cfg.isActive,
        availableFrom: toDatetimeLocal(cfg.availableFrom),
        availableUntil: toDatetimeLocal(cfg.availableUntil),
      };
    }
    return formatted;
  });

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const effectivePool = useMemo(() => {
    const selectedBanks = banks.filter((b) => questionBankIds.includes(b.id));
    const seen = new Set<string>();
    const combined: QuizQuestion[] = [];
    for (const q of [...selectedBanks.flatMap((b) => b.questions), ...initialQuiz.inlineQuestions]) {
      if (seen.has(q.id)) continue;
      seen.add(q.id);
      combined.push(q);
    }
    return combined;
  }, [banks, questionBankIds, initialQuiz.inlineQuestions]);

  const topicSummary = useMemo(() => {
    const counts: Record<string, { active: number; total: number }> = {};
    for (const q of effectivePool) {
      const topic = q.topic.trim() || "General";
      if (!counts[topic]) counts[topic] = { active: 0, total: 0 };
      counts[topic].total += 1;
      if (q.isActive !== false) counts[topic].active += 1;
    }
    return counts;
  }, [effectivePool]);

  function previewQuiz() {
    if (effectivePool.length === 0) return;
    const previewTopicCounts: Record<string, number> = {};
    for (const [topic, count] of Object.entries(topicCounts)) {
      if (count > 0 && topicSummary[topic]) {
        previewTopicCounts[topic] = count;
      }
    }
    const parsedDuration = durationMinutes.trim() ? Number(durationMinutes) : null;
    const parsedQuestionCount = questionCount.trim() ? Number(questionCount) : null;
    saveQuizPreviewDraft("quiz", initialQuiz.id, {
      title,
      description,
      questions: effectivePool,
      durationMinutes:
        parsedDuration !== null && Number.isFinite(parsedDuration) ? parsedDuration : null,
      questionCount:
        parsedQuestionCount !== null && Number.isFinite(parsedQuestionCount)
          ? parsedQuestionCount
          : null,
      topicCounts: Object.keys(previewTopicCounts).length > 0 ? previewTopicCounts : null,
    });
    router.push(`/tutor/quizzes/${initialQuiz.id}/preview?draft=1&from=edit`);
  }

  async function saveQuiz(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const cleanTopicCounts: Record<string, number> = {};
      for (const [topic, count] of Object.entries(topicCounts)) {
        if (count > 0 && topicSummary[topic]) {
          cleanTopicCounts[topic] = count;
        }
      }

      const assignmentsPayload = Object.entries(classroomAssignments).map(([classroomId, cfg]) => ({
        classroomId,
        isActive: cfg.isActive,
        availableFrom: cfg.availableFrom ? new Date(cfg.availableFrom).toISOString() : null,
        availableUntil: cfg.availableUntil ? new Date(cfg.availableUntil).toISOString() : null,
      }));

      const response = await fetch(`/api/tutor/quizzes/${initialQuiz.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          description,
          durationMinutes: durationMinutes.trim() ? Number(durationMinutes) : null,
          questionCount: questionCount.trim() ? Number(questionCount) : null,
          topicCounts: Object.keys(cleanTopicCounts).length > 0 ? cleanTopicCounts : null,
          questionBankIds,
          classroomAssignments: assignmentsPayload,
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Could not update quiz.");
      router.push("/tutor/quizzes");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update quiz.");
    } finally {
      setBusy(false);
    }
  }

  async function deleteQuiz() {
    if (!window.confirm(`Delete quiz "${title}"? (Its associated question banks will remain intact.)`)) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`/api/tutor/quizzes/${initialQuiz.id}`, { method: "DELETE" });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Could not delete quiz.");
      router.push("/tutor/quizzes");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete quiz.");
      setBusy(false);
    }
  }

  return (
    <main className="min-h-screen bg-[#f5f7f2] dark:bg-[#101a1a]">
      <header className="sticky top-0 z-20 border-b border-gray-200 bg-white/85 backdrop-blur-xl dark:border-white/10 dark:bg-[#172625]/90">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
          <Link href="/tutor/quizzes" className="inline-flex items-center gap-2 text-sm font-semibold text-gray-600 hover:text-teal-700 dark:text-slate-300 dark:hover:text-teal-300">
            <ArrowLeft className="h-4 w-4" /> Quizzes
          </Link>
          <span className="font-bold text-gray-900 dark:text-white">Edit Quiz</span>
          <ThemeToggle />
        </div>
      </header>

      <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
        <section className="rounded-3xl border border-teal-400 bg-gradient-to-br from-teal-100 via-white to-cyan-100 p-6 dark:border-teal-300/15 dark:from-[#153d37] dark:via-slate-800 dark:to-[#153444]">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-sm font-extrabold uppercase tracking-[.16em] text-teal-900 dark:text-teal-300">
                Quiz Management
              </p>
              <h1 className="mt-1 text-3xl font-black tracking-tight text-gray-900 dark:text-white">
                Edit &ldquo;{title}&rdquo;
              </h1>
              <p className="mt-1 text-sm text-gray-700 dark:text-slate-300">
                Configure quiz settings, associated question banks, random question counts, and classroom assignments.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={effectivePool.length === 0}
                onClick={previewQuiz}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-white/15 dark:bg-slate-800 dark:text-slate-200"
              >
                <Eye className="h-4 w-4" /> Preview
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void deleteQuiz()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-white px-4 py-2.5 text-sm font-bold text-red-700 hover:bg-red-50 disabled:opacity-50 dark:border-red-300/30 dark:bg-slate-800 dark:text-red-300"
              >
                <Trash2 className="h-4 w-4" /> Delete quiz
              </button>
            </div>
          </div>
        </section>

        {error && <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-semibold text-red-700 dark:border-red-300/20 dark:bg-red-950/40 dark:text-red-200">{error}</div>}
        {notice && <div className="rounded-xl border border-teal-200 bg-teal-50 p-3 text-sm font-semibold text-teal-900 dark:border-teal-300/20 dark:bg-teal-300/10 dark:text-teal-100">{notice}</div>}

        <form onSubmit={saveQuiz} className="space-y-6">
          {/* 1. Quiz Details */}
          <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm dark:border-white/10 dark:bg-slate-800">
            <h2 className="mb-4 text-lg font-black text-navy dark:text-white">Quiz Details</h2>
            <div className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block text-sm font-bold text-slate-700 dark:text-slate-200">
                  Quiz name *
                  <input required maxLength={200} value={title} onChange={(e) => setTitle(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white" />
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <label className="block text-sm font-bold text-slate-700 dark:text-slate-200">
                    Duration (min)
                    <input type="number" min={1} max={300} value={durationMinutes} onChange={(e) => setDurationMinutes(e.target.value)} placeholder="No limit" className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white" />
                  </label>
                  <label className="block text-sm font-bold text-slate-700 dark:text-slate-200">
                    No. of random questions
                    <input type="number" min={1} max={200} value={questionCount} onChange={(e) => setQuestionCount(e.target.value)} placeholder="All active" className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white" />
                  </label>
                </div>
              </div>
              <label className="block text-sm font-bold text-slate-700 dark:text-slate-200">
                Description
                <textarea rows={2} maxLength={1000} value={description} onChange={(e) => setDescription(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white" />
              </label>
            </div>
          </section>

          {/* 2. Question Bank Selection & Per-Topic Random Counts */}
          <section className="space-y-4 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm dark:border-white/10 dark:bg-slate-800">
            <div>
              <h2 className="text-lg font-black text-navy dark:text-white">Select Question Bank(s) *</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Choose the question bank(s) this quiz draws active questions from.
              </p>
            </div>
            {(() => {
              const selectableBanks = banks.filter((b) => {
                const active = b.questions.filter((q) => q.isActive !== false).length;
                return b.status !== "DRAFT" && active > 0;
              });
              if (selectableBanks.length === 0) {
                return (
                  <p className="rounded-xl border border-dashed border-slate-300 p-4 text-xs text-slate-500">
                    No published question banks with active questions available.
                  </p>
                );
              }
              return (
                <div className="max-h-60 space-y-1.5 overflow-y-auto rounded-2xl border border-slate-200 p-3 dark:border-white/10">
                  {selectableBanks.map((b) => {
                    const active = b.questions.filter((q) => q.isActive !== false).length;
                    const checked = questionBankIds.includes(b.id);
                    const isUnavailable = b.status === "DRAFT" || active === 0;
                    return (
                      <label
                        key={b.id}
                        className={`flex items-center justify-between gap-2 rounded-xl px-3 py-2 hover:bg-slate-50 dark:hover:bg-white/5 ${isUnavailable ? "cursor-not-allowed opacity-70" : "cursor-pointer"}`}
                      >
                        <span className="flex items-center gap-2.5 text-sm text-slate-800 dark:text-slate-200">
                          <input
                            type="checkbox"
                            checked={checked}
                            disabled={isUnavailable && !checked}
                            onChange={() =>
                              setQuestionBankIds((curr) =>
                                checked ? curr.filter((id) => id !== b.id) : [...curr, b.id],
                              )
                            }
                            className="rounded accent-teal-700"
                          />
                          <span className="rounded bg-sky-100 px-2 py-0.5 text-[11px] font-bold text-sky-900 dark:bg-sky-300/15 dark:text-sky-200">{b.moduleCode}</span>
                          <span className="font-semibold">{b.name}</span>
                          {b.status === "DRAFT" && (
                            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800 dark:bg-amber-400/20 dark:text-amber-200">Draft</span>
                          )}
                        </span>
                        <span className="text-xs font-semibold text-slate-500">{active} active</span>
                      </label>
                    );
                  })}
                </div>
              );
            })()}

            {Object.keys(topicSummary).length > 0 && (
              <TopicMultiSelectPanel
                title="Select topics for quiz (optional)"
                options={Object.entries(topicSummary).map(([topic, info]) => ({
                  topic,
                  activeCount: info.active,
                }))}
                selectedTopics={Object.keys(topicCounts).filter((t) => (topicCounts[t] ?? 0) > 0)}
                onChange={(nextSelected) => {
                  const nextCounts: Record<string, number> = {};
                  for (const t of nextSelected) {
                    const info = topicSummary[t];
                    nextCounts[t] = Math.max(1, info?.active ?? 1);
                  }
                  setTopicCounts(nextCounts);
                }}
              />
            )}
          </section>

          {/* 3. Classroom Assignment & Availability */}
          <section className="space-y-4 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm dark:border-white/10 dark:bg-slate-800">
            <div>
              <h2 className="text-lg font-black text-navy dark:text-white">Assign to Classroom(s) &amp; Availability</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Select which classrooms can access this quiz and optionally set availability windows.
              </p>
            </div>
            {classrooms.length === 0 ? (
              <p className="rounded-xl border border-dashed border-slate-300 p-4 text-xs text-slate-500">
                No classrooms found. Create a classroom in Classroom Management first.
              </p>
            ) : (
              <div className="space-y-2.5">
                {classrooms.map((c) => {
                  const assignment = classroomAssignments[c.id];
                  const checked = Boolean(assignment);
                  return (
                    <div
                      key={c.id}
                      className={`rounded-2xl border p-3.5 transition ${
                        checked
                          ? "border-teal-500 bg-teal-50/50 dark:border-teal-300/40 dark:bg-teal-300/5"
                          : "border-slate-200 dark:border-white/10"
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <label className="flex cursor-pointer items-center gap-2.5 text-sm font-semibold text-slate-800 dark:text-slate-200">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => {
                              const next = { ...classroomAssignments };
                              if (checked) delete next[c.id];
                              else next[c.id] = { isActive: true, availableFrom: "", availableUntil: "" };
                              setClassroomAssignments(next);
                            }}
                            className="rounded accent-teal-700"
                          />
                          <span>{c.name}</span>
                          {c.subject && (
                            <span className="rounded bg-sky-100 px-2 py-0.5 text-[11px] font-bold text-sky-900 dark:bg-sky-300/15 dark:text-sky-200">
                              {c.subject}
                            </span>
                          )}
                        </label>

                        {checked && assignment && (
                          <label className="flex cursor-pointer items-center gap-1.5 text-xs font-bold text-teal-800 dark:text-teal-200">
                            <input
                              type="checkbox"
                              checked={assignment.isActive}
                              onChange={(e) =>
                                setClassroomAssignments({
                                  ...classroomAssignments,
                                  [c.id]: { ...assignment, isActive: e.target.checked },
                                })
                              }
                              className="rounded accent-teal-700"
                            />
                            Active for students
                          </label>
                        )}
                      </div>

                      {checked && assignment && (
                        <div className="mt-3 grid gap-3 sm:grid-cols-2">
                          <label className="block text-xs font-bold text-slate-600 dark:text-slate-300">
                            Available from (optional)
                            <input
                              type="datetime-local"
                              value={assignment.availableFrom}
                              onChange={(e) =>
                                setClassroomAssignments({
                                  ...classroomAssignments,
                                  [c.id]: { ...assignment, availableFrom: e.target.value },
                                })
                              }
                              className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white"
                            />
                          </label>
                          <label className="block text-xs font-bold text-slate-600 dark:text-slate-300">
                            Available until (optional)
                            <input
                              type="datetime-local"
                              value={assignment.availableUntil}
                              onChange={(e) =>
                                setClassroomAssignments({
                                  ...classroomAssignments,
                                  [c.id]: { ...assignment, availableUntil: e.target.value },
                                })
                              }
                              className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white"
                            />
                          </label>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          <div className="flex justify-end gap-3">
            <Link href="/tutor/quizzes" className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-bold text-slate-700 dark:border-white/10 dark:bg-slate-800 dark:text-slate-200">
              Cancel
            </Link>
            <button
              type="submit"
              disabled={busy || (questionBankIds.length === 0 && initialQuiz.inlineQuestions.length === 0)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-5 py-2.5 text-sm font-bold text-white hover:bg-teal-800 disabled:opacity-50"
            >
              <Save className="h-4 w-4" /> {busy ? "Saving…" : "Save quiz"}
            </button>
          </div>
        </form>
      </div>
    </main>
  );
}
