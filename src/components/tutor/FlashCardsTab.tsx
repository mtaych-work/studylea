// Change history
// - 2026-12-23: Added a Preview action that opens each flash card deck in the full-page student preview route.
// - 2026-12-23: Added flash card run settings (cards per run from 1 to all available, and 1-60 minute run time limit) to deck create/edit.
// - 2026-12-23: Moved cards-per-run and time-limit inputs beside deck details and removed the all-available-cards checkbox in favor of a direct 1-to-all numeric limit.
// - 2026-12-23: Made cards per run optional (blank = randomly pick all assigned cards from the assigned topics and question banks).
// - 2026-12-23: Removed the cards-per-run field from the create/edit modal; student runs always use all assigned cards randomly.
"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Calendar, Eye, Layers, Pencil, Plus, Save, Trash2, X } from "lucide-react";
import type { QuizQuestion } from "@/lib/quiz-types";
import TopicMultiSelectPanel from "@/components/tutor/TopicMultiSelectPanel";
import {
  FLASH_CARD_TIME_LIMIT_DEFAULT_MINUTES,
  FLASH_CARD_TIME_LIMIT_MAX_MINUTES,
  FLASH_CARD_TIME_LIMIT_MIN_MINUTES,
} from "@/lib/flashcard-config";

export type FlashCardBankInput = {
  id: string;
  name: string;
  moduleCode: string;
  status?: "PUBLISHED" | "DRAFT";
  questions: QuizQuestion[];
};

export type FlashCardClassroomInput = {
  id: string;
  name: string;
  subject: string;
};

export type FlashCardDeckItem = {
  id: string;
  title: string;
  description: string;
  status: string;
  topics: string[];
  cardsPerRun: number | null;
  timeLimitMinutes: number;
  questionBanks: { id: string; name: string; moduleCode: string; activeQuestionCount: number }[];
  classrooms: {
    id: string;
    classroomId: string;
    isActive: boolean;
    availableFrom: string | null;
    availableUntil: string | null;
    classroom: { id: string; name: string; subject: string };
  }[];
};

type AssignmentDraft = {
  selected: boolean;
  isActive: boolean;
  availableFrom: string;
  availableUntil: string;
};

function toDatetimeLocal(iso?: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function formatShortDate(iso?: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat("en-SG", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(d);
}

export default function FlashCardsTab({
  decks,
  banks,
  classrooms,
  onChanged,
  createTrigger = 0,
}: {
  decks: FlashCardDeckItem[];
  banks: FlashCardBankInput[];
  classrooms: FlashCardClassroomInput[];
  onChanged: () => Promise<void>;
  createTrigger?: number;
}) {
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<FlashCardDeckItem | null>(null);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [status, setStatus] = useState<"PUBLISHED" | "DRAFT">("DRAFT");
  const [questionBankIds, setQuestionBankIds] = useState<string[]>([]);
  const [topics, setTopics] = useState<string[]>([]);
  const [timeLimitMinutes, setTimeLimitMinutes] = useState(
    String(FLASH_CARD_TIME_LIMIT_DEFAULT_MINUTES),
  );
  const [assignments, setAssignments] = useState<Record<string, AssignmentDraft>>({});

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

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

  function openCreate() {
    setEditing(null);
    setTitle("");
    setDescription("");
    setStatus("DRAFT");
    const firstSelectable = banks.find(
      (b) => b.status !== "DRAFT" && b.questions.some((q) => q.isActive !== false),
    );
    const initialBankIds = firstSelectable ? [firstSelectable.id] : [];
    setQuestionBankIds(initialBankIds);
    setTopics([]);
    setTimeLimitMinutes(String(FLASH_CARD_TIME_LIMIT_DEFAULT_MINUTES));
    const map: Record<string, AssignmentDraft> = {};
    for (const c of classrooms) {
      map[c.id] = { selected: false, isActive: true, availableFrom: "", availableUntil: "" };
    }
    setAssignments(map);
    setError("");
    setModalOpen(true);
  }

  function openEdit(deck: FlashCardDeckItem) {
    setEditing(deck);
    setTitle(deck.title);
    setDescription(deck.description);
    setStatus(deck.status === "DRAFT" ? "DRAFT" : "PUBLISHED");
    const deckBankIds = deck.questionBanks.map((b) => b.id);
    setQuestionBankIds(deckBankIds);
    setTopics(deck.topics);
    setTimeLimitMinutes(
      String(deck.timeLimitMinutes || FLASH_CARD_TIME_LIMIT_DEFAULT_MINUTES),
    );
    const map: Record<string, AssignmentDraft> = {};
    const existingByClassroom = new Map(deck.classrooms.map((c) => [c.classroomId, c]));
    for (const c of classrooms) {
      const existing = existingByClassroom.get(c.id);
      map[c.id] = existing
        ? {
            selected: true,
            isActive: existing.isActive,
            availableFrom: toDatetimeLocal(existing.availableFrom),
            availableUntil: toDatetimeLocal(existing.availableUntil),
          }
        : { selected: false, isActive: true, availableFrom: "", availableUntil: "" };
    }
    setAssignments(map);
    setError("");
    setModalOpen(true);
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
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
    setNotice("");
    try {
      const classroomAssignments = Object.entries(assignments)
        .filter(([, draft]) => draft.selected)
        .map(([classroomId, draft]) => ({
          classroomId,
          isActive: draft.isActive,
          availableFrom: draft.availableFrom ? new Date(draft.availableFrom).toISOString() : null,
          availableUntil: draft.availableUntil ? new Date(draft.availableUntil).toISOString() : null,
        }));

      // When creating a new flash card deck with classrooms assigned, automatically publish it.
      const effectiveStatus = !editing && classroomAssignments.length > 0 ? "PUBLISHED" : status;

      const res = await fetch(
        editing ? `/api/tutor/flashcards/${editing.id}` : "/api/tutor/flashcards",
        {
          method: editing ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: title.trim(),
            description: description.trim(),
            status: effectiveStatus,
            questionBankIds,
            topics,
            cardsPerRun: null,
            timeLimitMinutes: parsedTimeLimit,
            classroomAssignments,
          }),
        },
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not save flash card deck.");
      setModalOpen(false);
      setNotice(
        editing
          ? "Flash card updated."
          : effectiveStatus === "PUBLISHED" && status === "DRAFT"
            ? "Flash card published automatically because a classroom was assigned."
            : "Flash card created.",
      );
      await onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save flash card deck.");
    } finally {
      setBusy(false);
    }
  }

  async function remove(deck: FlashCardDeckItem) {
    if (!window.confirm(`Delete flash card "${deck.title}"?`)) return;
    setBusy(true);
    setError("");
    try {
      const res = await fetch(`/api/tutor/flashcards/${deck.id}`, { method: "DELETE" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not delete flash card deck.");
      setNotice("Flash card deleted.");
      await onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete flash card deck.");
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    if (createTrigger > 0) openCreate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [createTrigger]);

  return (
    <div className="space-y-4">
      {error && !modalOpen && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-semibold text-red-700 dark:border-red-300/20 dark:bg-red-950/40 dark:text-red-200">
          {error}
        </div>
      )}
      {notice && (
        <div className="rounded-xl border border-teal-200 bg-teal-50 p-3 text-sm font-semibold text-teal-900 dark:border-teal-300/20 dark:bg-teal-300/10 dark:text-teal-100">
          {notice}
        </div>
      )}

      <p className="text-xs text-slate-500 dark:text-slate-400">
        Configure named flash card decks, linked question banks, allowed topics, student run settings, active date ranges, and classroom assignments.
      </p>

      {decks.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-600 dark:border-white/10 dark:bg-slate-800 dark:text-slate-300">
          No flash cards configured yet. Click <strong>New flash card</strong> to create one from your question banks.
        </p>
      ) : (
        <div className="grid gap-4">
          {decks.map((deck) => (
            <section
              key={deck.id}
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-slate-800"
            >
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0 sm:flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Layers className="h-4 w-4 text-teal-700 dark:text-teal-300" />
                    <h3 className="text-lg font-black text-navy dark:text-white">{deck.title}</h3>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                        deck.status === "PUBLISHED"
                          ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-400/20 dark:text-emerald-200"
                          : "bg-amber-100 text-amber-800 dark:bg-amber-400/20 dark:text-amber-200"
                      }`}
                    >
                      {deck.status === "PUBLISHED" ? "Published" : "Draft"}
                    </span>
                  </div>
                  {deck.description && (
                    <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{deck.description}</p>
                  )}
                  <p className="mt-2 text-xs font-semibold text-slate-500 dark:text-slate-400">
                    Banks: {deck.questionBanks.map((b) => `[${b.moduleCode}] ${b.name}`).join(", ") || "None"}
                  </p>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    Topics: {deck.topics.length > 0 ? deck.topics.join(", ") : "All topics in selected bank(s)"}
                  </p>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    Time limit: {deck.timeLimitMinutes || FLASH_CARD_TIME_LIMIT_DEFAULT_MINUTES} min · all
                    assigned cards picked randomly each run
                  </p>
                  {deck.classrooms.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {deck.classrooms.map((c) => {
                        const range =
                          c.availableFrom || c.availableUntil
                            ? ` (${formatShortDate(c.availableFrom) || "Now"} → ${formatShortDate(c.availableUntil) || "No end"})`
                            : "";
                        return (
                          <span
                            key={c.id}
                            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                              c.isActive
                                ? "bg-sky-100 text-sky-900 dark:bg-sky-400/15 dark:text-sky-200"
                                : "bg-slate-200 text-slate-600 dark:bg-white/10 dark:text-slate-400"
                            }`}
                          >
                            <Calendar className="h-3 w-3" />
                            {c.classroom.name}{!c.isActive ? " (inactive)" : ""}{range}
                          </span>
                        );
                      })}
                    </div>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Link
                    href={`/tutor/flashcards/${deck.id}/preview`}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-white/10 dark:text-slate-200 dark:hover:bg-white/5"
                  >
                    <Eye className="h-3.5 w-3.5" /> Preview
                  </Link>
                  <Link
                    href={`/tutor/flashcards/${deck.id}/edit`}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-white/10 dark:text-slate-200 dark:hover:bg-white/5"
                  >
                    <Pencil className="h-3.5 w-3.5" /> Edit
                  </Link>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void remove(deck)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 px-3 py-2 text-xs font-bold text-red-700 hover:bg-red-50 disabled:opacity-50 dark:border-red-400/30 dark:text-red-300"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Delete
                  </button>
                </div>
              </div>
            </section>
          ))}
        </div>
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={save}
            className="max-h-[90vh] w-full max-w-2xl space-y-5 overflow-y-auto rounded-3xl bg-white p-6 shadow-xl dark:bg-slate-800"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xl font-black text-navy dark:text-white">
                {editing ? "Edit Flash Card" : "New Flash Card"}
              </h3>
              <button type="button" onClick={() => setModalOpen(false)} aria-label="Close">
                <X className="h-5 w-5" />
              </button>
            </div>

            {error && (
              <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-semibold text-red-700 dark:border-red-300/20 dark:bg-red-950/40 dark:text-red-200">
                {error}
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-[1fr_160px]">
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

            <label className="block text-xs font-bold text-slate-600 dark:text-slate-300">
              Time limit (minutes)
              <input
                type="number"
                required
                min={FLASH_CARD_TIME_LIMIT_MIN_MINUTES}
                max={FLASH_CARD_TIME_LIMIT_MAX_MINUTES}
                step={1}
                value={timeLimitMinutes}
                onChange={(e) => setTimeLimitMinutes(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-normal text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white"
              />
              <span className="mt-1 block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                {FLASH_CARD_TIME_LIMIT_MIN_MINUTES} to {FLASH_CARD_TIME_LIMIT_MAX_MINUTES} minutes for
                the entire run.
              </span>
            </label>

            {/* Question Banks */}
            <div className="space-y-2">
              <p className="text-sm font-bold text-slate-700 dark:text-slate-200">Question Banks *</p>
              {(() => {
                const selectableBanks = banks.filter((bank) => {
                  const activeCount = bank.questions.filter((q) => q.isActive !== false).length;
                  return bank.status !== "DRAFT" && activeCount > 0;
                });
                if (selectableBanks.length === 0) {
                  return (
                    <p className="rounded-xl border border-dashed border-slate-300 p-3 text-xs text-slate-500">
                      No published question banks with active questions available.
                    </p>
                  );
                }
                return (
                  <div className="max-h-40 space-y-1.5 overflow-y-auto rounded-xl border border-slate-200 p-3 dark:border-white/10 dark:bg-slate-900">
                    {selectableBanks.map((bank) => {
                      const checked = questionBankIds.includes(bank.id);
                      const activeCount = bank.questions.filter((q) => q.isActive !== false).length;
                      const isUnavailable = bank.status === "DRAFT" || activeCount === 0;
                      return (
                        <label
                          key={bank.id}
                          className={`flex items-center justify-between gap-2 text-sm text-slate-700 dark:text-slate-200 ${isUnavailable ? "cursor-not-allowed opacity-70" : "cursor-pointer"}`}
                        >
                          <span className="flex items-center gap-2">
                            <input
                              type="checkbox"
                              checked={checked}
                              disabled={isUnavailable && !checked}
                              onChange={() =>
                                setQuestionBankIds((curr) => {
                                  const next = checked ? curr.filter((id) => id !== bank.id) : [...curr, bank.id];
                                  const validTopics = new Set<string>();
                                  for (const b of banks) {
                                    if (!next.includes(b.id)) continue;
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
                            {bank.status === "DRAFT" && (
                              <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800 dark:bg-amber-400/20 dark:text-amber-200">Draft</span>
                            )}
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
            </div>

            <TopicMultiSelectPanel
              title="Select topics for flash cards (optional)"
              options={availableTopics.map(([topicName, count]) => ({
                topic: topicName,
                activeCount: count,
              }))}
              selectedTopics={topics}
              onChange={setTopics}
            />

            {/* Classrooms & Active Period */}
            <div className="space-y-2">
              <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
                Assign to Classrooms &amp; Active Period
              </p>
              {classrooms.length === 0 ? (
                <p className="rounded-xl border border-dashed border-slate-300 p-3 text-xs text-slate-500">
                  No classrooms created yet.
                </p>
              ) : (
                <div className="space-y-2.5">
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
                        className={`rounded-xl border p-3 transition ${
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
                              Active
                            </label>
                          )}
                        </div>
                        {draft.selected && (
                          <div className="mt-3 grid gap-2 sm:grid-cols-2">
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
                                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-normal text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white"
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
                                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-normal text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white"
                              />
                            </label>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2 border-t border-slate-200 pt-4 dark:border-white/10">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-bold text-slate-700 dark:border-white/15 dark:text-slate-200"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-5 py-2 text-sm font-bold text-white hover:bg-teal-800 disabled:opacity-50"
              >
                <Save className="h-4 w-4" /> {busy ? "Saving…" : "Save flash card"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
