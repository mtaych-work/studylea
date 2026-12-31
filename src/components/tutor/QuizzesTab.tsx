// Change history
// - 2026-12-23: Replaced quiz and question bank preview modals with links to full-page student preview routes.

"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Check, Database, Download, Eye, Layers, Loader2, Pencil, Plus, Sparkles, Trash2, Upload, X } from "lucide-react";
import QuizQuestionEditor, { createEmptyQuestion } from "@/components/tutor/QuizQuestionEditor";
import FlashCardsTab, { type FlashCardDeckItem } from "@/components/tutor/FlashCardsTab";
import ImportQuestionBankModal from "@/components/tutor/ImportQuestionBankModal";
import TopicMultiSelectPanel from "@/components/tutor/TopicMultiSelectPanel";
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

export default function QuizzesTab({ canExportQuiz = false }: { canExportQuiz?: boolean }) {
  const [section, setSection] = useState<"quizzes" | "banks" | "flashcards">("banks");
  const [flashCardDecks, setFlashCardDecks] = useState<FlashCardDeckItem[]>([]);
  const [quizzes, setQuizzes] = useState<TutorQuiz[]>([]);
  const [banks, setBanks] = useState<QuestionBank[]>([]);
  const [classrooms, setClassrooms] = useState<ClassroomOption[]>([]);
  const [lessons, setLessons] = useState<LessonOption[]>([]);
  const [moduleFilter, setModuleFilter] = useState<string>("ALL");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [exportingQuizId, setExportingQuizId] = useState<string | null>(null);
  const [exportedQuizId, setExportedQuizId] = useState<string | null>(null);
  const [exportingBankId, setExportingBankId] = useState<string | null>(null);
  const [exportedBankId, setExportedBankId] = useState<string | null>(null);
  const [flashCardCreateTrigger, setFlashCardCreateTrigger] = useState(0);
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
    const sectionParam = params.get("section");
    if (sectionParam === "banks") setSection("banks");
    if (sectionParam === "quizzes") setSection("quizzes");
    if (sectionParam === "flashcards") setSection("flashcards");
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

  async function exportQuizApp(quiz: TutorQuiz) {
    if (exportingQuizId) return;
    setExportingQuizId(quiz.id);
    setError("");
    setNotice("");
    try {
      const response = await fetch(`/api/tutor/quizzes/${quiz.id}/export`, { cache: "no-store" });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(typeof data.error === "string" ? data.error : "Could not export quiz.");
      }
      const disposition = response.headers.get("Content-Disposition") || "";
      const match = disposition.match(/filename="([^"]+)"/i);
      const fileName = match?.[1] || `quiz-${quiz.id}.html`;
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      setExportedQuizId(quiz.id);
      setNotice(`Exported "${quiz.title}" as ${fileName}.`);
      window.setTimeout(() => {
        setExportedQuizId((curr) => (curr === quiz.id ? null : curr));
      }, 2500);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not export quiz.");
    } finally {
      setExportingQuizId(null);
    }
  }

  async function exportQuestionBank(bank: QuestionBank) {
    if (exportingBankId) return;
    setExportingBankId(bank.id);
    setError("");
    setNotice("");
    try {
      const response = await fetch(`/api/tutor/question-banks/${bank.id}/export`, { cache: "no-store" });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(typeof data.error === "string" ? data.error : "Could not export question bank.");
      }
      const disposition = response.headers.get("Content-Disposition") || "";
      const match = disposition.match(/filename="([^"]+)"/i);
      const fileName = match?.[1] || `question-bank-${bank.id}.json`;
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      setExportedBankId(bank.id);
      setNotice(`Exported question bank "${bank.name}" as ${fileName}.`);
      window.setTimeout(() => {
        setExportedBankId((curr) => (curr === bank.id ? null : curr));
      }, 2500);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not export question bank.");
    } finally {
      setExportingBankId(null);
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

      {/* Section Switcher: Segmented Tabs vs Action Buttons */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Quiz hub sections"
          className="inline-flex flex-wrap gap-1 rounded-xl border border-slate-200 bg-slate-100 p-1 dark:border-white/10 dark:bg-slate-800/80"
        >
          <button
            type="button"
            role="tab"
            aria-selected={section === "banks"}
            onClick={() => setSection("banks")}
            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-bold transition ${
              section === "banks"
                ? "bg-teal-600/15 text-teal-800 shadow-sm ring-1 ring-teal-500/30 dark:bg-teal-400/20 dark:text-teal-200 dark:ring-teal-400/30"
                : "text-slate-600 hover:bg-white/60 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/5 dark:hover:text-white"
            }`}
          >
            <Database className="h-4 w-4" /> Question Banks ({banks.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={section === "quizzes"}
            onClick={() => setSection("quizzes")}
            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-bold transition ${
              section === "quizzes"
                ? "bg-teal-600/15 text-teal-800 shadow-sm ring-1 ring-teal-500/30 dark:bg-teal-400/20 dark:text-teal-200 dark:ring-teal-400/30"
                : "text-slate-600 hover:bg-white/60 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/5 dark:hover:text-white"
            }`}
          >
            <Layers className="h-4 w-4" /> Quizzes ({quizzes.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={section === "flashcards"}
            onClick={() => setSection("flashcards")}
            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-bold transition ${
              section === "flashcards"
                ? "bg-teal-600/15 text-teal-800 shadow-sm ring-1 ring-teal-500/30 dark:bg-teal-400/20 dark:text-teal-200 dark:ring-teal-400/30"
                : "text-slate-600 hover:bg-white/60 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/5 dark:hover:text-white"
            }`}
          >
            <Sparkles className="h-4 w-4" /> FlashCards ({flashCardDecks.length})
          </button>
        </div>

        <div className="flex flex-wrap gap-2">
          {section === "banks" ? (
            <>
              <Link href="/tutor/question-banks/ai" className="inline-flex items-center gap-2 rounded-lg border border-teal-600/50 bg-white px-3.5 py-2 text-xs font-bold text-teal-800 shadow-sm hover:bg-teal-50 dark:border-teal-400/40 dark:bg-slate-800 dark:text-teal-200 dark:hover:bg-teal-400/10">
                <Sparkles className="h-3.5 w-3.5" /> Question Generation with AI
              </Link>
              <button type="button" onClick={() => setImportModalOpen(true)} className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 shadow-sm hover:bg-slate-50 dark:border-white/20 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-white/5">
                <Upload className="h-3.5 w-3.5" /> Import
              </button>
              <button type="button" onClick={openCreateBank} className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-3.5 py-2 text-xs font-bold text-white shadow-sm hover:bg-teal-800">
                <Plus className="h-3.5 w-3.5" /> New question bank
              </button>
            </>
          ) : section === "quizzes" ? (
            <button type="button" onClick={openCreateQuiz} className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-3.5 py-2 text-xs font-bold text-white shadow-sm hover:bg-teal-800">
              <Plus className="h-3.5 w-3.5" /> New quiz
            </button>
          ) : (
            <button type="button" onClick={() => setFlashCardCreateTrigger((n) => n + 1)} className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-3.5 py-2 text-xs font-bold text-white shadow-sm hover:bg-teal-800">
              <Plus className="h-3.5 w-3.5" /> New flash card
            </button>
          )}
        </div>
      </div>

      {/* FLASH CARDS CONFIGURATION VIEW */}
      {section === "flashcards" && (
        <FlashCardsTab
          decks={flashCardDecks}
          banks={banks}
          classrooms={classrooms}
          onChanged={load}
          createTrigger={flashCardCreateTrigger}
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
                      {canExportQuiz && (
                        <button
                          type="button"
                          onClick={() => void exportQuizApp(quiz)}
                          disabled={exportingQuizId !== null}
                          className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-sm font-bold transition disabled:opacity-60 ${
                            exportedQuizId === quiz.id
                              ? "border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-400/40 dark:bg-emerald-500/15 dark:text-emerald-200"
                              : "border-teal-200 bg-teal-50 text-teal-800 hover:bg-teal-100 dark:border-teal-300/30 dark:bg-teal-400/10 dark:text-teal-200 dark:hover:bg-teal-400/20"
                          }`}
                        >
                          {exportingQuizId === quiz.id ? (
                            <><Loader2 className="h-4 w-4 animate-spin" /> Exporting…</>
                          ) : exportedQuizId === quiz.id ? (
                            <><Check className="h-4 w-4" /> Exported!</>
                          ) : (
                            <><Download className="h-4 w-4" /> Export</>
                          )}
                        </button>
                      )}
                      <Link
                        href={`/tutor/quizzes/${quiz.id}/preview`}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-sm font-bold text-slate-700 hover:bg-slate-50 dark:border-white/10 dark:text-slate-200 dark:hover:bg-white/5"
                      >
                        <Eye className="h-4 w-4" /> Preview
                      </Link>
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
                        <Link
                          href={`/tutor/question-banks/${bank.id}/preview?from=banks`}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-sm font-bold text-slate-700 hover:bg-slate-50 dark:border-white/10 dark:text-slate-200 dark:hover:bg-white/5"
                        >
                          <Eye className="h-4 w-4" /> Preview
                        </Link>
                        <button
                          type="button"
                          onClick={() => void exportQuestionBank(bank)}
                          disabled={exportingBankId !== null}
                          className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-sm font-bold transition disabled:opacity-60 ${
                            exportedBankId === bank.id
                              ? "border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-400/40 dark:bg-emerald-500/15 dark:text-emerald-200"
                              : "border-teal-200 bg-teal-50 text-teal-800 hover:bg-teal-100 dark:border-teal-300/30 dark:bg-teal-400/10 dark:text-teal-200 dark:hover:bg-teal-400/20"
                          }`}
                        >
                          {exportingBankId === bank.id ? (
                            <><Loader2 className="h-4 w-4 animate-spin" /> Exporting…</>
                          ) : exportedBankId === bank.id ? (
                            <><Check className="h-4 w-4" /> Exported!</>
                          ) : (
                            <><Download className="h-4 w-4" /> Export</>
                          )}
                        </button>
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
                <TopicMultiSelectPanel
                  title="Select topics for quiz (optional)"
                  options={Object.entries(selectedBanksTopicSummary).map(([topic, info]) => ({
                    topic,
                    activeCount: info.active,
                  }))}
                  selectedTopics={Object.keys(quizForm.topicCounts).filter((t) => (quizForm.topicCounts[t] ?? 0) > 0)}
                  onChange={(nextSelected) => {
                    const nextCounts: Record<string, number> = {};
                    for (const t of nextSelected) {
                      const info = selectedBanksTopicSummary[t];
                      nextCounts[t] = Math.max(1, info?.active ?? 1);
                    }
                    setQuizForm({ ...quizForm, topicCounts: nextCounts });
                  }}
                />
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

    </div>
  );
}
