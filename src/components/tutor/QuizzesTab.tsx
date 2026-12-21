"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Database, Download, Eye, Layers, Pencil, Plus, Sparkles, Trash2, Upload, X } from "lucide-react";
import ClassroomQuizPlayer from "@/components/ClassroomQuizPlayer";
import QuizQuestionEditor, { createEmptyQuestion } from "@/components/tutor/QuizQuestionEditor";
import FlashCardsTab, { type FlashCardDeckItem } from "@/components/tutor/FlashCardsTab";
import ImportQuestionBankModal from "@/components/tutor/ImportQuestionBankModal";
import {
  QUESTION_FORMATS,
  QUESTION_FORMAT_LABELS,
  type QuestionFormat,
  type QuizQuestion,
} from "@/lib/quiz-types";

type ClassroomAssignment = {
  id: string;
  name: string;
  isActive?: boolean;
  availableFrom?: string | null;
  availableUntil?: string | null;
};

type QuestionBank = {
  id: string;
  name: string;
  moduleCode: string;
  description: string;
  questions: QuizQuestion[];
  quizCount: number;
};

type TutorQuiz = {
  id: string;
  title: string;
  description: string;
  questions: QuizQuestion[];
  inlineQuestions?: QuizQuestion[];
  questionBanks: { id: string; name: string; moduleCode: string; questions: QuizQuestion[] }[];
  durationMinutes: number | null;
  questionCount: number | null;
  topicCounts: Record<string, number> | null;
  status: string;
  classrooms: ClassroomAssignment[];
  attemptCount: number;
};

type ClassroomOption = { id: string; name: string; subject: string };
type LessonOption = { id: string; title: string; category?: { name: string } | null };

type ClassroomAssignmentDraft = {
  isActive: boolean;
  availableFrom: string;
  availableUntil: string;
};

type QuizForm = {
  title: string;
  description: string;
  durationMinutes: string;
  questionCount: string;
  topicCounts: Record<string, number>;
  questionBankIds: string[];
  classroomAssignments: Record<string, ClassroomAssignmentDraft>;
};

type BankForm = {
  name: string;
  moduleCode: string;
  description: string;
  questions: QuizQuestion[];
};

async function requestJson(url: string, options?: RequestInit) {
  const response = await fetch(url, { ...options, headers: { "Content-Type": "application/json", ...(options?.headers || {}) } });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(typeof data.error === "string" ? data.error : "Request failed.");
  return data;
}

function toDatetimeLocal(iso?: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export default function QuizzesTab() {
  const [section, setSection] = useState<"quizzes" | "banks" | "flashcards">("banks");
  const [flashCardDecks, setFlashCardDecks] = useState<FlashCardDeckItem[]>([]);
  const [quizzes, setQuizzes] = useState<TutorQuiz[]>([]);
  const [banks, setBanks] = useState<QuestionBank[]>([]);
  const [classrooms, setClassrooms] = useState<ClassroomOption[]>([]);
  const [lessons, setLessons] = useState<LessonOption[]>([]);
  const [moduleFilter, setModuleFilter] = useState<string>("ALL");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  // Quiz Create/Edit modal
  const [quizModalOpen, setQuizModalOpen] = useState(false);
  const [editingQuiz, setEditingQuiz] = useState<TutorQuiz | null>(null);
  const [quizForm, setQuizForm] = useState<QuizForm>({
    title: "",
    description: "",
    durationMinutes: "",
    questionCount: "",
    topicCounts: {},
    questionBankIds: [],
    classroomAssignments: {},
  });

  // Question Bank Create/Edit modal
  const [bankModalOpen, setBankModalOpen] = useState(false);
  const [editingBank, setEditingBank] = useState<QuestionBank | null>(null);
  const [bankForm, setBankForm] = useState<BankForm>({
    name: "",
    moduleCode: "",
    description: "",
    questions: [createEmptyQuestion("MCQ_SINGLE", "General")],
  });
  const [addFormat, setAddFormat] = useState<QuestionFormat>("MCQ_SINGLE");
  const [addTopic, setAddTopic] = useState("General");

  // AI Question Generation page navigation (no modal state needed)

  // Student-view Preview modal
  const [previewItem, setPreviewItem] = useState<{
    id: string;
    title: string;
    description: string;
    questions: QuizQuestion[];
    durationMinutes?: number | null;
  } | null>(null);

  useEffect(() => {
    if (!previewItem) return;
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setPreviewItem(null);
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [previewItem]);
  const [importModalOpen, setImportModalOpen] = useState(false);

  async function load() {
    try {
      setLoading(true);
      const [quizData, bankData, classroomData, lessonData, flashCardData] = await Promise.all([
        requestJson("/api/tutor/quizzes"),
        requestJson("/api/tutor/question-banks"),
        requestJson("/api/tutor/classrooms"),
        requestJson("/api/tutor/lessons"),
        requestJson("/api/tutor/flashcards"),
      ]);
      const loadedQuizzes: TutorQuiz[] = quizData.quizzes || [];
      setQuizzes(loadedQuizzes);
      setBanks(bankData.questionBanks || []);
      setClassrooms(classroomData.classrooms || []);
      setLessons(lessonData.lessons || []);
      setFlashCardDecks(flashCardData.flashCardDecks || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load quizzes and question banks.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("section") === "banks") setSection("banks");
    if (params.get("section") === "flashcards") setSection("flashcards");
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const moduleCodes = useMemo(() => {
    const codes = new Set<string>();
    for (const c of classrooms) if (c.subject?.trim()) codes.add(c.subject.trim());
    for (const b of banks) if (b.moduleCode?.trim()) codes.add(b.moduleCode.trim());
    return Array.from(codes).sort((a, b) => a.localeCompare(b));
  }, [classrooms, banks]);

  const filteredBanks = useMemo(() => {
    if (moduleFilter === "ALL") return banks;
    return banks.filter((b) => b.moduleCode.toLowerCase() === moduleFilter.toLowerCase());
  }, [banks, moduleFilter]);

  const selectedBanksTopicSummary = useMemo(() => {
    const counts: Record<string, { active: number; total: number }> = {};
    const selectedBanks = banks.filter((b) => quizForm.questionBankIds.includes(b.id));
    const pool = [
      ...selectedBanks.flatMap((b) => b.questions),
      ...(editingQuiz?.inlineQuestions ?? []),
    ];
    for (const q of pool) {
      const topic = q.topic.trim() || "General";
      if (!counts[topic]) counts[topic] = { active: 0, total: 0 };
      counts[topic].total += 1;
      if (q.isActive !== false) counts[topic].active += 1;
    }
    return counts;
  }, [banks, quizForm.questionBankIds, editingQuiz]);

  // Quiz modal handlers
  function openCreateQuiz() {
    setEditingQuiz(null);
    setQuizForm({
      title: "",
      description: "",
      durationMinutes: "",
      questionCount: "",
      topicCounts: {},
      questionBankIds: banks[0] ? [banks[0].id] : [],
      classroomAssignments: classrooms[0]
        ? { [classrooms[0].id]: { isActive: true, availableFrom: "", availableUntil: "" } }
        : {},
    });
    setQuizModalOpen(true);
  }

  function openEditQuiz(quiz: TutorQuiz) {
    setEditingQuiz(quiz);
    const assignmentsMap: Record<string, ClassroomAssignmentDraft> = {};
    for (const c of quiz.classrooms) {
      assignmentsMap[c.id] = {
        isActive: c.isActive !== false,
        availableFrom: toDatetimeLocal(c.availableFrom),
        availableUntil: toDatetimeLocal(c.availableUntil),
      };
    }
    setQuizForm({
      title: quiz.title,
      description: quiz.description || "",
      durationMinutes: quiz.durationMinutes ? String(quiz.durationMinutes) : "",
      questionCount: quiz.questionCount ? String(quiz.questionCount) : "",
      topicCounts: quiz.topicCounts ?? {},
      questionBankIds: quiz.questionBanks.map((b) => b.id),
      classroomAssignments: assignmentsMap,
    });
    setQuizModalOpen(true);
  }

  async function saveQuiz(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const cleanTopicCounts: Record<string, number> = {};
      for (const [topic, count] of Object.entries(quizForm.topicCounts)) {
        if (count > 0 && selectedBanksTopicSummary[topic]) {
          cleanTopicCounts[topic] = count;
        }
      }

      const classroomAssignments = Object.entries(quizForm.classroomAssignments).map(([classroomId, cfg]) => ({
        classroomId,
        isActive: cfg.isActive,
        availableFrom: cfg.availableFrom ? new Date(cfg.availableFrom).toISOString() : null,
        availableUntil: cfg.availableUntil ? new Date(cfg.availableUntil).toISOString() : null,
      }));

      const payload = {
        title: quizForm.title,
        description: quizForm.description,
        durationMinutes: quizForm.durationMinutes.trim() ? Number(quizForm.durationMinutes) : null,
        questionCount: quizForm.questionCount.trim() ? Number(quizForm.questionCount) : null,
        topicCounts: Object.keys(cleanTopicCounts).length > 0 ? cleanTopicCounts : null,
        questionBankIds: quizForm.questionBankIds,
        classroomAssignments,
      };

      await requestJson(editingQuiz ? `/api/tutor/quizzes/${editingQuiz.id}` : "/api/tutor/quizzes", {
        method: editingQuiz ? "PATCH" : "POST",
        body: JSON.stringify(payload),
      });
      setQuizModalOpen(false);
      setNotice(editingQuiz ? "Quiz updated." : "Quiz created.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save quiz.");
    } finally {
      setBusy(false);
    }
  }

  async function deleteQuiz(quiz: TutorQuiz) {
    if (!window.confirm(`Delete quiz "${quiz.title}"? (Its associated question banks will remain intact.)`)) return;
    setBusy(true);
    setError("");
    try {
      await requestJson(`/api/tutor/quizzes/${quiz.id}`, { method: "DELETE" });
      setNotice("Quiz deleted.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete quiz.");
    } finally {
      setBusy(false);
    }
  }

  // Question Bank modal handlers
  function openCreateBank() {
    setEditingBank(null);
    setBankForm({
      name: "",
      moduleCode: moduleFilter !== "ALL" ? moduleFilter : (moduleCodes[0] || ""),
      description: "",
      questions: [],
    });
    setBankModalOpen(true);
  }

  function openEditBank(bank: QuestionBank) {
    setEditingBank(bank);
    setBankForm({
      name: bank.name,
      moduleCode: bank.moduleCode,
      description: bank.description || "",
      questions: bank.questions.length > 0 ? bank.questions : [],
    });
    setBankModalOpen(true);
  }

  async function saveBank(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await requestJson(editingBank ? `/api/tutor/question-banks/${editingBank.id}` : "/api/tutor/question-banks", {
        method: editingBank ? "PATCH" : "POST",
        body: JSON.stringify(bankForm),
      });
      setBankModalOpen(false);
      setNotice(editingBank ? "Question bank updated." : "Question bank created.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save question bank.");
    } finally {
      setBusy(false);
    }
  }

  async function deleteBank(bank: QuestionBank) {
    if (!window.confirm(`Delete question bank "${bank.name}" (${bank.moduleCode}) and all its questions?`)) return;
    setBusy(true);
    setError("");
    try {
      await requestJson(`/api/tutor/question-banks/${bank.id}`, { method: "DELETE" });
      setNotice("Question bank deleted.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete question bank.");
    } finally {
      setBusy(false);
    }
  }

  // AI Question Bank generation handled on /tutor/question-banks/ai

  if (loading) return <p className="py-12 text-center text-sm text-slate-500">Loading quizzes and question banks…</p>;

  return (
    <div className="space-y-6">
      {error && <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-semibold text-red-700 dark:border-red-300/20 dark:bg-red-950/40 dark:text-red-200">{error}</div>}
      {notice && <div className="rounded-xl border border-teal-200 bg-teal-50 p-3 text-sm font-semibold text-teal-900 dark:border-teal-300/20 dark:bg-teal-300/10 dark:text-teal-100">{notice}</div>}

      {/* Section Switcher: Quizzes vs Question Banks (by Module Code) */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setSection("banks")}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-bold transition ${section === "banks" ? "bg-teal-700 text-white" : "border border-slate-200 bg-white text-slate-700 dark:border-white/10 dark:bg-slate-800 dark:text-slate-200"}`}
          >
            <Database className="h-4 w-4" /> Question Banks ({banks.length})
          </button>
          <button
            type="button"
            onClick={() => setSection("quizzes")}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-bold transition ${section === "quizzes" ? "bg-teal-700 text-white" : "border border-slate-200 bg-white text-slate-700 dark:border-white/10 dark:bg-slate-800 dark:text-slate-200"}`}
          >
            <Layers className="h-4 w-4" /> Quizzes ({quizzes.length})
          </button>
          <button
            type="button"
            onClick={() => setSection("flashcards")}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-bold transition ${section === "flashcards" ? "bg-teal-700 text-white" : "border border-slate-200 bg-white text-slate-700 dark:border-white/10 dark:bg-slate-800 dark:text-slate-200"}`}
          >
            <Sparkles className="h-4 w-4" /> FlashCards ({flashCardDecks.length})
          </button>
        </div>

        <div className="flex flex-wrap gap-2">
          {section === "banks" ? (
            <>
              <Link href="/tutor/question-banks/ai" className="inline-flex items-center gap-2 rounded-xl border border-teal-700 bg-white px-4 py-2.5 text-sm font-bold text-teal-800 hover:bg-teal-50 dark:border-teal-300/40 dark:bg-slate-800 dark:text-teal-200">
                <Sparkles className="h-4 w-4" /> Question Generation with AI
              </Link>
              <button type="button" onClick={() => setImportModalOpen(true)} className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-bold text-slate-700 hover:bg-slate-50 dark:border-white/15 dark:bg-slate-800 dark:text-slate-200">
                <Upload className="h-4 w-4" /> Import
              </button>
              <button type="button" onClick={openCreateBank} className="inline-flex items-center gap-2 rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-bold text-white hover:bg-teal-800">
                <Plus className="h-4 w-4" /> New question bank
              </button>
            </>
          ) : section === "quizzes" ? (
            <button type="button" onClick={openCreateQuiz} className="inline-flex items-center gap-2 rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-bold text-white hover:bg-teal-800">
              <Plus className="h-4 w-4" /> New quiz
            </button>
          ) : null}
        </div>
      </div>

      {/* FLASH CARDS CONFIGURATION VIEW */}
      {section === "flashcards" && (
        <FlashCardsTab
          decks={flashCardDecks}
          banks={banks}
          classrooms={classrooms}
          onChanged={load}
        />
      )}

      {/* QUIZZES VIEW */}
      {section === "quizzes" && (
        quizzes.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-600 dark:border-white/10 dark:bg-slate-800 dark:text-slate-300">
            No quizzes yet. Create a question bank first, then create a quiz that draws questions from it.
          </p>
        ) : (
          <div className="grid gap-4">
            {quizzes.map((quiz) => {
              const activeCount = quiz.questions.filter((q) => q.isActive !== false).length;
              return (
                <section key={quiz.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-slate-800">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0 sm:flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-lg font-black text-navy dark:text-white">{quiz.title}</h3>
                        {quiz.status !== "PUBLISHED" && (
                          <span className="rounded-full bg-rose-100 px-2.5 py-0.5 text-xs font-bold text-rose-800 dark:bg-rose-400/20 dark:text-rose-200">
                            {quiz.status} (hidden from students)
                          </span>
                        )}
                        {quiz.durationMinutes && (
                          <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-bold text-amber-800 dark:bg-amber-300/15 dark:text-amber-200">
                            {quiz.durationMinutes} min limit
                          </span>
                        )}
                        <span className="rounded-full bg-teal-100 px-2.5 py-0.5 text-xs font-bold text-teal-800 dark:bg-teal-300/15 dark:text-teal-200">
                          {quiz.questionCount ? `${quiz.questionCount} delivered` : "All active"} · {activeCount} active in pool
                        </span>
                      </div>
                      {quiz.description && <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{quiz.description}</p>}
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {quiz.questionBanks.map((b) => (
                          <span key={b.id} className="rounded-full bg-sky-100 px-2.5 py-0.5 text-xs font-bold text-sky-900 dark:bg-sky-300/15 dark:text-sky-200">
                            [{b.moduleCode}] {b.name}
                          </span>
                        ))}
                      </div>
                      {quiz.classrooms.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {quiz.classrooms.map((c) => (
                            <span
                              key={c.id}
                              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-bold ${
                                c.isActive !== false
                                  ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-300/15 dark:text-emerald-200"
                                  : "bg-slate-200 text-slate-600 dark:bg-white/10 dark:text-slate-400"
                              }`}
                            >
                              {c.name} ({c.isActive !== false ? "Active" : "Paused"})
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => setPreviewItem({ id: quiz.id, title: quiz.title, description: quiz.description, questions: quiz.questions, durationMinutes: quiz.durationMinutes })}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-sm font-bold text-slate-700 hover:bg-slate-50 dark:border-white/10 dark:text-slate-200 dark:hover:bg-white/5"
                      >
                        <Eye className="h-4 w-4" /> Preview
                      </button>
                      <Link href={`/tutor/quizzes/${quiz.id}/edit`} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-sm font-bold text-slate-700 hover:bg-slate-50 dark:border-white/10 dark:text-slate-200 dark:hover:bg-white/5">
                        <Pencil className="h-4 w-4" /> Edit
                      </Link>
                      <button type="button" onClick={() => deleteQuiz(quiz)} disabled={busy} className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 px-3 py-2 text-sm font-bold text-red-700 hover:bg-red-50 disabled:opacity-50 dark:border-red-300/30 dark:text-red-300">
                        <Trash2 className="h-4 w-4" /> Delete
                      </button>
                    </div>
                  </div>
                </section>
              );
            })}
          </div>
        )
      )}

      {/* QUESTION BANKS VIEW (grouped / filtered by Module Code) */}
      {section === "banks" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">Module Code:</span>
            <button
              type="button"
              onClick={() => setModuleFilter("ALL")}
              className={`rounded-full px-3 py-1 text-xs font-bold ${moduleFilter === "ALL" ? "bg-teal-700 text-white" : "bg-slate-100 text-slate-700 dark:bg-white/10 dark:text-slate-200"}`}
            >
              All ({banks.length})
            </button>
            {moduleCodes.map((code) => (
              <button
                key={code}
                type="button"
                onClick={() => setModuleFilter(code)}
                className={`rounded-full px-3 py-1 text-xs font-bold ${moduleFilter === code ? "bg-teal-700 text-white" : "bg-slate-100 text-slate-700 dark:bg-white/10 dark:text-slate-200"}`}
              >
                {code}
              </button>
            ))}
          </div>

          {filteredBanks.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-600 dark:border-white/10 dark:bg-slate-800 dark:text-slate-300">
              No question banks found for this module code. Create one manually or generate with AI.
            </p>
          ) : (
            <div className="grid gap-4">
              {filteredBanks.map((bank) => {
                const activeCount = bank.questions.filter((q) => q.isActive !== false).length;
                const topics = Array.from(new Set(bank.questions.map((q) => q.topic || "General")));
                return (
                  <section key={bank.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-slate-800">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div className="min-w-0 sm:flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded-full bg-sky-100 px-2.5 py-0.5 text-xs font-extrabold uppercase tracking-wider text-sky-900 dark:bg-sky-300/15 dark:text-sky-200">
                            {bank.moduleCode}
                          </span>
                          <h3 className="text-lg font-black text-navy dark:text-white">{bank.name}</h3>
                          <span className="rounded-full bg-teal-100 px-2.5 py-0.5 text-xs font-bold text-teal-800 dark:bg-teal-300/15 dark:text-teal-200">
                            {activeCount}/{bank.questions.length} active
                          </span>
                        </div>
                        {bank.description && <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{bank.description}</p>}
                        <p className="mt-2 text-xs font-semibold text-slate-500 dark:text-slate-400">
                          Topics: {topics.length > 0 ? topics.join(", ") : "None"} · Used by {bank.quizCount} {bank.quizCount === 1 ? "quiz" : "quizzes"}
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => setPreviewItem({ id: bank.id, title: `[${bank.moduleCode}] ${bank.name}`, description: bank.description, questions: bank.questions })}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-sm font-bold text-slate-700 hover:bg-slate-50 dark:border-white/10 dark:text-slate-200 dark:hover:bg-white/5"
                        >
                          <Eye className="h-4 w-4" /> Preview
                        </button>
                        <a
                          href={`/api/tutor/question-banks/${bank.id}/export`}
                          download
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-sm font-bold text-slate-700 hover:bg-slate-50 dark:border-white/10 dark:text-slate-200 dark:hover:bg-white/5"
                        >
                          <Download className="h-4 w-4" /> Export
                        </a>
                        <Link href={`/tutor/question-banks/${bank.id}`} className="inline-flex items-center gap-1.5 rounded-lg border border-teal-200 px-3 py-2 text-sm font-bold text-teal-800 hover:bg-teal-50 dark:border-teal-300/30 dark:text-teal-200 dark:hover:bg-teal-300/10">
                          <Pencil className="h-4 w-4" /> Edit
                        </Link>
                        <button type="button" onClick={() => deleteBank(bank)} disabled={busy} className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 px-3 py-2 text-sm font-bold text-red-700 hover:bg-red-50 disabled:opacity-50 dark:border-red-300/30 dark:text-red-300">
                          <Trash2 className="h-4 w-4" /> Delete
                        </button>
                      </div>
                    </div>
                  </section>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Question Bank Import Modal */}
      {importModalOpen && (
        <ImportQuestionBankModal
          onClose={() => setImportModalOpen(false)}
          onImported={async (message) => {
            setNotice(message);
            await load();
          }}
        />
      )}

      {/* QUIZ CREATE / EDIT MODAL (associates Question Banks) */}
      {quizModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form onSubmit={saveQuiz} className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-3xl bg-white p-6 shadow-xl dark:bg-slate-800">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-xl font-black text-navy dark:text-white">{editingQuiz ? "Edit quiz" : "New quiz"}</h3>
              <button type="button" onClick={() => setQuizModalOpen(false)} aria-label="Close"><X className="h-5 w-5" /></button>
            </div>

            <div className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block text-sm font-bold text-slate-700 dark:text-slate-200">
                  Quiz name *
                  <input required maxLength={200} value={quizForm.title} onChange={(e) => setQuizForm({ ...quizForm, title: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white" />
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <label className="block text-sm font-bold text-slate-700 dark:text-slate-200">
                    Duration (min)
                    <input type="number" min={1} max={300} value={quizForm.durationMinutes} onChange={(e) => setQuizForm({ ...quizForm, durationMinutes: e.target.value })} placeholder="No limit" className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white" />
                  </label>
                  <label className="block text-sm font-bold text-slate-700 dark:text-slate-200">
                    No. of random questions
                    <input type="number" min={1} max={200} value={quizForm.questionCount} onChange={(e) => setQuizForm({ ...quizForm, questionCount: e.target.value })} placeholder="All active" className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white" />
                  </label>
                </div>
              </div>

              <label className="block text-sm font-bold text-slate-700 dark:text-slate-200">
                Description
                <textarea rows={2} maxLength={1000} value={quizForm.description} onChange={(e) => setQuizForm({ ...quizForm, description: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white" />
              </label>

              <div>
                <p className="mb-2 text-sm font-bold text-slate-700 dark:text-slate-200">Select Question Bank(s) *</p>
                {banks.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-slate-300 p-3 text-xs text-slate-500">
                    No question banks available yet. Switch to the Question Banks tab to create one.
                  </p>
                ) : (
                  <div className="max-h-48 space-y-1.5 overflow-y-auto rounded-xl border border-slate-200 p-3 dark:border-white/10">
                    {banks.map((b) => {
                      const active = b.questions.filter((q) => q.isActive !== false).length;
                      const checked = quizForm.questionBankIds.includes(b.id);
                      return (
                        <label key={b.id} className="flex cursor-pointer items-center justify-between gap-2 rounded-lg px-2 py-1.5 hover:bg-slate-50 dark:hover:bg-white/5">
                          <span className="flex items-center gap-2 text-sm text-slate-800 dark:text-slate-200">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => setQuizForm({
                                ...quizForm,
                                questionBankIds: checked
                                  ? quizForm.questionBankIds.filter((id) => id !== b.id)
                                  : [...quizForm.questionBankIds, b.id],
                              })}
                              className="rounded accent-teal-700"
                            />
                            <span className="rounded bg-sky-100 px-1.5 py-0.5 text-[11px] font-bold text-sky-900 dark:bg-sky-300/15 dark:text-sky-200">{b.moduleCode}</span>
                            <span className="font-semibold">{b.name}</span>
                          </span>
                          <span className="text-xs text-slate-500">{active} active</span>
                        </label>
                      );
                    })}
                  </div>
                )}
              </div>

              {Object.keys(selectedBanksTopicSummary).length > 0 && (
                <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 dark:border-white/10 dark:bg-white/[0.03]">
                  <p className="text-sm font-bold text-slate-800 dark:text-white">Random questions per topic (optional)</p>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    Configure how many random questions to draw from each topic across the selected question banks.
                  </p>
                  <div className="mt-3 grid gap-2 sm:grid-cols-2">
                    {Object.entries(selectedBanksTopicSummary).map(([topic, info]) => (
                      <label key={topic} className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold dark:border-white/10 dark:bg-slate-900">
                        <span className="truncate text-slate-700 dark:text-slate-200">{topic} ({info.active} active)</span>
                        <input
                          type="number"
                          min={0}
                          max={info.active}
                          value={quizForm.topicCounts[topic] ?? ""}
                          onChange={(e) => {
                            const val = Math.floor(Number(e.target.value));
                            const next = { ...quizForm.topicCounts };
                            if (!e.target.value || val <= 0) delete next[topic];
                            else next[topic] = val;
                            setQuizForm({ ...quizForm, topicCounts: next });
                          }}
                          placeholder="Auto"
                          className="w-20 rounded-lg border border-slate-300 bg-white px-2 py-1 text-right text-xs dark:border-white/10 dark:bg-slate-800 dark:text-white"
                        />
                      </label>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <p className="mb-2 text-sm font-bold text-slate-700 dark:text-slate-200">Assign to Classroom(s) &amp; Availability</p>
                {classrooms.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-slate-300 p-3 text-xs text-slate-500">
                    No classrooms found. Create a classroom in Classroom Management first.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {classrooms.map((c) => {
                      const assignment = quizForm.classroomAssignments[c.id];
                      const checked = Boolean(assignment);
                      return (
                        <div
                          key={c.id}
                          className={`rounded-2xl border p-3 transition ${
                            checked
                              ? "border-teal-500 bg-teal-50/50 dark:border-teal-300/40 dark:bg-teal-300/5"
                              : "border-slate-200 dark:border-white/10"
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <label className="flex cursor-pointer items-center gap-2 text-sm font-semibold text-slate-800 dark:text-slate-200">
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => {
                                  const next = { ...quizForm.classroomAssignments };
                                  if (checked) delete next[c.id];
                                  else next[c.id] = { isActive: true, availableFrom: "", availableUntil: "" };
                                  setQuizForm({ ...quizForm, classroomAssignments: next });
                                }}
                                className="rounded accent-teal-700"
                              />
                              <span>{c.name}</span>
                              {c.subject && (
                                <span className="rounded bg-sky-100 px-1.5 py-0.5 text-[11px] font-bold text-sky-900 dark:bg-sky-300/15 dark:text-sky-200">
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
                                    setQuizForm({
                                      ...quizForm,
                                      classroomAssignments: {
                                        ...quizForm.classroomAssignments,
                                        [c.id]: { ...assignment, isActive: e.target.checked },
                                      },
                                    })
                                  }
                                  className="rounded accent-teal-700"
                                />
                                Active for students
                              </label>
                            )}
                          </div>

                          {checked && assignment && (
                            <div className="mt-2.5 grid gap-2.5 sm:grid-cols-2">
                              <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300">
                                Available from (optional)
                                <input
                                  type="datetime-local"
                                  value={assignment.availableFrom}
                                  onChange={(e) =>
                                    setQuizForm({
                                      ...quizForm,
                                      classroomAssignments: {
                                        ...quizForm.classroomAssignments,
                                        [c.id]: { ...assignment, availableFrom: e.target.value },
                                      },
                                    })
                                  }
                                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white"
                                />
                              </label>
                              <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300">
                                Available until (optional)
                                <input
                                  type="datetime-local"
                                  value={assignment.availableUntil}
                                  onChange={(e) =>
                                    setQuizForm({
                                      ...quizForm,
                                      classroomAssignments: {
                                        ...quizForm.classroomAssignments,
                                        [c.id]: { ...assignment, availableUntil: e.target.value },
                                      },
                                    })
                                  }
                                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white"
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
            </div>

            <div className="mt-6 flex justify-end gap-3">
              <button type="button" onClick={() => setQuizModalOpen(false)} className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-bold text-slate-700 dark:border-white/10 dark:text-slate-200">Cancel</button>
              <button type="submit" disabled={busy || quizForm.questionBankIds.length === 0} className="rounded-xl bg-navy px-5 py-2.5 text-sm font-bold text-white disabled:opacity-50">{busy ? "Saving…" : "Save quiz"}</button>
            </div>
          </form>
        </div>
      )}

      {/* QUESTION BANK CREATE / EDIT MODAL */}
      {bankModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form onSubmit={saveBank} className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-3xl bg-white p-6 shadow-xl dark:bg-slate-800">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-xl font-black text-navy dark:text-white">{editingBank ? "Manage question bank" : "New question bank"}</h3>
              <button type="button" onClick={() => setBankModalOpen(false)} aria-label="Close"><X className="h-5 w-5" /></button>
            </div>

            <div className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block text-sm font-bold text-slate-700 dark:text-slate-200">
                  Bank name *
                  <input required maxLength={200} value={bankForm.name} onChange={(e) => setBankForm({ ...bankForm, name: e.target.value })} placeholder="e.g. Midterm Question Bank" className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white" />
                </label>
                <label className="block text-sm font-bold text-slate-700 dark:text-slate-200">
                  Module Code *
                  <input required maxLength={100} list="tutor-module-codes" value={bankForm.moduleCode} onChange={(e) => setBankForm({ ...bankForm, moduleCode: e.target.value })} placeholder="e.g. CS101" className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white" />
                  <datalist id="tutor-module-codes">
                    {moduleCodes.map((code) => <option key={code} value={code} />)}
                  </datalist>
                </label>
              </div>

              <label className="block text-sm font-bold text-slate-700 dark:text-slate-200">
                Description
                <textarea rows={2} maxLength={1000} value={bankForm.description} onChange={(e) => setBankForm({ ...bankForm, description: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white" />
              </label>

              {editingBank && (
                <>
                  <div className="flex flex-wrap items-end justify-between gap-3 border-t border-slate-200 pt-4 dark:border-white/10">
                    <div>
                      <h4 className="text-base font-black text-navy dark:text-white">Questions ({bankForm.questions.length})</h4>
                      <p className="text-xs text-slate-500 dark:text-slate-400">Add manually, generate with AI, or activate/deactivate questions.</p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Link href={`/tutor/question-banks/ai?bankId=${editingBank.id}`} className="inline-flex items-center gap-1.5 rounded-xl border border-teal-700 px-3 py-2 text-xs font-bold text-teal-800 hover:bg-teal-50 dark:border-teal-300/40 dark:text-teal-200">
                        <Sparkles className="h-3.5 w-3.5" /> Question Generation with AI
                      </Link>
                      <select value={addFormat} onChange={(e) => setAddFormat(e.target.value as QuestionFormat)} className="rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs font-bold dark:border-white/10 dark:bg-slate-900 dark:text-white">
                        {QUESTION_FORMATS.map((fmt) => <option key={fmt} value={fmt}>{QUESTION_FORMAT_LABELS[fmt]}</option>)}
                      </select>
                      <input value={addTopic} onChange={(e) => setAddTopic(e.target.value)} placeholder="Topic" className="w-28 rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs dark:border-white/10 dark:bg-slate-900 dark:text-white" />
                      <button
                        type="button"
                        onClick={() => setBankForm({ ...bankForm, questions: [...bankForm.questions, createEmptyQuestion(addFormat, addTopic.trim() || "General")] })}
                        className="inline-flex items-center gap-1 rounded-xl bg-teal-700 px-3 py-2 text-xs font-bold text-white hover:bg-teal-800"
                      >
                        <Plus className="h-3.5 w-3.5" /> Add question
                      </button>
                    </div>
                  </div>

                  <div className="space-y-4">
                    {bankForm.questions.map((question, qIndex) => (
                      <QuizQuestionEditor
                        key={question.id}
                        question={question}
                        index={qIndex}
                        canDelete={bankForm.questions.length > 0}
                        onChange={(updated) => setBankForm({ ...bankForm, questions: bankForm.questions.map((item, idx) => (idx === qIndex ? updated : item)) })}
                        onDelete={() => setBankForm({ ...bankForm, questions: bankForm.questions.filter((_, idx) => idx !== qIndex) })}
                      />
                    ))}
                  </div>
                </>
              )}
            </div>

            <div className="mt-6 flex justify-end gap-3">
              <button type="button" onClick={() => setBankModalOpen(false)} className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-bold text-slate-700 dark:border-white/10 dark:text-slate-200">Cancel</button>
              <button type="submit" disabled={busy} className="rounded-xl bg-navy px-5 py-2.5 text-sm font-bold text-white disabled:opacity-50">{busy ? "Saving…" : "Save question bank"}</button>
            </div>
          </form>
        </div>
      )}

      {/* STUDENT-VIEW PREVIEW MODAL */}
      {previewItem && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Preview: ${previewItem.title}`}
          onClick={(e) => {
            if (e.target === e.currentTarget) setPreviewItem(null);
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
        >
          <div className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl bg-[#f5f7f2] shadow-xl dark:bg-slate-900">
            <div className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-200 bg-white px-6 py-3.5 dark:border-white/10 dark:bg-slate-900">
              <span className="truncate text-sm font-bold text-slate-800 dark:text-slate-100">
                Student Preview
              </span>
              <button
                type="button"
                onClick={() => setPreviewItem(null)}
                aria-label="Close preview"
                className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-slate-300 bg-slate-100 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-200 dark:border-white/15 dark:bg-white/10 dark:text-slate-100 dark:hover:bg-white/20"
              >
                <X className="h-4 w-4" /> Close preview
              </button>
            </div>
            <div className="overflow-y-auto p-6">
              <ClassroomQuizPlayer
                quizId={previewItem.id}
                title={previewItem.title}
                description={previewItem.description}
                questions={previewItem.questions}
                durationMinutes={previewItem.durationMinutes}
                previewMode
                initialOpen
                onClose={() => setPreviewItem(null)}
              />
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
