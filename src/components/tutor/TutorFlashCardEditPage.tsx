// Change history
// - 2026-12-23: Right-aligned the Preview and Delete flash card header actions on desktop to match the other editor headers.
// - 2026-12-23: Added a Preview action that opens the current unsaved flash card draft in the full-page student preview route.
// - 2026-12-23: Added tutor configuration for number of cards flashed per run (1 to all) and a 1-60 minute time limit for the entire student run.
// - 2026-12-23: Moved cards-per-run and time-limit inputs into Flash Card Details and removed the all-available-cards checkbox in favor of a direct 1-to-all numeric limit.
// - 2026-12-23: Made cards per run optional (blank = randomly pick all assigned cards from the assigned topics and question banks).
// - 2026-12-23: Removed the cards-per-run field from the edit form; student runs always use all assigned cards randomly.
"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Eye, Save, Trash2 } from "lucide-react";
import ThemeToggle from "@/components/ThemeToggle";
import TopicMultiSelectPanel from "@/components/tutor/TopicMultiSelectPanel";
import type { FlashCardBankInput, FlashCardClassroomInput } from "@/components/tutor/FlashCardsTab";
import {
  FLASH_CARD_TIME_LIMIT_DEFAULT_MINUTES,
  FLASH_CARD_TIME_LIMIT_MAX_MINUTES,
  FLASH_CARD_TIME_LIMIT_MIN_MINUTES,
  normalizeFlashCardTimeLimitMinutes,
} from "@/lib/flashcard-config";
import { saveFlashCardPreviewDraft } from "@/lib/flashcard-preview";
import type { QuizQuestion } from "@/lib/quiz-types";

type AssignmentDraft = {
  selected: boolean;
  isActive: boolean;
  availableFrom: string;
  availableUntil: string;
};

type InitialFlashCardAssignment = {
  isActive: boolean;
  availableFrom: string;
  availableUntil: string;
};

type InitialFlashCardDeck = {
  id: string;
  title: string;
  description: string;
  status: "PUBLISHED" | "DRAFT";
  topics: string[];
  timeLimitMinutes: number;
  questionBankIds: string[];
  classroomAssignments: Record<string, InitialFlashCardAssignment>;
};

type Props = {
  initialDeck: InitialFlashCardDeck;
  banks: FlashCardBankInput[];
  classrooms: FlashCardClassroomInput[];
};

function toDatetimeLocal(iso?: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export default function TutorFlashCardEditPage({ initialDeck, banks, classrooms }: Props) {
  const router = useRouter();
  const [title, setTitle] = useState(initialDeck.title);
  const [description, setDescription] = useState(initialDeck.description);
  const [status, setStatus] = useState<"PUBLISHED" | "DRAFT">(initialDeck.status);
  const [questionBankIds, setQuestionBankIds] = useState<string[]>(initialDeck.questionBankIds);
  const [topics, setTopics] = useState<string[]>(initialDeck.topics);
  const [timeLimitMinutes, setTimeLimitMinutes] = useState(
    String(initialDeck.timeLimitMinutes || FLASH_CARD_TIME_LIMIT_DEFAULT_MINUTES),
  );

  const [assignments, setAssignments] = useState<Record<string, AssignmentDraft>>(() => {
    const map: Record<string, AssignmentDraft> = {};
    for (const c of classrooms) {
      const existing = initialDeck.classroomAssignments[c.id];
      map[c.id] = existing
        ? {
            selected: true,
            isActive: existing.isActive,
            availableFrom: toDatetimeLocal(existing.availableFrom),
            availableUntil: toDatetimeLocal(existing.availableUntil),
          }
        : { selected: false, isActive: true, availableFrom: "", availableUntil: "" };
    }
    return map;
  });

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const availableTopics = useMemo(() => {
    const selectedSet = new Set(questionBankIds);
    const topicCounts = new Map<string, number>();
    for (const bank of banks) {
      if (!selectedSet.has(bank.id)) continue;
      for (const q of bank.questions) {
        if (q.isActive === false) continue;
        const t = q.topic.trim() || "General";
        topicCounts.set(t, (topicCounts.get(t) ?? 0) + 1);
      }
    }
    return Array.from(topicCounts.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [banks, questionBankIds]);

  const previewQuestions = useMemo(() => {
    const selectedBanks = banks.filter((bank) => questionBankIds.includes(bank.id));
    const allowedSet = new Set(
      topics.map((topic) => topic.trim().toLowerCase()).filter(Boolean),
    );
    const seen = new Set<string>();
    const pool: QuizQuestion[] = [];
    for (const bank of selectedBanks) {
      for (const question of bank.questions) {
        if (question.isActive === false) continue;
        if (seen.has(question.id)) continue;
        if (
          allowedSet.size > 0 &&
          !allowedSet.has((question.topic.trim() || "General").toLowerCase())
        ) {
          continue;
        }
        seen.add(question.id);
        pool.push(question);
      }
    }
    return pool;
  }, [banks, questionBankIds, topics]);

  function previewDeck() {
    if (previewQuestions.length === 0) return;
    const parsedTimeLimit = timeLimitMinutes.trim()
      ? normalizeFlashCardTimeLimitMinutes(Number(timeLimitMinutes))
      : FLASH_CARD_TIME_LIMIT_DEFAULT_MINUTES;
    saveFlashCardPreviewDraft(initialDeck.id, {
      title: title.trim() || initialDeck.title,
      description: description.trim() || null,
      allowedTopics: topics.map((topic) => topic.trim()).filter(Boolean),
      timeLimitMinutes: parsedTimeLimit,
      questions: previewQuestions,
    });
    router.push(`/tutor/flashcards/${initialDeck.id}/preview?draft=1&from=edit`);
  }

  async function saveDeck(event: React.FormEvent) {
    event.preventDefault();
    if (!title.trim()) {
      setError("Flash card title is required.");
      return;
    }
    if (questionBankIds.length === 0) {
      setError("Select at least one question bank.");
      return;
    }
    const parsedTimeLimit = Number(timeLimitMinutes);
    if (
      !Number.isInteger(parsedTimeLimit) ||
      parsedTimeLimit < FLASH_CARD_TIME_LIMIT_MIN_MINUTES ||
      parsedTimeLimit > FLASH_CARD_TIME_LIMIT_MAX_MINUTES
    ) {
      setError(
        `Time limit must be a whole number from ${FLASH_CARD_TIME_LIMIT_MIN_MINUTES} to ${FLASH_CARD_TIME_LIMIT_MAX_MINUTES} minutes.`,
      );
      return;
    }
    setBusy(true);
    setError("");
    try {
      const classroomAssignments = Object.entries(assignments)
        .filter(([, draft]) => draft.selected)
        .map(([classroomId, draft]) => ({
          classroomId,
          isActive: draft.isActive,
          availableFrom: draft.availableFrom ? new Date(draft.availableFrom).toISOString() : null,
          availableUntil: draft.availableUntil ? new Date(draft.availableUntil).toISOString() : null,
        }));

      const res = await fetch(`/api/tutor/flashcards/${initialDeck.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim(),
          description: description.trim(),
          status,
          topics,
          cardsPerRun: null,
          timeLimitMinutes: parsedTimeLimit,
          questionBankIds,
          classroomAssignments,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not update flash card deck.");
      router.push("/tutor/quizzes?section=flashcards");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update flash card deck.");
      setBusy(false);
    }
  }

  async function deleteDeck() {
    if (!window.confirm(`Delete flash card "${title}"?`)) return;
    setBusy(true);
    setError("");
    try {
      const res = await fetch(`/api/tutor/flashcards/${initialDeck.id}`, { method: "DELETE" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not delete flash card deck.");
      router.push("/tutor/quizzes?section=flashcards");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete flash card deck.");
      setBusy(false);
    }
  }

  return (
    <main className="min-h-screen bg-[#f5f7f2] dark:bg-[#101a1a]">
      <header className="sticky top-0 z-20 border-b border-gray-200 bg-white/85 backdrop-blur-xl dark:border-white/10 dark:bg-[#172625]/90">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
          <Link href="/tutor/quizzes?section=flashcards" className="inline-flex items-center gap-2 text-sm font-semibold text-gray-600 hover:text-teal-700 dark:text-slate-300 dark:hover:text-teal-300">
            <ArrowLeft className="h-4 w-4" /> Flash Cards
          </Link>
          <span className="font-bold text-gray-900 dark:text-white">Edit Flash Card</span>
          <ThemeToggle />
        </div>
      </header>

      <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
        <section className="rounded-3xl border border-teal-400 bg-gradient-to-br from-teal-100 via-white to-cyan-100 p-6 dark:border-teal-300/15 dark:from-[#153d37] dark:via-slate-800 dark:to-[#153444]">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <p className="text-sm font-extrabold uppercase tracking-[.16em] text-teal-900 dark:text-teal-300">
                Flash Card Management
              </p>
              <h1 className="mt-1 text-3xl font-black tracking-tight text-gray-900 dark:text-white">
                Edit &ldquo;{title}&rdquo;
              </h1>
              <p className="mt-1 text-sm text-gray-700 dark:text-slate-300">
                Configure flash card title, linked question banks, allowed topics, student run settings, active date ranges, and classroom assignments.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
              <button
                type="button"
                disabled={busy || previewQuestions.length === 0}
                onClick={previewDeck}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-white/15 dark:bg-slate-800 dark:text-slate-200"
              >
                <Eye className="h-4 w-4" /> Preview
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void deleteDeck()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-white px-4 py-2.5 text-sm font-bold text-red-700 hover:bg-red-50 disabled:opacity-50 dark:border-red-300/30 dark:bg-slate-800 dark:text-red-300"
              >
                <Trash2 className="h-4 w-4" /> Delete flash card
              </button>
            </div>
          </div>
        </section>

        {error && (
          <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-semibold text-red-700 dark:border-red-300/20 dark:bg-red-950/40 dark:text-red-200">
            {error}
          </div>
        )}

        <form onSubmit={saveDeck} className="space-y-6">
          {/* 1. Flash Card Details */}
          <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm dark:border-white/10 dark:bg-slate-800">
            <h2 className="mb-4 text-lg font-black text-navy dark:text-white">Flash Card Details</h2>
            <div className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-[1fr_180px]">
                <label className="block text-sm font-bold text-slate-700 dark:text-slate-200">
                  Flash Card Title *
                  <input
                    required
                    maxLength={200}
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g. Week 4 Binary Search Flash Cards"
                    className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-normal text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white"
                  />
                </label>
                <label className="block text-sm font-bold text-slate-700 dark:text-slate-200">
                  Status
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as "PUBLISHED" | "DRAFT")}
                    className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-normal text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white"
                  >
                    <option value="PUBLISHED">Published</option>
                    <option value="DRAFT">Draft</option>
                  </select>
                </label>
              </div>
              <label className="block text-sm font-bold text-slate-700 dark:text-slate-200">
                Description (optional)
                <textarea
                  rows={2}
                  maxLength={1000}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Short note shown to students"
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-normal text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white"
                />
              </label>
              <label className="block text-sm font-bold text-slate-700 dark:text-slate-200">
                Time limit (minutes)
                <input
                  type="number"
                  required
                  min={FLASH_CARD_TIME_LIMIT_MIN_MINUTES}
                  max={FLASH_CARD_TIME_LIMIT_MAX_MINUTES}
                  step={1}
                  value={timeLimitMinutes}
                  onChange={(e) => setTimeLimitMinutes(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-normal text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white"
                />
                <span className="mt-1 block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  {FLASH_CARD_TIME_LIMIT_MIN_MINUTES} to {FLASH_CARD_TIME_LIMIT_MAX_MINUTES} minutes for the
                  entire run. The session ends automatically when time runs out.
                </span>
              </label>
            </div>
          </section>

          {/* 2. Question Banks */}
          <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm dark:border-white/10 dark:bg-slate-800">
            <h2 className="mb-1 text-lg font-black text-navy dark:text-white">Question Banks *</h2>
            <p className="mb-4 text-xs text-slate-500 dark:text-slate-400">
              Select one or more published question banks to source flash cards from.
            </p>
            {(() => {
              const selectableBanks = banks.filter((bank) => {
                const activeCount = bank.questions.filter((q) => q.isActive !== false).length;
                return bank.status !== "DRAFT" && activeCount > 0;
              });
              if (selectableBanks.length === 0) {
                return (
                  <p className="rounded-xl border border-dashed border-slate-300 p-4 text-xs text-slate-500">
                    No published question banks with active questions available.
                  </p>
                );
              }
              return (
                <div className="max-h-60 space-y-2 overflow-y-auto rounded-xl border border-slate-200 p-3 dark:border-white/10 dark:bg-slate-900">
                  {selectableBanks.map((bank) => {
                    const checked = questionBankIds.includes(bank.id);
                    const activeCount = bank.questions.filter((q) => q.isActive !== false).length;
                    return (
                      <label
                        key={bank.id}
                        className="flex cursor-pointer items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-sm text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-white/5"
                      >
                        <span className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              setQuestionBankIds((curr) => {
                                const next = checked ? curr.filter((id) => id !== bank.id) : [...curr, bank.id];
                                const validTopics = new Set<string>();
                                for (const b of banks) {
                                  if (!next.includes(b.id) || b.status === "DRAFT") continue;
                                  for (const q of b.questions) {
                                    if (q.isActive === false) continue;
                                    validTopics.add(q.topic.trim() || "General");
                                  }
                                }
                                setTopics((prev) => prev.filter((t) => validTopics.has(t)));
                                return next;
                              })
                            }
                            className="h-4 w-4 rounded accent-teal-700"
                          />
                          <span className="font-semibold">
                            [{bank.moduleCode}] {bank.name}
                          </span>
                        </span>
                        <span className="text-xs text-slate-500 dark:text-slate-400">
                          {activeCount} active
                        </span>
                      </label>
                    );
                  })}
                </div>
              );
            })()}
          </section>

          {/* 3. Topics */}
          <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm dark:border-white/10 dark:bg-slate-800">
            <TopicMultiSelectPanel
              title="Select topics for flash cards (optional)"
              options={availableTopics.map(([topicName, count]) => ({
                topic: topicName,
                activeCount: count,
              }))}
              selectedTopics={topics}
              onChange={setTopics}
            />
          </section>

          {/* 4. Classrooms & Active Period */}
          <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm dark:border-white/10 dark:bg-slate-800">
            <h2 className="mb-1 text-lg font-black text-navy dark:text-white">Assign to Classrooms &amp; Active Period</h2>
            <p className="mb-4 text-xs text-slate-500 dark:text-slate-400">
              Select which classrooms can access this flash card deck and optionally set availability windows.
            </p>
            {classrooms.length === 0 ? (
              <p className="rounded-xl border border-dashed border-slate-300 p-4 text-xs text-slate-500">
                No classrooms created yet.
              </p>
            ) : (
              <div className="space-y-3">
                {classrooms.map((cls) => {
                  const draft = assignments[cls.id] ?? {
                    selected: false,
                    isActive: true,
                    availableFrom: "",
                    availableUntil: "",
                  };
                  return (
                    <div
                      key={cls.id}
                      className={`rounded-2xl border p-4 transition ${
                        draft.selected
                          ? "border-teal-300 bg-teal-50/40 dark:border-teal-400/30 dark:bg-teal-400/5"
                          : "border-slate-200 dark:border-white/10"
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <label className="flex cursor-pointer items-center gap-2 text-sm font-bold text-slate-800 dark:text-white">
                          <input
                            type="checkbox"
                            checked={draft.selected}
                            onChange={(e) =>
                              setAssignments((curr) => ({
                                ...curr,
                                [cls.id]: { ...draft, selected: e.target.checked },
                              }))
                            }
                            className="h-4 w-4 rounded accent-teal-700"
                          />
                          <span>{cls.name}</span>
                          {cls.subject && (
                            <span className="rounded-full bg-sky-100 px-2 py-0.5 text-[10px] font-bold text-sky-900 dark:bg-sky-400/15 dark:text-sky-200">
                              {cls.subject}
                            </span>
                          )}
                        </label>
                        {draft.selected && (
                          <label className="flex cursor-pointer items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-300">
                            <input
                              type="checkbox"
                              checked={draft.isActive}
                              onChange={(e) =>
                                setAssignments((curr) => ({
                                  ...curr,
                                  [cls.id]: { ...draft, isActive: e.target.checked },
                                }))
                              }
                              className="h-3.5 w-3.5 rounded accent-teal-700"
                            />
                            Active for students
                          </label>
                        )}
                      </div>
                      {draft.selected && (
                        <div className="mt-3 grid gap-3 sm:grid-cols-2">
                          <label className="block text-xs font-bold text-slate-600 dark:text-slate-300">
                            Available from (optional)
                            <input
                              type="datetime-local"
                              value={draft.availableFrom}
                              onChange={(e) =>
                                setAssignments((curr) => ({
                                  ...curr,
                                  [cls.id]: { ...draft, availableFrom: e.target.value },
                                }))
                              }
                              className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-normal text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white"
                            />
                          </label>
                          <label className="block text-xs font-bold text-slate-600 dark:text-slate-300">
                            Available until (optional)
                            <input
                              type="datetime-local"
                              value={draft.availableUntil}
                              onChange={(e) =>
                                setAssignments((curr) => ({
                                  ...curr,
                                  [cls.id]: { ...draft, availableUntil: e.target.value },
                                }))
                              }
                              className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-normal text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white"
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
            <Link
              href="/tutor/quizzes?section=flashcards"
              className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-bold text-slate-700 hover:bg-slate-50 dark:border-white/10 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              Cancel
            </Link>
            <button
              type="submit"
              disabled={busy || questionBankIds.length === 0}
              className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-5 py-2.5 text-sm font-bold text-white hover:bg-teal-800 disabled:opacity-50"
            >
              <Save className="h-4 w-4" /> {busy ? "Saving…" : "Save flash card"}
            </button>
          </div>
        </form>
      </div>
    </main>
  );
}
