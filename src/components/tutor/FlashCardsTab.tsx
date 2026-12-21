"use client";

import { useMemo, useState } from "react";
import { Calendar, Layers, Pencil, Plus, Save, Trash2, X } from "lucide-react";
import type { QuizQuestion } from "@/lib/quiz-types";

export type FlashCardBankInput = {
  id: string;
  name: string;
  moduleCode: string;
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
}: {
  decks: FlashCardDeckItem[];
  banks: FlashCardBankInput[];
  classrooms: FlashCardClassroomInput[];
  onChanged: () => Promise<void>;
}) {
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<FlashCardDeckItem | null>(null);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [status, setStatus] = useState<"PUBLISHED" | "DRAFT">("DRAFT");
  const [questionBankIds, setQuestionBankIds] = useState<string[]>([]);
  const [topics, setTopics] = useState<string[]>([]);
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
    setQuestionBankIds(banks[0] ? [banks[0].id] : []);
    setTopics([]);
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
    setQuestionBankIds(deck.questionBanks.map((b) => b.id));
    setTopics(deck.topics);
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

      const res = await fetch(
        editing ? `/api/tutor/flashcards/${editing.id}` : "/api/tutor/flashcards",
        {
          method: editing ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: title.trim(),
            description: description.trim(),
            status,
            questionBankIds,
            topics,
            classroomAssignments,
          }),
        },
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not save flash card deck.");
      setModalOpen(false);
      setNotice(editing ? "Flash card updated." : "Flash card created.");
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

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Configure named flash card decks, linked question banks, allowed topics, active date ranges, and classroom assignments.
        </p>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-2 rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-bold text-white hover:bg-teal-800"
        >
          <Plus className="h-4 w-4" /> New flash card
        </button>
      </div>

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
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => openEdit(deck)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-white/10 dark:text-slate-200 dark:hover:bg-white/5"
                  >
                    <Pencil className="h-3.5 w-3.5" /> Edit
                  </button>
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

            {/* Question Banks */}
            <div className="space-y-2">
              <p className="text-sm font-bold text-slate-700 dark:text-slate-200">Question Banks *</p>
              {banks.length === 0 ? (
                <p className="rounded-xl border border-dashed border-slate-300 p-3 text-xs text-slate-500">
                  No question banks created yet.
                </p>
              ) : (
                <div className="max-h-40 space-y-1.5 overflow-y-auto rounded-xl border border-slate-200 p-3 dark:border-white/10 dark:bg-slate-900">
                  {banks.map((bank) => {
                    const checked = questionBankIds.includes(bank.id);
                    const activeCount = bank.questions.filter((q) => q.isActive !== false).length;
                    return (
                      <label
                        key={bank.id}
                        className="flex cursor-pointer items-center justify-between gap-2 text-sm text-slate-700 dark:text-slate-200"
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
                        </span>
                        <span className="text-xs text-slate-500 dark:text-slate-400">
                          {activeCount} active
                        </span>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Allowed Topics (matches Quiz topic panel layout) */}
            <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 dark:border-white/10 dark:bg-white/[0.03]">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="text-sm font-bold text-slate-800 dark:text-white">
                    Select topics for flash cards (optional)
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    {topics.length > 0
                      ? `Showing ${topics.length} selected topic${topics.length === 1 ? "" : "s"} across the selected question banks.`
                      : "Leave all unchecked to include every active topic across the selected question banks."}
                  </p>
                </div>
                {availableTopics.length > 0 && (
                  <div className="flex items-center gap-3 text-xs font-bold">
                    <button
                      type="button"
                      onClick={() => setTopics(availableTopics.map(([topicName]) => topicName))}
                      className="text-teal-700 hover:underline dark:text-teal-300"
                    >
                      Select all
                    </button>
                    {topics.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setTopics([])}
                        className="text-slate-600 hover:underline dark:text-slate-300"
                      >
                        Clear (allow all)
                      </button>
                    )}
                  </div>
                )}
              </div>
              {availableTopics.length === 0 ? (
                <p className="mt-3 rounded-xl border border-dashed border-slate-300 p-3 text-xs text-slate-500 dark:border-white/10 dark:text-slate-400">
                  Select a question bank above to see its topics.
                </p>
              ) : (
                <div className="mt-3 grid gap-2 sm:grid-cols-2">
                  {availableTopics.map(([topicName, count]) => {
                    const selected = topics.includes(topicName);
                    return (
                      <label
                        key={topicName}
                        className={`flex cursor-pointer items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs font-bold transition ${
                          selected
                            ? "border-teal-500 bg-teal-50 text-teal-900 dark:border-teal-400/50 dark:bg-teal-400/15 dark:text-teal-100"
                            : "border-slate-200 bg-white text-slate-700 hover:border-slate-300 dark:border-white/10 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-white/20"
                        }`}
                      >
                        <span className="flex min-w-0 items-center gap-2">
                          <input
                            type="checkbox"
                            checked={selected}
                            onChange={() =>
                              setTopics((curr) =>
                                selected ? curr.filter((t) => t !== topicName) : [...curr, topicName],
                              )
                            }
                            className="h-4 w-4 shrink-0 rounded accent-teal-700"
                          />
                          <span className="truncate">{topicName}</span>
                        </span>
                        <span className="shrink-0 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                          {count} active
                        </span>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>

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
