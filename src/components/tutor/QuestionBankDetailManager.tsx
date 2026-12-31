// Change history
// - 2026-12-23: Replaced in-page question bank previews (all questions, new question, and single questions) with navigation to the full-page student preview route using the current draft; renamed the main action to Preview.

"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRightLeft, Check, Copy, Download, Eye, Loader2, Plus, Save, Search, Sparkles, Trash2, X } from "lucide-react";
import ThemeToggle from "@/components/ThemeToggle";
import DuplicateQuestionModal from "@/components/tutor/DuplicateQuestionModal";
import BankStatusConfirmModal from "@/components/tutor/BankStatusConfirmModal";
import QuizQuestionEditor, { createEmptyQuestion } from "@/components/tutor/QuizQuestionEditor";
import { findSimilarQuestion } from "@/lib/question-similarity";
import { saveQuizPreviewDraft } from "@/lib/quiz-preview";
import {
  QUESTION_FORMATS,
  QUESTION_FORMAT_LABELS,
  type QuestionFormat,
  type QuizQuestion,
} from "@/lib/quiz-types";

type BankData = {
  id: string;
  name: string;
  moduleCode: string;
  description: string;
  status: "PUBLISHED" | "DRAFT";
  questions: QuizQuestion[];
};

type ClassroomOption = {
  id: string;
  name: string;
  subject: string;
};

type ClassroomAssignmentItem = {
  id: string;
  classroomId: string;
  isActive: boolean;
  classroom: ClassroomOption;
};

type TargetBankOption = {
  id: string;
  name: string;
  moduleCode: string;
};

type Props = {
  initialBank: BankData;
  moduleCodes: string[];
  linkedItemTitles?: string[];
  otherBanks?: TargetBankOption[];
  allClassrooms?: ClassroomOption[];
  initialClassroomAssignments?: ClassroomAssignmentItem[];
};

type QuestionFilterMeta = {
  topic: string;
  type: QuestionFormat;
  isActive: boolean;
  prompt: string;
};

function buildFilterSnapshot(list: QuizQuestion[]): Record<string, QuestionFilterMeta> {
  const snapshot: Record<string, QuestionFilterMeta> = {};
  for (const q of list) {
    snapshot[q.id] = {
      topic: q.topic,
      type: q.type,
      isActive: q.isActive !== false,
      prompt: q.prompt,
    };
  }
  return snapshot;
}

export default function QuestionBankDetailManager({
  initialBank,
  moduleCodes,
  linkedItemTitles = [],
  otherBanks = [],
  allClassrooms = [],
  initialClassroomAssignments = [],
}: Props) {
  const router = useRouter();
  const [name, setName] = useState(initialBank.name);
  const [moduleCode, setModuleCode] = useState(initialBank.moduleCode);
  const [description, setDescription] = useState(initialBank.description);
  const [status, setStatus] = useState<"PUBLISHED" | "DRAFT">(initialBank.status === "DRAFT" ? "DRAFT" : "PUBLISHED");
  const [questions, setQuestions] = useState<QuizQuestion[]>(initialBank.questions);

  const [assignments, setAssignments] = useState<ClassroomAssignmentItem[]>(initialClassroomAssignments);
  const [assignClassroomId, setAssignClassroomId] = useState("");
  const [assignBusy, setAssignBusy] = useState(false);

  const [showAddPanel, setShowAddPanel] = useState(false);
  const [newQuestionDraft, setNewQuestionDraft] = useState<QuizQuestion>(() => createEmptyQuestion("MCQ_SINGLE", "General"));

  // Snapshot used for filtering & sorting so editing a question's Topic/Format/Status/Prompt
  // in place does not cause the card to vanish or jump mid-edit.
  const [filterSnapshot, setFilterSnapshot] = useState<Record<string, QuestionFilterMeta>>(() =>
    buildFilterSnapshot(initialBank.questions),
  );

  // Search, filter, and sort state
  const [searchQuery, setSearchQuery] = useState("");
  const [topicFilter, setTopicFilter] = useState("ALL");
  const [formatFilter, setFormatFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "ACTIVE" | "INACTIVE">("ALL");
  const [sortBy, setSortBy] = useState<"ORDER" | "TOPIC" | "FORMAT" | "STATUS">("ORDER");

  const [duplicateConflict, setDuplicateConflict] = useState<{
    existingQuestion: QuizQuestion;
    newQuestion: QuizQuestion;
    matchType: "exact" | "similar";
    score: number;
  } | null>(null);

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [targetBankId, setTargetBankId] = useState<string>(otherBanks[0]?.id ?? "");
  const [migrateBusy, setMigrateBusy] = useState(false);
  const [busy, setBusy] = useState(false);
  const [pendingSaveQuestions, setPendingSaveQuestions] = useState<QuizQuestion[] | null>(null);
  const [exporting, setExporting] = useState(false);
  const [exported, setExported] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [savedSnapshot, setSavedSnapshot] = useState(() =>
    JSON.stringify({
      name: initialBank.name,
      moduleCode: initialBank.moduleCode,
      description: initialBank.description ?? "",
      status: initialBank.status === "DRAFT" ? "DRAFT" : "PUBLISHED",
      questions: initialBank.questions ?? [],
    }),
  );

  const hasUnsavedChanges = useMemo(
    () =>
      JSON.stringify({ name, moduleCode, description, status, questions }) !== savedSnapshot,
    [name, moduleCode, description, status, questions, savedSnapshot],
  );

  function handleExitWithConfirm(e?: React.MouseEvent) {
    if (hasUnsavedChanges) {
      const ok = window.confirm(
        "You have unsaved changes. Are you sure you want to exit without saving?",
      );
      if (!ok) {
        e?.preventDefault();
        return;
      }
    }
    if (!e) router.push("/tutor/quizzes?section=banks");
  }

  async function handleExportBank() {
    if (exporting) return;
    setExporting(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch(`/api/tutor/question-banks/${initialBank.id}/export`, { cache: "no-store" });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(typeof data.error === "string" ? data.error : "Could not export question bank.");
      }
      const disposition = response.headers.get("Content-Disposition") || "";
      const match = disposition.match(/filename="([^"]+)"/i);
      const fileName = match?.[1] || `question-bank-${initialBank.id}.json`;
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      setExported(true);
      setNotice(`Exported question bank "${name || initialBank.name}" as ${fileName}.`);
      window.setTimeout(() => setExported(false), 2500);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not export question bank.");
    } finally {
      setExporting(false);
    }
  }

  useEffect(() => {
    setName(initialBank.name);
    setModuleCode(initialBank.moduleCode);
    setDescription(initialBank.description);
    setQuestions(initialBank.questions);
    setFilterSnapshot(buildFilterSnapshot(initialBank.questions));
  }, [initialBank]);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/tutor/question-banks/${initialBank.id}`, { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled || !data?.questionBank) return;
        const loadedQuestions: QuizQuestion[] = data.questionBank.questions ?? [];
        setName(data.questionBank.name);
        setModuleCode(data.questionBank.moduleCode);
        setDescription(data.questionBank.description ?? "");
        setStatus(data.questionBank.status === "DRAFT" ? "DRAFT" : "PUBLISHED");
        setQuestions(loadedQuestions);
        setFilterSnapshot(buildFilterSnapshot(loadedQuestions));
      })
      .catch(() => { /* Keep SSR initialBank if background refresh fails */ });
    return () => {
      cancelled = true;
    };
  }, [initialBank.id]);

  const availableTopics = useMemo(() => {
    const topics = new Set<string>(["General"]);
    for (const q of questions) {
      const t = q.topic.trim();
      if (t) topics.add(t);
    }
    if (topicFilter !== "ALL") topics.add(topicFilter);
    return Array.from(topics).sort((a, b) => {
      if (a === "General") return -1;
      if (b === "General") return 1;
      return a.localeCompare(b);
    });
  }, [questions, topicFilter]);

  const displayedQuestions = useMemo(() => {
    const qLower = searchQuery.trim().toLowerCase();
    const getMeta = (q: QuizQuestion): QuestionFilterMeta =>
      filterSnapshot[q.id] ?? {
        topic: q.topic,
        type: q.type,
        isActive: q.isActive !== false,
        prompt: q.prompt,
      };

    const list = questions
      .map((question, originalIndex) => ({ question, originalIndex, meta: getMeta(question) }))
      .filter(({ meta }) => {
        if (topicFilter !== "ALL" && (meta.topic.trim() || "General").toLowerCase() !== topicFilter.toLowerCase()) return false;
        if (formatFilter !== "ALL" && meta.type !== formatFilter) return false;
        if (statusFilter === "ACTIVE" && !meta.isActive) return false;
        if (statusFilter === "INACTIVE" && meta.isActive) return false;
        if (qLower) {
          const matchesPrompt = meta.prompt.toLowerCase().includes(qLower);
          const matchesTopic = meta.topic.toLowerCase().includes(qLower);
          if (!matchesPrompt && !matchesTopic) return false;
        }
        return true;
      });

    if (sortBy === "TOPIC") {
      list.sort((a, b) => a.meta.topic.localeCompare(b.meta.topic) || a.originalIndex - b.originalIndex);
    } else if (sortBy === "FORMAT") {
      list.sort((a, b) => a.meta.type.localeCompare(b.meta.type) || a.originalIndex - b.originalIndex);
    } else if (sortBy === "STATUS") {
      list.sort((a, b) => Number(b.meta.isActive) - Number(a.meta.isActive) || a.originalIndex - b.originalIndex);
    }
    return list;
  }, [questions, filterSnapshot, searchQuery, topicFilter, formatFilter, statusFilter, sortBy]);

  async function deleteBank() {
    if (!window.confirm(`Delete question bank "${name}" (${moduleCode}) and all its questions?`)) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`/api/tutor/question-banks/${initialBank.id}`, { method: "DELETE" });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Could not delete question bank.");
      router.push("/tutor/quizzes?section=banks");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete question bank.");
      setBusy(false);
    }
  }

  async function saveChanges(nextQuestions = questions, skipStatusConfirm = false) {
    const initialStatus: "PUBLISHED" | "DRAFT" =
      initialBank.status === "DRAFT" ? "DRAFT" : "PUBLISHED";
    if (!skipStatusConfirm && status !== initialStatus) {
      setPendingSaveQuestions(nextQuestions);
      return;
    }

    setPendingSaveQuestions(null);
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch(`/api/tutor/question-banks/${initialBank.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          moduleCode,
          description,
          status,
          questions: nextQuestions,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not save question bank.");
      if (data.questionBank) {
        const savedQuestions: QuizQuestion[] = data.questionBank.questions ?? [];
        const savedStatus: "PUBLISHED" | "DRAFT" = data.questionBank.status === "DRAFT" ? "DRAFT" : "PUBLISHED";
        setName(data.questionBank.name);
        setModuleCode(data.questionBank.moduleCode);
        setDescription(data.questionBank.description ?? "");
        setStatus(savedStatus);
        setQuestions(savedQuestions);
        setFilterSnapshot(buildFilterSnapshot(savedQuestions));
        setSavedSnapshot(
          JSON.stringify({
            name: data.questionBank.name,
            moduleCode: data.questionBank.moduleCode,
            description: data.questionBank.description ?? "",
            status: savedStatus,
            questions: savedQuestions,
          }),
        );
      }
      const savedStatus: "PUBLISHED" | "DRAFT" =
        data.questionBank?.status === "DRAFT" ? "DRAFT" : status;
      const initialStatus: "PUBLISHED" | "DRAFT" =
        initialBank.status === "DRAFT" ? "DRAFT" : "PUBLISHED";
      let saveMsg = "Question bank saved.";
      if (savedStatus !== initialStatus) {
        const verb = savedStatus === "PUBLISHED" ? "Active in" : "Hidden from";
        const summary =
          linkedItemTitles.length === 0
            ? ""
            : linkedItemTitles.length <= 3
              ? ` · ${verb}: ${linkedItemTitles.join(", ")}`
              : ` · ${verb}: ${linkedItemTitles.slice(0, 2).join(", ")} +${linkedItemTitles.length - 2} more`;
        saveMsg = `"${name}" set to ${savedStatus === "PUBLISHED" ? "Published" : "Draft"}${summary}.`;
      }
      setNotice(saveMsg);
      router.push(`/tutor/quizzes?section=banks&notice=${encodeURIComponent(saveMsg)}`);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save question bank.");
    } finally {
      setBusy(false);
    }
  }

  function refreshFilterSnapshot() {
    setFilterSnapshot(buildFilterSnapshot(questions));
  }

  function applyNewQuestion(created: QuizQuestion, replaceExistingId?: string) {
    const nextQuestions = replaceExistingId
      ? questions.map((q) => (q.id === replaceExistingId ? { ...created, id: q.id } : q))
      : [created, ...questions];
    setQuestions(nextQuestions);
    setFilterSnapshot(buildFilterSnapshot(nextQuestions));
    setSearchQuery("");
    setTopicFilter("ALL");
    setFormatFilter("ALL");
    setStatusFilter("ALL");
    setNewQuestionDraft(createEmptyQuestion(created.type, created.topic));
    setShowAddPanel(false);
    setNotice(
      replaceExistingId
        ? "Replaced existing question. Click Save changes to persist."
        : "Added new question at the top. Click Save changes to persist.",
    );
  }

  function handleAddQuestionFromPanel() {
    if (!newQuestionDraft.prompt.trim()) {
      setError("Please enter a question prompt before adding it to the bank.");
      return;
    }
    setError("");
    const created: QuizQuestion = {
      ...newQuestionDraft,
      id: `q_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      topic: newQuestionDraft.topic.trim() || "General",
    };
    const match = findSimilarQuestion(created, questions);
    if (match) {
      setDuplicateConflict({
        existingQuestion: match.question,
        newQuestion: created,
        matchType: match.matchType,
        score: match.score,
      });
      return;
    }
    applyNewQuestion(created);
  }

  function handleDeleteQuestion(index: number) {
    if (!window.confirm(`Delete Question ${index + 1}?`)) return;
    const removed = questions[index];
    const nextQuestions = questions.filter((_, idx) => idx !== index);
    setQuestions(nextQuestions);
    setFilterSnapshot(buildFilterSnapshot(nextQuestions));
    if (removed) setSelectedIds((curr) => curr.filter((id) => id !== removed.id));
    setNotice("Removed question from list. Click Save changes to persist.");
  }

  function toggleSelectQuestion(id: string) {
    setSelectedIds((curr) =>
      curr.includes(id) ? curr.filter((x) => x !== id) : [...curr, id],
    );
  }

  function toggleSelectAllVisible() {
    const visibleIds = displayedQuestions.map(({ question }) => question.id);
    const allSelected = visibleIds.length > 0 && visibleIds.every((id) => selectedIds.includes(id));
    if (allSelected) {
      const visibleSet = new Set(visibleIds);
      setSelectedIds((curr) => curr.filter((id) => !visibleSet.has(id)));
    } else {
      setSelectedIds((curr) => Array.from(new Set([...curr, ...visibleIds])));
    }
  }

  async function transferSelectedQuestions(mode: "move" | "copy") {
    const destination = targetBankId || otherBanks[0]?.id;
    if (!destination) {
      setError("No destination question bank available. Create another question bank first.");
      return;
    }
    if (selectedIds.length === 0) return;
    const target = otherBanks.find((b) => b.id === destination);
    const verb = mode === "copy" ? "Duplicate copy" : "Move";
    if (
      !window.confirm(
        `${verb} ${selectedIds.length} selected question${selectedIds.length === 1 ? "" : "s"} to "[${target?.moduleCode ?? ""}] ${target?.name ?? "destination bank"}"?`,
      )
    ) {
      return;
    }

    setMigrateBusy(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch(`/api/tutor/question-banks/${initialBank.id}/migrate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ targetBankId: destination, questionIds: selectedIds, mode }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || `Could not ${mode} questions.`);

      if (mode === "move") {
        const movedSet = new Set<string>(data.movedIds ?? []);
        const remaining = questions.filter((q) => !movedSet.has(q.id));
        setQuestions(remaining);
        setFilterSnapshot(buildFilterSnapshot(remaining));
        setNotice(
          `Moved ${data.movedCount} question${data.movedCount === 1 ? "" : "s"} to [${data.targetBank?.moduleCode}] ${data.targetBank?.name}.`,
        );
      } else {
        setNotice(
          `Copied ${data.copiedCount} question${data.copiedCount === 1 ? "" : "s"} to [${data.targetBank?.moduleCode}] ${data.targetBank?.name}.`,
        );
      }
      setSelectedIds([]);
    } catch (err) {
      setError(err instanceof Error ? err.message : `Could not ${mode} questions.`);
    } finally {
      setMigrateBusy(false);
    }
  }

  const activeCount = questions.filter((q) => q.isActive !== false).length;

  const unassignedClassrooms = useMemo(() => {
    const assignedSet = new Set(assignments.map((a) => a.classroomId));
    return allClassrooms.filter((c) => !assignedSet.has(c.id));
  }, [allClassrooms, assignments]);

  async function assignToClassroom() {
    const targetId = assignClassroomId || unassignedClassrooms[0]?.id;
    if (!targetId) return;
    setAssignBusy(true);
    setError("");
    try {
      const res = await fetch(`/api/tutor/question-banks/${initialBank.id}/classrooms`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ classroomId: targetId, isActive: true }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not assign classroom.");
      setAssignments(data.assignments ?? []);
      setAssignClassroomId("");
      setNotice("Question bank assigned to classroom.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not assign classroom.");
    } finally {
      setAssignBusy(false);
    }
  }

  async function toggleAssignmentActive(classroomId: string, nextActive: boolean) {
    setAssignBusy(true);
    setError("");
    try {
      const res = await fetch(`/api/tutor/question-banks/${initialBank.id}/classrooms`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ classroomId, isActive: nextActive }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not update classroom assignment.");
      setAssignments(data.assignments ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update classroom assignment.");
    } finally {
      setAssignBusy(false);
    }
  }

  async function removeAssignment(classroomId: string) {
    if (!window.confirm("Remove this question bank from the classroom?")) return;
    setAssignBusy(true);
    setError("");
    try {
      const res = await fetch(
        `/api/tutor/question-banks/${initialBank.id}/classrooms?classroomId=${encodeURIComponent(classroomId)}`,
        { method: "DELETE" },
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not remove classroom assignment.");
      setAssignments(data.assignments ?? []);
      setNotice("Removed question bank from classroom.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not remove classroom assignment.");
    } finally {
      setAssignBusy(false);
    }
  }

  function openPreviewPage(
    previewTitle: string,
    previewList: QuizQuestion[],
    previewDescription = "",
  ) {
    saveQuizPreviewDraft("bank", initialBank.id, {
      title: previewTitle,
      description: previewDescription,
      questions: previewList,
    });
    router.push(`/tutor/question-banks/${initialBank.id}/preview?draft=1&from=edit`);
  }

  return (
    <main className="min-h-screen bg-[#f5f7f2] dark:bg-[#101a1a]">
      <header className="sticky top-0 z-20 border-b border-gray-200 bg-white/85 backdrop-blur-xl dark:border-white/10 dark:bg-[#172625]/90">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
          <Link
            href="/tutor/quizzes?section=banks"
            onClick={handleExitWithConfirm}
            className="inline-flex items-center gap-2 text-sm font-semibold text-gray-600 hover:text-teal-700 dark:text-slate-300 dark:hover:text-teal-300"
          >
            <ArrowLeft className="h-4 w-4" /> Question Banks
          </Link>
          <span className="font-bold text-gray-900 dark:text-white">Manage Question Bank</span>
          <ThemeToggle />
        </div>
      </header>

      <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
        <section className="rounded-3xl border border-teal-400 bg-gradient-to-br from-teal-100 via-white to-cyan-100 p-6 dark:border-teal-300/15 dark:from-[#153d37] dark:via-slate-800 dark:to-[#153444]">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <p className="text-xs font-extrabold uppercase tracking-[.16em] text-teal-900 dark:text-teal-300 sm:text-sm">
                {moduleCode || "Module"} · {activeCount}/{questions.length} active
              </p>
              <h1 className="mt-1 break-words text-2xl font-black tracking-tight text-gray-900 dark:text-white sm:text-3xl">{name}</h1>
              {description && <p className="mt-1 text-sm text-gray-700 dark:text-slate-300">{description}</p>}
            </div>
            <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
              <button
                type="button"
                disabled={questions.length === 0}
                onClick={() =>
                  openPreviewPage(`[${moduleCode}] ${name}`, questions, description)
                }
                className="inline-flex h-10 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-slate-300 bg-white px-4 text-sm font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-white/15 dark:bg-slate-800 dark:text-slate-200"
              >
                <Eye className="h-4 w-4 shrink-0" /> Preview
              </button>
              <button
                type="button"
                onClick={() => void handleExportBank()}
                disabled={exporting}
                className={`inline-flex h-10 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border px-4 text-sm font-bold transition disabled:opacity-60 ${
                  exported
                    ? "border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-400/40 dark:bg-emerald-500/15 dark:text-emerald-200"
                    : "border-teal-200 bg-teal-50 text-teal-800 hover:bg-teal-100 dark:border-teal-300/30 dark:bg-teal-400/10 dark:text-teal-200 dark:hover:bg-teal-400/20"
                }`}
              >
                {exporting ? (
                  <><Loader2 className="h-4 w-4 shrink-0 animate-spin" /> Exporting…</>
                ) : exported ? (
                  <><Check className="h-4 w-4 shrink-0" /> Exported!</>
                ) : (
                  <><Download className="h-4 w-4 shrink-0" /> Export</>
                )}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void saveChanges()}
                className="inline-flex h-10 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-teal-700 px-4 text-sm font-bold text-white hover:bg-teal-800 disabled:opacity-50"
              >
                <Save className="h-4 w-4 shrink-0" /> {busy ? "Saving…" : "Save changes"}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void deleteBank()}
                className="inline-flex h-10 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-red-200 bg-white px-4 text-sm font-bold text-red-700 hover:bg-red-50 disabled:opacity-50 dark:border-red-300/30 dark:bg-slate-800 dark:text-red-300"
              >
                <Trash2 className="h-4 w-4 shrink-0" /> Delete bank
              </button>
            </div>
          </div>
        </section>

        {error && <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-semibold text-red-700 dark:border-red-300/20 dark:bg-red-950/40 dark:text-red-200">{error}</div>}
        {notice && <div className="rounded-xl border border-teal-200 bg-teal-50 p-3 text-sm font-semibold text-teal-900 dark:border-teal-300/20 dark:bg-teal-300/10 dark:text-teal-100">{notice}</div>}

        {/* Bank Details Section */}
        <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm dark:border-white/10 dark:bg-slate-800">
          <h2 className="mb-4 text-lg font-black text-navy dark:text-white">Question Bank Details</h2>
          <div className="grid gap-4 sm:grid-cols-3">
            <label className="block text-sm font-bold text-slate-700 dark:text-slate-200">
              Bank name *
              <input required maxLength={200} value={name} onChange={(e) => setName(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white" />
            </label>
            <label className="block text-sm font-bold text-slate-700 dark:text-slate-200">
              Module Code *
              <input required maxLength={100} list="bank-detail-module-codes" value={moduleCode} onChange={(e) => setModuleCode(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white" />
              <datalist id="bank-detail-module-codes">
                {moduleCodes.map((code) => <option key={code} value={code} />)}
              </datalist>
            </label>
            <label className="block text-sm font-bold text-slate-700 dark:text-slate-200">
              Status
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value === "DRAFT" ? "DRAFT" : "PUBLISHED")}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-bold text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white"
              >
                <option value="PUBLISHED">Published</option>
                <option value="DRAFT">Draft</option>
              </select>
              {linkedItemTitles.length > 0 && status !== (initialBank.status === "DRAFT" ? "DRAFT" : "PUBLISHED") && (
                <span className="mt-1 block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  {status === "PUBLISHED" ? "Will reactivate in: " : "Will hide from: "}
                  {linkedItemTitles.length <= 3
                    ? linkedItemTitles.join(", ")
                    : `${linkedItemTitles.slice(0, 2).join(", ")} +${linkedItemTitles.length - 2} more`}
                </span>
              )}
            </label>
          </div>
          <label className="mt-4 block text-sm font-bold text-slate-700 dark:text-slate-200">
            Description
            <input maxLength={1000} value={description} onChange={(e) => setDescription(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white" />
          </label>
        </section>

        {/* Classroom Assignments Section */}
        <section className="space-y-4 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm dark:border-white/10 dark:bg-slate-800">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="text-lg font-black text-navy dark:text-white">Classroom Assignments ({assignments.length})</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Assign this question bank to classrooms so students can select it in Run Your Own Quiz.
              </p>
            </div>
            {unassignedClassrooms.length > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={assignClassroomId || unassignedClassrooms[0]?.id || ""}
                  onChange={(e) => setAssignClassroomId(e.target.value)}
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white"
                >
                  {unassignedClassrooms.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.subject})
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={assignBusy}
                  onClick={() => void assignToClassroom()}
                  className="inline-flex items-center gap-1 rounded-xl bg-teal-700 px-3.5 py-2 text-xs font-bold text-white hover:bg-teal-800 disabled:opacity-50"
                >
                  <Plus className="h-3.5 w-3.5" /> Assign to classroom
                </button>
              </div>
            )}
          </div>

          {assignments.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-slate-300 p-5 text-center text-xs text-slate-500 dark:border-white/10 dark:text-slate-400">
              No classrooms directly assigned yet. Select a classroom above to make this question bank available to its students.
            </p>
          ) : (
            <div className="divide-y divide-slate-200 rounded-2xl border border-slate-200 dark:divide-white/10 dark:border-white/10">
              {assignments.map((a) => (
                <div key={a.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold text-navy dark:text-white">{a.classroom.name}</span>
                    <span className="rounded-full bg-sky-100 px-2.5 py-0.5 text-[11px] font-bold text-sky-900 dark:bg-sky-300/15 dark:text-sky-200">
                      {a.classroom.subject}
                    </span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                        a.isActive
                          ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-400/20 dark:text-emerald-200"
                          : "bg-slate-200 text-slate-700 dark:bg-white/10 dark:text-slate-300"
                      }`}
                    >
                      {a.isActive ? "Active" : "Inactive"}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={assignBusy}
                      onClick={() => void toggleAssignmentActive(a.classroomId, !a.isActive)}
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-white/15 dark:bg-slate-900 dark:text-slate-200"
                    >
                      {a.isActive ? "Deactivate" : "Activate"}
                    </button>
                    <button
                      type="button"
                      disabled={assignBusy}
                      onClick={() => void removeAssignment(a.classroomId)}
                      className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-white px-2.5 py-1 text-xs font-bold text-red-700 hover:bg-red-50 disabled:opacity-50 dark:border-red-300/30 dark:bg-slate-900 dark:text-red-300"
                    >
                      <Trash2 className="h-3.5 w-3.5" /> Remove
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Standalone Add New Question Panel (directly after Classroom Assignments) */}
        <section className="space-y-4 rounded-3xl border border-teal-300/80 bg-white p-6 shadow-sm dark:border-teal-400/25 dark:bg-slate-800">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-black text-navy dark:text-white">Add New Question</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Manually create a question (with optional image, code snippet, or diagram) and add it to this bank.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Link
                href={`/tutor/question-banks/ai?bankId=${initialBank.id}`}
                className="inline-flex items-center gap-1.5 rounded-xl border border-teal-700 bg-white px-4 py-2 text-xs font-bold text-teal-800 hover:bg-teal-50 dark:border-teal-300/40 dark:bg-slate-900 dark:text-teal-200"
              >
                <Sparkles className="h-3.5 w-3.5" /> Question Generation with AI
              </Link>
              <button
                type="button"
                onClick={() => {
                  setError("");
                  setShowAddPanel((open) => !open);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2 text-xs font-bold text-white hover:bg-teal-800"
              >
                {showAddPanel ? <X className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
                {showAddPanel ? "Close add panel" : "Add question"}
              </button>
            </div>
          </div>

          {showAddPanel && (
            <div className="space-y-4 rounded-2xl border-2 border-teal-300/70 bg-teal-50/40 p-4 dark:border-teal-400/30 dark:bg-teal-950/20 sm:p-5">
              <QuizQuestionEditor
                question={newQuestionDraft}
                index={0}
                titleOverride="New Question"
                canDelete={false}
                hideStatusBadge
                topicSuggestions={availableTopics}
                onChange={setNewQuestionDraft}
                onDelete={() => undefined}
                onPreview={() => openPreviewPage("Preview: New Question", [newQuestionDraft])}
              />
              <div className="flex flex-wrap items-center justify-end gap-2 border-t border-teal-200/70 pt-3 dark:border-teal-400/20">
                <button
                  type="button"
                  onClick={() => setNewQuestionDraft(createEmptyQuestion(newQuestionDraft.type, newQuestionDraft.topic.trim() || "General"))}
                  className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-white/15 dark:bg-slate-900 dark:text-slate-200"
                >
                  Reset
                </button>
                <button
                  type="button"
                  onClick={() => setShowAddPanel(false)}
                  className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-white/15 dark:bg-slate-900 dark:text-slate-200"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleAddQuestionFromPanel}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2 text-xs font-bold text-white hover:bg-teal-800"
                >
                  <Plus className="h-3.5 w-3.5" /> Add to bank
                </button>
              </div>
            </div>
          )}
        </section>

        {/* Question Management Section */}
        <section className="space-y-4 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm dark:border-white/10 dark:bg-slate-800">
          <div>
            <h2 className="text-lg font-black text-navy dark:text-white">Questions ({questions.length})</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">Edit, delete, activate/deactivate, copy/move, or preview individual questions.</p>
          </div>

          {/* Sort & Filter Controls */}
          <div className="grid gap-2.5 rounded-2xl border border-slate-200 bg-slate-50/70 p-3 sm:grid-cols-2 lg:grid-cols-5 dark:border-white/10 dark:bg-white/[0.03]">
            <label className="relative flex items-center">
              <Search className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-slate-400" />
              <input
                value={searchQuery}
                onChange={(e) => {
                  refreshFilterSnapshot();
                  setSearchQuery(e.target.value);
                }}
                placeholder="Search prompt or topic…"
                className="w-full rounded-xl border border-slate-300 bg-white py-2 pl-8 pr-3 text-xs text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white"
              />
            </label>
            <select
              value={topicFilter}
              onChange={(e) => {
                refreshFilterSnapshot();
                setTopicFilter(e.target.value);
              }}
              className="rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs font-semibold dark:border-white/10 dark:bg-slate-900 dark:text-white"
            >
              <option value="ALL">All topics</option>
              {availableTopics.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
            <select
              value={formatFilter}
              onChange={(e) => {
                refreshFilterSnapshot();
                setFormatFilter(e.target.value);
              }}
              className="rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs font-semibold dark:border-white/10 dark:bg-slate-900 dark:text-white"
            >
              <option value="ALL">All formats</option>
              {QUESTION_FORMATS.map((fmt) => <option key={fmt} value={fmt}>{QUESTION_FORMAT_LABELS[fmt]}</option>)}
            </select>
            <select
              value={statusFilter}
              onChange={(e) => {
                refreshFilterSnapshot();
                setStatusFilter(e.target.value as "ALL" | "ACTIVE" | "INACTIVE");
              }}
              className="rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs font-semibold dark:border-white/10 dark:bg-slate-900 dark:text-white"
            >
              <option value="ALL">All statuses</option>
              <option value="ACTIVE">Published</option>
              <option value="INACTIVE">Draft</option>
            </select>
            <select
              value={sortBy}
              onChange={(e) => {
                refreshFilterSnapshot();
                setSortBy(e.target.value as "ORDER" | "TOPIC" | "FORMAT" | "STATUS");
              }}
              className="rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs font-semibold dark:border-white/10 dark:bg-slate-900 dark:text-white"
            >
              <option value="ORDER">Sort: Original order</option>
              <option value="TOPIC">Sort: Topic (A–Z)</option>
              <option value="FORMAT">Sort: Format</option>
              <option value="STATUS">Sort: Active first</option>
            </select>
          </div>

          {/* Multi-select migration toolbar */}
          {displayedQuestions.length > 0 && otherBanks.length > 0 && (
            <div className="flex flex-col gap-2.5 rounded-2xl border border-sky-200 bg-sky-50/70 p-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between dark:border-sky-400/20 dark:bg-sky-950/25">
              <div className="flex flex-wrap items-center gap-3">
                <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-bold text-slate-800 dark:text-slate-100">
                  <input
                    type="checkbox"
                    checked={
                      displayedQuestions.length > 0 &&
                      displayedQuestions.every(({ question }) => selectedIds.includes(question.id))
                    }
                    onChange={toggleSelectAllVisible}
                    className="h-4 w-4 rounded accent-teal-700"
                  />
                  Select all visible ({displayedQuestions.length})
                </label>
                {selectedIds.length > 0 && (
                  <span className="rounded-full bg-teal-700 px-2.5 py-0.5 text-[11px] font-bold text-white">
                    {selectedIds.length} selected
                  </span>
                )}
              </div>

              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <select
                  value={targetBankId}
                  onChange={(e) => setTargetBankId(e.target.value)}
                  disabled={migrateBusy}
                  className="min-w-0 rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white"
                >
                  {otherBanks.map((b) => (
                    <option key={b.id} value={b.id}>
                      Destination: [{b.moduleCode}] {b.name}
                    </option>
                  ))}
                </select>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={migrateBusy || selectedIds.length === 0}
                    onClick={() => void transferSelectedQuestions("copy")}
                    className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl border border-teal-700 bg-white px-3.5 py-1.5 text-xs font-bold text-teal-800 hover:bg-teal-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-teal-300/40 dark:bg-slate-900 dark:text-teal-200 dark:hover:bg-teal-300/10"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    {migrateBusy ? "Working…" : "Copy selected"}
                  </button>
                  <button
                    type="button"
                    disabled={migrateBusy || selectedIds.length === 0}
                    onClick={() => void transferSelectedQuestions("move")}
                    className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-teal-700 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <ArrowRightLeft className="h-3.5 w-3.5" />
                    {migrateBusy ? "Working…" : "Move selected"}
                  </button>
                  {selectedIds.length > 0 && (
                    <button
                      type="button"
                      disabled={migrateBusy}
                      onClick={() => setSelectedIds([])}
                      className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-white/15 dark:bg-slate-900 dark:text-slate-200"
                    >
                      Clear
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {displayedQuestions.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500 dark:border-white/10 dark:text-slate-400">
              {questions.length === 0
                ? "No questions in this bank yet. Click Add question above or generate with AI."
                : "No questions match the current filters."}
            </p>
          ) : (
            <div className="space-y-4">
              {displayedQuestions.map(({ question, originalIndex }) => {
                const isSelected = selectedIds.includes(question.id);
                return (
                  <QuizQuestionEditor
                    key={question.id}
                    question={question}
                    index={originalIndex}
                    canDelete
                    topicSuggestions={availableTopics}
                    selected={otherBanks.length > 0 ? isSelected : undefined}
                    onToggleSelect={otherBanks.length > 0 ? () => toggleSelectQuestion(question.id) : undefined}
                    onPreview={() =>
                      openPreviewPage(`Preview: Question ${originalIndex + 1}`, [question])
                    }
                    onChange={(updated) => setQuestions((curr) => curr.map((item, idx) => (idx === originalIndex ? updated : item)))}
                    onDelete={() => handleDeleteQuestion(originalIndex)}
                  />
                );
              })}
            </div>
          )}

          {error && <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-semibold text-red-700 dark:border-red-300/20 dark:bg-red-950/40 dark:text-red-200">{error}</div>}
          {notice && <div className="rounded-xl border border-teal-200 bg-teal-50 p-3 text-sm font-semibold text-teal-900 dark:border-teal-300/20 dark:bg-teal-300/10 dark:text-teal-100">{notice}</div>}

          <div className="flex justify-end gap-3 border-t border-slate-200 pt-4 dark:border-white/10">
            <Link
              href="/tutor/quizzes?section=banks"
              onClick={handleExitWithConfirm}
              className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-bold text-slate-700 hover:bg-slate-50 dark:border-white/10 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              Cancel
            </Link>
            <button
              type="button"
              disabled={busy}
              onClick={() => void saveChanges()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-5 py-2.5 text-sm font-bold text-white hover:bg-teal-800 disabled:opacity-50"
            >
              <Save className="h-4 w-4" /> {busy ? "Saving…" : "Save changes"}
            </button>
          </div>
        </section>
      </div>

      {pendingSaveQuestions && (
        <BankStatusConfirmModal
          bankName={name.trim() || initialBank.name}
          targetStatus={status}
          linkedItemTitles={linkedItemTitles}
          busy={busy}
          onCancel={() => setPendingSaveQuestions(null)}
          onConfirm={() => void saveChanges(pendingSaveQuestions, true)}
        />
      )}

      {duplicateConflict && (
        <DuplicateQuestionModal
          existingQuestion={duplicateConflict.existingQuestion}
          newQuestion={duplicateConflict.newQuestion}
          matchType={duplicateConflict.matchType}
          score={duplicateConflict.score}
          onReplace={() => {
            const { newQuestion, existingQuestion } = duplicateConflict;
            setDuplicateConflict(null);
            applyNewQuestion(newQuestion, existingQuestion.id);
          }}
          onKeepExisting={() => {
            setDuplicateConflict(null);
            setNotice("Kept existing question. New question was not added.");
          }}
        />
      )}
    </main>
  );
}
