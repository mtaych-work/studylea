"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Pencil, Play, Plus, Search, Sparkles, Trash2, X } from "lucide-react";

export type AvailableBankOption = {
  id: string;
  name: string;
  moduleCode: string;
  activeCount: number;
  topics: { name: string; count: number }[];
};

export type SavedCustomQuizItem = {
  id: string;
  questionBankId?: string | null;
  bankName?: string;
  title: string;
  topics: string[];
  questionCount: number;
  durationMinutes: number | null;
  poolSize: number;
};

type Props = {
  classroomId: string;
  availableBanks: AvailableBankOption[];
  initialQuizzes: SavedCustomQuizItem[];
};

export default function StudentCustomQuizManager({
  classroomId,
  availableBanks,
  initialQuizzes,
}: Props) {
  const [quizzes, setQuizzes] = useState<SavedCustomQuizItem[]>(initialQuizzes);
  const [showBuilder, setShowBuilder] = useState(false);
  const [editingQuizId, setEditingQuizId] = useState<string | null>(null);

  const [selectedBankId, setSelectedBankId] = useState(availableBanks[0]?.id ?? "");
  const selectedBank = useMemo(
    () => availableBanks.find((b) => b.id === selectedBankId) ?? null,
    [availableBanks, selectedBankId],
  );

  const [title, setTitle] = useState("");
  const [selectedTopics, setSelectedTopics] = useState<string[]>(
    availableBanks[0]?.topics.map((t) => t.name) ?? [],
  );
  const [topicFilter, setTopicFilter] = useState("");
  const [topicDropdown, setTopicDropdown] = useState("ALL");
  const [selectionFilter, setSelectionFilter] = useState<"ALL" | "SELECTED" | "UNSELECTED">("ALL");
  const [questionCount, setQuestionCount] = useState("10");
  const [durationMinutes, setDurationMinutes] = useState("15");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  function handleSelectBank(nextBankId: string) {
    setSelectedBankId(nextBankId);
    setTopicDropdown("ALL");
    setTopicFilter("");
    const bank = availableBanks.find((b) => b.id === nextBankId);
    setSelectedTopics(bank ? bank.topics.map((t) => t.name) : []);
  }

  function toggleTopic(topic: string) {
    setSelectedTopics((curr) =>
      curr.some((t) => t.toLowerCase() === topic.toLowerCase())
        ? curr.filter((t) => t.toLowerCase() !== topic.toLowerCase())
        : [...curr, topic],
    );
  }

  const filteredTopics = useMemo(() => {
    if (!selectedBank) return [];
    const q = topicFilter.trim().toLowerCase();
    return selectedBank.topics.filter((t) => {
      if (topicDropdown !== "ALL" && t.name.toLowerCase() !== topicDropdown.toLowerCase()) return false;
      if (q && !t.name.toLowerCase().includes(q)) return false;
      const isSelected = selectedTopics.some((s) => s.toLowerCase() === t.name.toLowerCase());
      if (selectionFilter === "SELECTED" && !isSelected) return false;
      if (selectionFilter === "UNSELECTED" && isSelected) return false;
      return true;
    });
  }, [selectedBank, topicDropdown, topicFilter, selectionFilter, selectedTopics]);

  const matchingPoolCount = useMemo(() => {
    if (!selectedBank) return 0;
    const set = new Set(selectedTopics.map((t) => t.toLowerCase()));
    return selectedBank.topics
      .filter((t) => set.has(t.name.toLowerCase()))
      .reduce((sum, t) => sum + t.count, 0);
  }, [selectedBank, selectedTopics]);

  function startNewQuiz() {
    setEditingQuizId(null);
    setTitle("");
    const firstBank = availableBanks[0];
    setSelectedBankId(firstBank?.id ?? "");
    setSelectedTopics(firstBank ? firstBank.topics.map((t) => t.name) : []);
    setQuestionCount("10");
    setDurationMinutes("15");
    setError("");
    setShowBuilder(true);
  }

  function startEditQuiz(quiz: SavedCustomQuizItem) {
    setEditingQuizId(quiz.id);
    setTitle(quiz.title);
    const bankId = quiz.questionBankId && availableBanks.some((b) => b.id === quiz.questionBankId)
      ? quiz.questionBankId
      : (availableBanks[0]?.id ?? "");
    setSelectedBankId(bankId);
    setSelectedTopics(quiz.topics);
    setQuestionCount(String(quiz.questionCount));
    setDurationMinutes(quiz.durationMinutes ? String(quiz.durationMinutes) : "");
    setError("");
    setShowBuilder(true);
  }

  async function handleSave(event: React.FormEvent) {
    event.preventDefault();
    if (!selectedBankId) {
      setError("Please select a question bank.");
      return;
    }
    if (selectedTopics.length === 0) {
      setError("Please select at least one topic from the chosen question bank.");
      return;
    }

    setBusy(true);
    setError("");
    try {
      const url = editingQuizId
        ? `/api/classes/${classroomId}/custom-quizzes/${editingQuizId}`
        : `/api/classes/${classroomId}/custom-quizzes`;
      const response = await fetch(url, {
        method: editingQuizId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim() || undefined,
          questionBankId: selectedBankId,
          topics: selectedTopics,
          questionCount: Math.max(1, Number(questionCount) || 1),
          durationMinutes: durationMinutes.trim() ? Number(durationMinutes) : null,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not save custom quiz.");

      const saved = data.customQuiz;
      const savedItem: SavedCustomQuizItem = {
        id: saved.id,
        questionBankId: saved.questionBankId,
        bankName: saved.bankName,
        title: saved.title,
        topics: Array.isArray(saved.topics) ? saved.topics : selectedTopics,
        questionCount: saved.questionCount,
        durationMinutes: saved.durationMinutes ?? null,
        poolSize: Array.isArray(saved.questions) ? saved.questions.length : saved.questionCount,
      };
      if (editingQuizId) {
        setQuizzes((curr) => curr.map((item) => (item.id === editingQuizId ? savedItem : item)));
      } else {
        setQuizzes((curr) => [savedItem, ...curr]);
      }
      setEditingQuizId(null);
      setTitle("");
      setShowBuilder(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save custom quiz.");
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete(id: string) {
    if (!window.confirm("Delete this saved custom quiz?")) return;
    try {
      const response = await fetch(`/api/classes/${classroomId}/custom-quizzes/${id}`, {
        method: "DELETE",
      });
      if (response.ok) {
        setQuizzes((curr) => curr.filter((q) => q.id !== id));
      }
    } catch {
      // Ignore network errors on delete
    }
  }

  return (
    <section aria-labelledby="run-own-quiz-heading" className="space-y-4 border-t border-slate-200 pt-8 dark:border-white/10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="run-own-quiz-heading" className="flex items-center gap-2 text-xl font-black text-navy dark:text-white">
            <Sparkles className="h-5 w-5 text-teal-700 dark:text-teal-300" /> Run Your Own Quiz
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
            Choose an available question bank, select topics to test on, set the number of questions and time duration, and save your custom quiz.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            if (showBuilder) {
              setShowBuilder(false);
              setEditingQuizId(null);
              setError("");
            } else {
              startNewQuiz();
            }
          }}
          className="inline-flex items-center gap-2 rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-bold text-white hover:bg-teal-800"
        >
          {showBuilder ? <X className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
          {showBuilder ? "Cancel" : "Run Your Own Quiz"}
        </button>
      </div>

      {showBuilder && (
        <form onSubmit={handleSave} className="space-y-5 rounded-3xl border border-teal-300 bg-white p-6 shadow-sm dark:border-teal-300/20 dark:bg-slate-800">
          {availableBanks.length === 0 ? (
            <p className="rounded-xl border border-dashed border-slate-300 p-4 text-sm text-slate-600 dark:border-white/10 dark:text-slate-300">
              No question banks with active questions are available for this classroom yet.
            </p>
          ) : (
            <>
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block text-sm font-bold text-slate-700 dark:text-slate-200">
                  Question Bank *
                  <select
                    required
                    value={selectedBankId}
                    onChange={(e) => handleSelectBank(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-normal text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white"
                  >
                    {availableBanks.map((bank) => (
                      <option key={bank.id} value={bank.id}>
                        [{bank.moduleCode}] {bank.name} ({bank.activeCount} active)
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block text-sm font-bold text-slate-700 dark:text-slate-200">
                  Quiz Name
                  <input
                    maxLength={200}
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g. Arrays & Sorting Practice"
                    className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-normal text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white"
                  />
                </label>
              </div>

              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
                    Available Topics in {selectedBank?.name} *
                  </p>
                  {selectedBank && selectedBank.topics.length > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedTopics(
                          selectedTopics.length === selectedBank.topics.length
                            ? []
                            : selectedBank.topics.map((t) => t.name),
                        )
                      }
                      className="text-xs font-bold text-teal-700 hover:underline dark:text-teal-300"
                    >
                      {selectedTopics.length === selectedBank.topics.length ? "Clear all" : "Select all topics"}
                    </button>
                  )}
                </div>

                {selectedBank && selectedBank.topics.length > 0 ? (
                  <>
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      <div className="relative min-w-[200px] flex-1">
                        <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                        <input
                          type="text"
                          value={topicFilter}
                          onChange={(e) => setTopicFilter(e.target.value)}
                          placeholder="Search topics…"
                          className="w-full rounded-xl border border-slate-300 bg-white py-2 pl-8 pr-8 text-xs text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white"
                        />
                        {topicFilter && (
                          <button
                            type="button"
                            onClick={() => setTopicFilter("")}
                            aria-label="Clear topic search"
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                      <select
                        aria-label="Filter by topic"
                        value={topicDropdown}
                        onChange={(e) => setTopicDropdown(e.target.value)}
                        className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white"
                      >
                        <option value="ALL">All topics</option>
                        {selectedBank.topics.map((t) => (
                          <option key={t.name} value={t.name}>
                            {t.name} ({t.count})
                          </option>
                        ))}
                      </select>
                      <div className="inline-flex rounded-xl border border-slate-300 bg-slate-50 p-0.5 dark:border-white/10 dark:bg-slate-900">
                        {([
                          { key: "ALL", label: "All" },
                          { key: "SELECTED", label: "Selected" },
                          { key: "UNSELECTED", label: "Unselected" },
                        ] as const).map((tab) => (
                          <button
                            key={tab.key}
                            type="button"
                            onClick={() => setSelectionFilter(tab.key)}
                            className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                              selectionFilter === tab.key
                                ? "bg-teal-700 text-white"
                                : "text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
                            }`}
                          >
                            {tab.label}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="mt-2 max-h-72 overflow-y-auto rounded-2xl border border-slate-200 dark:border-white/10">
                      <table className="w-full text-left text-xs">
                        <thead className="sticky top-0 bg-slate-50 text-slate-600 dark:bg-slate-900 dark:text-slate-300">
                          <tr className="border-b border-slate-200 dark:border-white/10">
                            <th className="w-10 px-3 py-2.5">
                              <input
                                type="checkbox"
                                aria-label="Select all visible topics"
                                checked={
                                  filteredTopics.length > 0 &&
                                  filteredTopics.every((t) =>
                                    selectedTopics.some((s) => s.toLowerCase() === t.name.toLowerCase()),
                                  )
                                }
                                onChange={() => {
                                  const visibleNames = filteredTopics.map((t) => t.name);
                                  const allVisibleSelected =
                                    visibleNames.length > 0 &&
                                    visibleNames.every((name) =>
                                      selectedTopics.some((s) => s.toLowerCase() === name.toLowerCase()),
                                    );
                                  if (allVisibleSelected) {
                                    const removeSet = new Set(visibleNames.map((n) => n.toLowerCase()));
                                    setSelectedTopics((curr) => curr.filter((s) => !removeSet.has(s.toLowerCase())));
                                  } else {
                                    setSelectedTopics((curr) => Array.from(new Set([...curr, ...visibleNames])));
                                  }
                                }}
                                className="h-4 w-4 rounded border-slate-300 accent-teal-700"
                              />
                            </th>
                            <th className="px-3 py-2.5 font-bold uppercase tracking-wider">Topic</th>
                            <th className="px-3 py-2.5 text-right font-bold uppercase tracking-wider">Questions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200 dark:divide-white/10">
                          {filteredTopics.length === 0 ? (
                            <tr>
                              <td colSpan={3} className="px-3 py-4 text-center text-slate-500 dark:text-slate-400">
                                No topics match &ldquo;{topicFilter}&rdquo;.
                              </td>
                            </tr>
                          ) : (
                            filteredTopics.map((t) => {
                              const active = selectedTopics.some((s) => s.toLowerCase() === t.name.toLowerCase());
                              return (
                                <tr
                                  key={t.name}
                                  onClick={() => toggleTopic(t.name)}
                                  className={`cursor-pointer transition ${
                                    active
                                      ? "bg-teal-50/70 dark:bg-teal-400/10"
                                      : "hover:bg-slate-50 dark:hover:bg-white/[0.03]"
                                  }`}
                                >
                                  <td className="px-3 py-2.5">
                                    <input
                                      type="checkbox"
                                      checked={active}
                                      onChange={() => toggleTopic(t.name)}
                                      onClick={(e) => e.stopPropagation()}
                                      className="h-4 w-4 rounded border-slate-300 accent-teal-700"
                                    />
                                  </td>
                                  <td className="px-3 py-2.5 font-semibold text-slate-900 dark:text-white">{t.name}</td>
                                  <td className="px-3 py-2.5 text-right font-bold text-slate-600 dark:text-slate-300">
                                    {t.count}
                                  </td>
                                </tr>
                              );
                            })
                          )}
                        </tbody>
                      </table>
                    </div>
                  </>
                ) : (
                  <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                    No topics found in this question bank.
                  </p>
                )}
                <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                  {matchingPoolCount} active {matchingPoolCount === 1 ? "question matches" : "questions match"} your selected topics.
                </p>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block text-sm font-bold text-slate-700 dark:text-slate-200">
                  No. of Questions *
                  <input
                    type="number"
                    required
                    min={1}
                    max={Math.max(1, matchingPoolCount || 200)}
                    value={questionCount}
                    onChange={(e) => setQuestionCount(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-normal text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white"
                  />
                </label>

                <label className="block text-sm font-bold text-slate-700 dark:text-slate-200">
                  Quiz Time Duration (minutes)
                  <input
                    type="number"
                    min={1}
                    max={300}
                    value={durationMinutes}
                    onChange={(e) => setDurationMinutes(e.target.value)}
                    placeholder="No time limit"
                    className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-normal text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white"
                  />
                </label>
              </div>
            </>
          )}

          {error && (
            <p className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-semibold text-red-700 dark:border-red-400/30 dark:bg-red-950/30 dark:text-red-200">
              {error}
            </p>
          )}

          <div className="flex justify-end gap-2 border-t border-slate-200 pt-4 dark:border-white/10">
            <button
              type="button"
              onClick={() => {
                setShowBuilder(false);
                setEditingQuizId(null);
              }}
              className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-bold text-slate-700 hover:bg-slate-50 dark:border-white/15 dark:bg-slate-900 dark:text-slate-200"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy || availableBanks.length === 0 || selectedTopics.length === 0}
              className="inline-flex items-center gap-2 rounded-xl bg-teal-700 px-5 py-2 text-sm font-bold text-white hover:bg-teal-800 disabled:opacity-50"
            >
              <Sparkles className="h-4 w-4" />
              {busy ? "Saving…" : editingQuizId ? "Update Custom Quiz" : "Save Custom Quiz"}
            </button>
          </div>
        </form>
      )}

      {quizzes.length > 0 && (
        <div className="space-y-3">
          {quizzes.map((quiz) => (
            <div
              key={quiz.id}
              className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-slate-800"
            >
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-base font-extrabold text-navy dark:text-white">{quiz.title}</h3>
                  <span className="rounded-full bg-teal-100 px-2.5 py-0.5 text-[11px] font-bold text-teal-800 dark:bg-teal-300/15 dark:text-teal-200">
                    {quiz.questionCount} {quiz.questionCount === 1 ? "question" : "questions"}
                  </span>
                  {quiz.durationMinutes && (
                    <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-800 dark:bg-amber-400/20 dark:text-amber-200">
                      {quiz.durationMinutes} min limit
                    </span>
                  )}
                </div>
                <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-300">
                  {quiz.bankName ? `${quiz.bankName} · ` : ""}
                  Topics: {quiz.topics.join(", ")}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Link
                  href={`/classes/${classroomId}/quizzes/custom/${quiz.id}`}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2 text-sm font-bold text-white hover:bg-teal-800"
                >
                  <Play className="h-3.5 w-3.5" /> Start Quiz
                </Link>
                <button
                  type="button"
                  onClick={() => startEditQuiz(quiz)}
                  className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-white/15 dark:bg-slate-900 dark:text-slate-200"
                >
                  <Pencil className="h-3.5 w-3.5" /> Edit
                </button>
                <button
                  type="button"
                  onClick={() => void handleDelete(quiz.id)}
                  className="inline-flex items-center gap-1 rounded-xl border border-red-200 px-3 py-2 text-xs font-bold text-red-700 hover:bg-red-50 dark:border-red-300/30 dark:text-red-300"
                >
                  <Trash2 className="h-3.5 w-3.5" /> Delete
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
