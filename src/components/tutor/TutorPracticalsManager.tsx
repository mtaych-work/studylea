"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Check,
  Code2,
  Download,
  FileArchive,
  Loader2,
  Lock,
  LockOpen,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import ThemeToggle from "@/components/ThemeToggle";

export type TutorPracticalItem = {
  id: string;
  exerciseNumber: number;
  title: string;
  topicFolder: string;
  summary: string | null;
  status: string;
  solutionsReleased: boolean;
  hasPdf: boolean;
  questionCount: number;
  questions: { id: string; orderIndex: number; title: string; functionSignature: string }[];
  classrooms: { id: string; name: string; subject: string }[];
  updatedAt: string;
};

type ClassroomOption = { id: string; name: string; subject: string };
type LessonOption = { id: string; title: string; isPublished: boolean };

type GeneratedDraft = {
  title: string;
  topicFolder: string;
  summary: string;
  questions: Array<{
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
  }>;
};

function fmtNum(n: number) {
  return String(Math.max(1, n)).padStart(2, "0");
}

export default function TutorPracticalsManager({
  initialPracticals,
  classrooms,
  lessons,
}: {
  initialPracticals: TutorPracticalItem[];
  classrooms: ClassroomOption[];
  lessons: LessonOption[];
}) {
  const [items, setItems] = useState<TutorPracticalItem[]>(initialPracticals);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [downloadKey, setDownloadKey] = useState<string | null>(null);
  const [downloadedKey, setDownloadedKey] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  // Search, filters, grouping & sort
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "PUBLISHED" | "DRAFT">("ALL");
  const [solutionFilter, setSolutionFilter] = useState<"ALL" | "RELEASED" | "LOCKED">("ALL");
  const [classroomFilter, setClassroomFilter] = useState("ALL");
  const [groupOrder, setGroupOrder] = useState<"PUBLISHED_FIRST" | "DRAFT_FIRST" | "FLAT">("PUBLISHED_FIRST");
  const [sortBy, setSortBy] = useState<"NUM_ASC" | "NUM_DESC" | "TITLE_ASC" | "TITLE_DESC">("NUM_ASC");

  const compareItems = (a: TutorPracticalItem, b: TutorPracticalItem) => {
    if (sortBy === "NUM_DESC") return b.exerciseNumber - a.exerciseNumber;
    if (sortBy === "TITLE_ASC") {
      return a.title.localeCompare(b.title, undefined, { numeric: true, sensitivity: "base" });
    }
    if (sortBy === "TITLE_DESC") {
      return b.title.localeCompare(a.title, undefined, { numeric: true, sensitivity: "base" });
    }
    return a.exerciseNumber - b.exerciseNumber;
  };

  const qLower = searchQuery.trim().toLowerCase();
  const filteredItems = items
    .filter((item) => {
      if (statusFilter === "PUBLISHED" && item.status !== "PUBLISHED") return false;
      if (statusFilter === "DRAFT" && item.status === "PUBLISHED") return false;
      if (solutionFilter === "RELEASED" && !item.solutionsReleased) return false;
      if (solutionFilter === "LOCKED" && item.solutionsReleased) return false;
      if (classroomFilter === "UNASSIGNED" && item.classrooms.length > 0) return false;
      if (classroomFilter !== "ALL" && classroomFilter !== "UNASSIGNED") {
        if (!item.classrooms.some((c) => c.id === classroomFilter)) return false;
      }
      if (qLower) {
        const hay = `practical_${fmtNum(item.exerciseNumber)} ${item.title} ${item.topicFolder} ${item.summary ?? ""}`.toLowerCase();
        if (!hay.includes(qLower)) return false;
      }
      return true;
    })
    .sort(compareItems);

  const groupedSections = (() => {
    const published = filteredItems.filter((i) => i.status === "PUBLISHED");
    const drafts = filteredItems.filter((i) => i.status !== "PUBLISHED");
    const order =
      groupOrder === "DRAFT_FIRST"
        ? [
            { key: "DRAFT", label: "Draft", list: drafts, badge: "bg-amber-100 text-amber-800 dark:bg-amber-400/20 dark:text-amber-200" },
            { key: "PUBLISHED", label: "Published", list: published, badge: "bg-emerald-100 text-emerald-800 dark:bg-emerald-400/20 dark:text-emerald-200" },
          ]
        : [
            { key: "PUBLISHED", label: "Published", list: published, badge: "bg-emerald-100 text-emerald-800 dark:bg-emerald-400/20 dark:text-emerald-200" },
            { key: "DRAFT", label: "Draft", list: drafts, badge: "bg-amber-100 text-amber-800 dark:bg-amber-400/20 dark:text-amber-200" },
          ];
    return order.filter((g) => g.list.length > 0);
  })();

  // Upload ZIP modal
  const [uploadOpen, setUploadOpen] = useState(false);
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploadTitle, setUploadTitle] = useState("");
  const [uploadClassroomIds, setUploadClassroomIds] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);

  // AI Generate modal
  const [aiOpen, setAiOpen] = useState(false);
  const [aiTopic, setAiTopic] = useState("");
  const [aiDifficulty, setAiDifficulty] = useState("Intermediate");
  const [aiCount, setAiCount] = useState(5);
  const [aiInstructions, setAiInstructions] = useState("");
  const [aiLessonIds, setAiLessonIds] = useState<string[]>([]);
  const [aiGenerating, setAiGenerating] = useState(false);
  const [aiDraft, setAiDraft] = useState<GeneratedDraft | null>(null);
  const [aiClassroomIds, setAiClassroomIds] = useState<string[]>([]);
  const [aiSaving, setAiSaving] = useState(false);

  // Assign classrooms modal
  const [assignTarget, setAssignTarget] = useState<TutorPracticalItem | null>(null);
  const [assignIds, setAssignIds] = useState<string[]>([]);

  async function refreshList() {
    const res = await fetch("/api/tutor/practicals");
    if (res.ok) {
      const data = await res.json();
      setItems(data.practicals ?? []);
    }
  }

  async function handleUploadZip(e: React.FormEvent) {
    e.preventDefault();
    if (!uploadFile) {
      setError("Please choose a .zip file.");
      return;
    }
    setUploading(true);
    setError("");
    setNotice("");
    try {
      const fd = new FormData();
      fd.append("file", uploadFile);
      if (uploadTitle.trim()) fd.append("title", uploadTitle.trim());
      if (uploadClassroomIds.length > 0) fd.append("classroomIds", uploadClassroomIds.join(","));

      const res = await fetch("/api/tutor/practicals/import", { method: "POST", body: fd });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Upload failed.");

      await refreshList();
      setUploadOpen(false);
      setUploadFile(null);
      setUploadTitle("");
      setUploadClassroomIds([]);
      setNotice(`Imported Practical_${fmtNum(data.practical.exerciseNumber)} (${data.practical.title}).`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setUploading(false);
    }
  }

  async function handleGenerateAi(e: React.FormEvent) {
    e.preventDefault();
    if (!aiTopic.trim()) {
      setError("Please enter a topic.");
      return;
    }
    setAiGenerating(true);
    setError("");
    setAiDraft(null);
    try {
      const res = await fetch("/api/tutor/practicals/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          topic: aiTopic.trim(),
          questionCount: aiCount,
          difficulty: aiDifficulty,
          instructions: aiInstructions.trim(),
          lessonIds: aiLessonIds,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "AI generation failed.");
      setAiDraft(data.draft);
    } catch (err) {
      setError(err instanceof Error ? err.message : "AI generation failed.");
    } finally {
      setAiGenerating(false);
    }
  }

  async function handleSaveAiDraft() {
    if (!aiDraft) return;
    setAiSaving(true);
    setError("");
    try {
      const res = await fetch("/api/tutor/practicals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: aiDraft.title,
          topicFolder: aiDraft.topicFolder,
          summary: aiDraft.summary,
          questions: aiDraft.questions,
          classroomIds: aiClassroomIds,
          status: "DRAFT",
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not save practical.");
      await refreshList();
      setAiOpen(false);
      setAiDraft(null);
      setAiTopic("");
      setAiInstructions("");
      setAiLessonIds([]);
      setAiClassroomIds([]);
      setNotice(`Saved Practical_${fmtNum(data.practical.exerciseNumber)}: ${data.practical.title} (Draft).`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save practical.");
    } finally {
      setAiSaving(false);
    }
  }

  async function patchPractical(id: string, payload: Record<string, unknown>, successMsg: string) {
    setBusyId(id);
    setError("");
    setNotice("");
    try {
      const res = await fetch(`/api/tutor/practicals/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Update failed.");
      await refreshList();
      setNotice(successMsg);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Update failed.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleDelete(item: TutorPracticalItem) {
    if (!window.confirm(`Move Practical_${fmtNum(item.exerciseNumber)} (${item.title}) to Trash Bin?`)) return;
    setBusyId(item.id);
    setError("");
    setNotice("");
    try {
      const res = await fetch(`/api/tutor/practicals/${item.id}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Could not move practical to Trash Bin.");
      setItems((curr) => curr.filter((x) => x.id !== item.id));
      setNotice(`Moved Practical_${fmtNum(item.exerciseNumber)} (${item.title}) to Trash Bin.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not move practical to Trash Bin.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleDownload(id: string, mode: "exercises" | "solutions" | "both") {
    const key = `${id}:${mode}`;
    setDownloadKey(key);
    setDownloadedKey(null);
    setError("");
    try {
      const res = await fetch(`/api/tutor/practicals/${id}/export?mode=${mode}`);
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || "Export failed.");
      }
      const blob = await res.blob();
      const disp = res.headers.get("Content-Disposition") || "";
      const m = disp.match(/filename="([^"]+)"/);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = m?.[1] || `practical-${mode}.zip`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setDownloadedKey(key);
      setTimeout(() => setDownloadedKey((curr) => (curr === key ? null : curr)), 2500);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Export failed.");
    } finally {
      setDownloadKey(null);
    }
  }

  return (
    <main className="min-h-screen bg-[#f5f7f2] dark:bg-[#101a1a]">
      <header className="sticky top-0 z-20 border-b border-gray-200 bg-white/85 backdrop-blur-xl dark:border-white/10 dark:bg-[#172625]/90">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
          <Link href="/dashboard" className="inline-flex items-center gap-2 text-sm font-semibold text-gray-600 hover:text-teal-700 dark:text-slate-300 dark:hover:text-teal-300">
            <ArrowLeft className="h-4 w-4" /> Dashboard
          </Link>
          <span className="font-bold text-gray-900 dark:text-white">Coding Practicals</span>
          <ThemeToggle />
        </div>
      </header>

      <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
        <section className="rounded-3xl border border-teal-400/50 bg-gradient-to-br from-teal-100 via-white to-cyan-100 p-6 dark:border-teal-300/15 dark:from-[#153d37] dark:via-slate-800 dark:to-[#153444]">
          <p className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-[.16em] text-teal-800 dark:text-teal-300">
            <Code2 className="h-4 w-4" /> Tutor space
          </p>
          <h1 className="mt-1 text-3xl font-black tracking-tight text-slate-900 dark:text-white">
            Coding Practicals
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-slate-700 dark:text-slate-300">
            Generate JavaScript coding practice sets via AI or upload existing <code className="rounded bg-black/10 px-1 py-0.5 text-xs">Practical_NN.zip</code> packages. Uses your exact <code className="rounded bg-black/10 px-1 py-0.5 text-xs">package.json</code> and <code className="rounded bg-black/10 px-1 py-0.5 text-xs">run.js</code> test runner, and lets you release solutions whenever you are ready.
          </p>
        </section>

        <div className="flex flex-wrap items-center justify-end gap-2">
          <Link
            href="/tutor/practicals/new"
            className="inline-flex items-center gap-2 rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-bold text-white hover:bg-teal-800"
          >
            <Plus className="h-4 w-4" /> Create Practical
          </Link>
        </div>

        {/* Search, Filter, Group & Sort Bar */}
        {items.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm dark:border-white/10 dark:bg-slate-800">
            <label className="relative flex min-w-[180px] flex-1 items-center">
              <Search className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-slate-400" />
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search practicals…"
                className="w-full rounded-lg border border-slate-300 bg-white py-1.5 pl-8 pr-2.5 text-xs text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white"
              />
            </label>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
              aria-label="Filter by status"
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold dark:border-white/10 dark:bg-slate-900 dark:text-white"
            >
              <option value="ALL">All statuses</option>
              <option value="PUBLISHED">Published</option>
              <option value="DRAFT">Draft</option>
            </select>
            <select
              value={solutionFilter}
              onChange={(e) => setSolutionFilter(e.target.value as typeof solutionFilter)}
              aria-label="Filter by solutions"
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold dark:border-white/10 dark:bg-slate-900 dark:text-white"
            >
              <option value="ALL">All solutions</option>
              <option value="RELEASED">Released</option>
              <option value="LOCKED">Locked</option>
            </select>
            <select
              value={classroomFilter}
              onChange={(e) => setClassroomFilter(e.target.value)}
              aria-label="Filter by classroom"
              className="max-w-[180px] rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold dark:border-white/10 dark:bg-slate-900 dark:text-white"
            >
              <option value="ALL">All classrooms</option>
              <option value="UNASSIGNED">Unassigned only</option>
              {classrooms.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            <select
              value={groupOrder}
              onChange={(e) => setGroupOrder(e.target.value as typeof groupOrder)}
              aria-label="Group order"
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold dark:border-white/10 dark:bg-slate-900 dark:text-white"
            >
              <option value="PUBLISHED_FIRST">Group: Published → Draft</option>
              <option value="DRAFT_FIRST">Group: Draft → Published</option>
              <option value="FLAT">Group: None</option>
            </select>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
              aria-label="Sort practicals"
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold dark:border-white/10 dark:bg-slate-900 dark:text-white"
            >
              <option value="NUM_ASC">Sort: # Asc</option>
              <option value="NUM_DESC">Sort: # Desc</option>
              <option value="TITLE_ASC">Sort: Title A–Z</option>
              <option value="TITLE_DESC">Sort: Title Z–A</option>
            </select>
          </div>
        )}

        {error && <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-semibold text-red-700 dark:border-red-300/20 dark:bg-red-950/40 dark:text-red-200">{error}</div>}
        {notice && <div className="rounded-xl border border-teal-200 bg-teal-50 p-3 text-sm font-semibold text-teal-900 dark:border-teal-300/20 dark:bg-teal-300/10 dark:text-teal-100">{notice}</div>}

        <section className="space-y-6">
          {items.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-12 text-center dark:border-white/15 dark:bg-slate-800">
              <FileArchive className="mx-auto h-10 w-10 text-teal-600/70 dark:text-teal-300/70" />
              <p className="mt-3 text-base font-bold text-slate-800 dark:text-white">No coding practicals yet</p>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                Click <strong>Create Practical</strong> to generate exercises with AI or upload a ZIP package.
              </p>
            </div>
          ) : filteredItems.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500 dark:border-white/15 dark:bg-slate-800 dark:text-slate-400">
              No coding practicals match your current search or filters.
            </div>
          ) : groupOrder !== "FLAT" ? (
            groupedSections.map((group) => (
              <div key={group.key} className="space-y-3">
                <div className="flex items-center gap-2 px-1">
                  <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-extrabold uppercase tracking-wider ${group.badge}`}>
                    {group.label} ({group.list.length})
                  </span>
                </div>
                <div className="space-y-4">
                  {group.list.map((item) => {
                    const exNum = fmtNum(item.exerciseNumber);
                    const isBusy = busyId === item.id;
                    return (
                      <div
                        key={item.id}
                        className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-slate-800"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-4">
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="rounded-full bg-slate-900 px-2.5 py-0.5 text-xs font-extrabold text-white dark:bg-teal-400 dark:text-slate-950">
                                Practical_{exNum}
                              </span>
                              <h2 className="text-lg font-black text-slate-900 dark:text-white">{item.title}</h2>
                              <span className="rounded-full bg-sky-100 px-2.5 py-0.5 text-[11px] font-bold text-sky-900 dark:bg-sky-400/20 dark:text-sky-200">
                                {exNum}{item.topicFolder}/ · {item.questionCount} q
                              </span>
                              <span
                                className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                                  item.status === "PUBLISHED"
                                    ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-400/20 dark:text-emerald-200"
                                    : "bg-amber-100 text-amber-800 dark:bg-amber-400/20 dark:text-amber-200"
                                }`}
                              >
                                {item.status === "PUBLISHED" ? "Published" : "Draft"}
                              </span>
                              <span
                                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                                  item.solutionsReleased
                                    ? "bg-indigo-100 text-indigo-800 dark:bg-indigo-400/20 dark:text-indigo-200"
                                    : "bg-slate-100 text-slate-600 dark:bg-white/10 dark:text-slate-300"
                                }`}
                              >
                                {item.solutionsReleased ? <LockOpen className="h-3 w-3" /> : <Lock className="h-3 w-3" />}
                                {item.solutionsReleased ? "Solutions Released" : "Solutions Locked"}
                              </span>
                            </div>
                            {item.summary && !item.summary.startsWith("Imported from ") && (
                              <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300">{item.summary}</p>
                            )}
                            <p className="mt-1.5 text-xs font-semibold text-slate-500 dark:text-slate-400">
                              Classrooms: {item.classrooms.length > 0 ? item.classrooms.map((c) => c.name).join(", ") : "None assigned"}
                              {item.hasPdf ? " · Attached README.pdf" : " · Auto-generated README.md"}
                            </p>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                void patchPractical(
                                  item.id,
                                  { status: item.status === "PUBLISHED" ? "DRAFT" : "PUBLISHED" },
                                  item.status === "PUBLISHED" ? "Set back to Draft." : "Published to assigned classrooms.",
                                )
                              }
                              className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-white/10 dark:text-slate-200 dark:hover:bg-white/5"
                            >
                              {item.status === "PUBLISHED" ? "Set Draft" : "Publish"}
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                void patchPractical(
                                  item.id,
                                  { solutionsReleased: !item.solutionsReleased },
                                  !item.solutionsReleased ? "Solutions released to students." : "Solutions locked.",
                                )
                              }
                              className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 px-3 py-1.5 text-xs font-bold text-indigo-800 hover:bg-indigo-50 disabled:opacity-50 dark:border-indigo-300/30 dark:text-indigo-200"
                            >
                              {item.solutionsReleased ? <Lock className="h-3.5 w-3.5" /> : <LockOpen className="h-3.5 w-3.5" />}
                              {item.solutionsReleased ? "Lock Solutions" : "Release Solutions"}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setAssignTarget(item);
                                setAssignIds(item.classrooms.map((c) => c.id));
                              }}
                              className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-white/10 dark:text-slate-200 dark:hover:bg-white/5"
                            >
                              Classrooms
                            </button>
                            <Link
                              href={`/tutor/practicals/${item.id}/edit`}
                              className="inline-flex items-center gap-1 rounded-lg border border-teal-200 px-3 py-1.5 text-xs font-bold text-teal-800 hover:bg-teal-50 dark:border-teal-300/30 dark:text-teal-200"
                            >
                              <Pencil className="h-3.5 w-3.5" /> Edit
                            </Link>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleDelete(item)}
                              className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2.5 py-1.5 text-xs font-bold text-red-700 hover:bg-red-50 disabled:opacity-50 dark:border-red-300/30 dark:text-red-300"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>

                        <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3 dark:border-white/10">
                          {(["exercises", "solutions", "both"] as const).map((mode) => {
                            const key = `${item.id}:${mode}`;
                            const loading = downloadKey === key;
                            const done = downloadedKey === key;
                            const label =
                              mode === "both" ? "Full Practical.zip" : mode === "exercises" ? "Exercises.zip" : "Solutions.zip";
                            return (
                              <button
                                key={mode}
                                type="button"
                                disabled={loading}
                                onClick={() => void handleDownload(item.id, mode)}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-teal-200 bg-teal-50/70 px-3 py-1.5 text-xs font-bold text-teal-800 hover:bg-teal-100 disabled:opacity-50 dark:border-teal-300/30 dark:bg-teal-400/10 dark:text-teal-200"
                              >
                                {loading ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : done ? (
                                  <Check className="h-3.5 w-3.5" />
                                ) : (
                                  <Download className="h-3.5 w-3.5" />
                                )}
                                {loading ? "Exporting…" : done ? "Downloaded" : label}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))
          ) : (
            filteredItems.map((item) => {
              const exNum = fmtNum(item.exerciseNumber);
              const isBusy = busyId === item.id;
              return (
                <div
                  key={item.id}
                  className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-slate-800"
                >
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-full bg-slate-900 px-2.5 py-0.5 text-xs font-extrabold text-white dark:bg-teal-400 dark:text-slate-950">
                          Practical_{exNum}
                        </span>
                        <h2 className="text-lg font-black text-slate-900 dark:text-white">{item.title}</h2>
                        <span className="rounded-full bg-sky-100 px-2.5 py-0.5 text-[11px] font-bold text-sky-900 dark:bg-sky-400/20 dark:text-sky-200">
                          {exNum}{item.topicFolder}/ · {item.questionCount} q
                        </span>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                            item.status === "PUBLISHED"
                              ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-400/20 dark:text-emerald-200"
                              : "bg-amber-100 text-amber-800 dark:bg-amber-400/20 dark:text-amber-200"
                          }`}
                        >
                          {item.status === "PUBLISHED" ? "Published" : "Draft"}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                            item.solutionsReleased
                              ? "bg-indigo-100 text-indigo-800 dark:bg-indigo-400/20 dark:text-indigo-200"
                              : "bg-slate-100 text-slate-600 dark:bg-white/10 dark:text-slate-300"
                          }`}
                        >
                          {item.solutionsReleased ? <LockOpen className="h-3 w-3" /> : <Lock className="h-3 w-3" />}
                          {item.solutionsReleased ? "Solutions Released" : "Solutions Locked"}
                        </span>
                      </div>
                      {item.summary && !item.summary.startsWith("Imported from ") && (
                        <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300">{item.summary}</p>
                      )}
                      <p className="mt-1.5 text-xs font-semibold text-slate-500 dark:text-slate-400">
                        Classrooms: {item.classrooms.length > 0 ? item.classrooms.map((c) => c.name).join(", ") : "None assigned"}
                        {item.hasPdf ? " · Attached README.pdf" : " · Auto-generated README.md"}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          void patchPractical(
                            item.id,
                            { status: item.status === "PUBLISHED" ? "DRAFT" : "PUBLISHED" },
                            item.status === "PUBLISHED" ? "Set back to Draft." : "Published to assigned classrooms.",
                          )
                        }
                        className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-white/10 dark:text-slate-200 dark:hover:bg-white/5"
                      >
                        {item.status === "PUBLISHED" ? "Set Draft" : "Publish"}
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          void patchPractical(
                            item.id,
                            { solutionsReleased: !item.solutionsReleased },
                            !item.solutionsReleased ? "Solutions released to students." : "Solutions locked.",
                          )
                        }
                        className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 px-3 py-1.5 text-xs font-bold text-indigo-800 hover:bg-indigo-50 disabled:opacity-50 dark:border-indigo-300/30 dark:text-indigo-200"
                      >
                        {item.solutionsReleased ? <Lock className="h-3.5 w-3.5" /> : <LockOpen className="h-3.5 w-3.5" />}
                        {item.solutionsReleased ? "Lock Solutions" : "Release Solutions"}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setAssignTarget(item);
                          setAssignIds(item.classrooms.map((c) => c.id));
                        }}
                        className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-white/10 dark:text-slate-200 dark:hover:bg-white/5"
                      >
                        Classrooms
                      </button>
                      <Link
                        href={`/tutor/practicals/${item.id}/edit`}
                        className="inline-flex items-center gap-1 rounded-lg border border-teal-200 px-3 py-1.5 text-xs font-bold text-teal-800 hover:bg-teal-50 dark:border-teal-300/30 dark:text-teal-200"
                      >
                        <Pencil className="h-3.5 w-3.5" /> Edit
                      </Link>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleDelete(item)}
                        className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2.5 py-1.5 text-xs font-bold text-red-700 hover:bg-red-50 disabled:opacity-50 dark:border-red-300/30 dark:text-red-300"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3 dark:border-white/10">
                    {(["exercises", "solutions", "both"] as const).map((mode) => {
                      const key = `${item.id}:${mode}`;
                      const loading = downloadKey === key;
                      const done = downloadedKey === key;
                      const label =
                        mode === "both" ? "Full Practical.zip" : mode === "exercises" ? "Exercises.zip" : "Solutions.zip";
                      return (
                        <button
                          key={mode}
                          type="button"
                          disabled={loading}
                          onClick={() => void handleDownload(item.id, mode)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-teal-200 bg-teal-50/70 px-3 py-1.5 text-xs font-bold text-teal-800 hover:bg-teal-100 disabled:opacity-50 dark:border-teal-300/30 dark:bg-teal-400/10 dark:text-teal-200"
                        >
                          {loading ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : done ? (
                            <Check className="h-3.5 w-3.5" />
                          ) : (
                            <Download className="h-3.5 w-3.5" />
                          )}
                          {loading ? "Exporting…" : done ? "Downloaded" : label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })
          )}
        </section>
      </div>

      {/* Upload ZIP Modal */}
      {uploadOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-white/10 dark:bg-slate-900">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-black text-slate-900 dark:text-white">Upload Practical ZIP</h2>
              <button type="button" onClick={() => setUploadOpen(false)} className="rounded-lg p-1 text-slate-500 hover:bg-slate-100 dark:hover:bg-white/10">
                <X className="h-5 w-5" />
              </button>
            </div>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Supports full <code className="rounded bg-slate-100 px-1 dark:bg-white/10">Practical_NN/</code> (Exercises + Solutions) or a single topic folder like <code className="rounded bg-slate-100 px-1 dark:bg-white/10">1BinarySearch/</code>.
            </p>
            <form onSubmit={handleUploadZip} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-200">ZIP File</label>
                <input
                  type="file"
                  accept=".zip"
                  required
                  onChange={(e) => setUploadFile(e.target.files?.[0] ?? null)}
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs dark:border-white/15 dark:bg-slate-800 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-200">Title override (optional)</label>
                <input
                  value={uploadTitle}
                  onChange={(e) => setUploadTitle(e.target.value)}
                  placeholder="e.g. Binary Search"
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-white/15 dark:bg-slate-800 dark:text-white"
                />
              </div>
              {classrooms.length > 0 && (
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-200">
                    Assign to classrooms{uploadClassroomIds.length > 0 ? ` · ${uploadClassroomIds.length} selected` : ""}
                  </label>
                  <div className="mt-1.5 max-h-40 space-y-1 overflow-y-auto rounded-xl border border-slate-300 bg-slate-50/70 p-2.5 dark:border-white/15 dark:bg-slate-800/60">
                    {classrooms.map((c) => {
                      const active = uploadClassroomIds.includes(c.id);
                      return (
                        <label
                          key={c.id}
                          className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-xs font-semibold text-slate-800 transition hover:bg-white dark:text-slate-200 dark:hover:bg-white/5"
                        >
                          <input
                            type="checkbox"
                            checked={active}
                            onChange={() =>
                              setUploadClassroomIds((curr) =>
                                active ? curr.filter((x) => x !== c.id) : [...curr, c.id],
                              )
                            }
                            className="h-4 w-4 shrink-0 rounded accent-teal-700"
                          />
                          <span className="min-w-0 flex-1">{c.name}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setUploadOpen(false)} className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-bold text-slate-700 dark:border-white/15 dark:text-slate-200">
                  Cancel
                </button>
                <button type="submit" disabled={uploading} className="inline-flex items-center gap-2 rounded-xl bg-teal-700 px-4 py-2 text-xs font-bold text-white hover:bg-teal-800 disabled:opacity-50">
                  {uploading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  {uploading ? "Importing…" : "Import ZIP"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* AI Generate Modal */}
      {aiOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-white/10 dark:bg-slate-900">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-black text-slate-900 dark:text-white">Generate Coding Practical with AI</h2>
              <button type="button" onClick={() => setAiOpen(false)} className="rounded-lg p-1 text-slate-500 hover:bg-slate-100 dark:hover:bg-white/10">
                <X className="h-5 w-5" />
              </button>
            </div>

            {!aiDraft ? (
              <form onSubmit={handleGenerateAi} className="mt-4 space-y-4">
                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-200">Topic</label>
                    <input
                      required
                      value={aiTopic}
                      onChange={(e) => setAiTopic(e.target.value)}
                      placeholder="e.g. Hash Tables, Dynamic Programming"
                      className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-white/15 dark:bg-slate-800 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-200">Questions (1–5)</label>
                    <input
                      type="number"
                      min={1}
                      max={5}
                      value={aiCount}
                      onChange={(e) => setAiCount(Number(e.target.value))}
                      className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-white/15 dark:bg-slate-800 dark:text-white"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-200">Difficulty</label>
                  <select
                    value={aiDifficulty}
                    onChange={(e) => setAiDifficulty(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-white/15 dark:bg-slate-800 dark:text-white"
                  >
                    <option value="Beginner">Beginner</option>
                    <option value="Intermediate">Intermediate</option>
                    <option value="Advanced">Advanced</option>
                  </select>
                </div>
                {lessons.length > 0 && (() => {
                  const byTitle = (a: LessonOption, b: LessonOption) =>
                    a.title.localeCompare(b.title, undefined, { numeric: true, sensitivity: "base" });
                  const publishedLessons = lessons.filter((l) => l.isPublished).sort(byTitle);
                  const draftLessons = lessons.filter((l) => !l.isPublished).sort(byTitle);
                  const groups = [
                    { key: "PUBLISHED", label: "Published", items: publishedLessons, badge: "bg-emerald-100 text-emerald-800 dark:bg-emerald-400/20 dark:text-emerald-200" },
                    { key: "DRAFT", label: "Draft", items: draftLessons, badge: "bg-amber-100 text-amber-800 dark:bg-amber-400/20 dark:text-amber-200" },
                  ].filter((g) => g.items.length > 0);
                  return (
                    <div>
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-200">
                        Reference lessons (optional){aiLessonIds.length > 0 ? ` · ${aiLessonIds.length} selected` : ""}
                      </label>
                      <div className="mt-1.5 max-h-48 space-y-3 overflow-y-auto rounded-xl border border-slate-300 bg-slate-50/70 p-3 dark:border-white/15 dark:bg-slate-800/60">
                        {groups.map((group) => (
                          <div key={group.key} className="space-y-1.5">
                            <span className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider ${group.badge}`}>
                              {group.label} ({group.items.length})
                            </span>
                            <div className="space-y-1">
                              {group.items.map((l) => {
                                const active = aiLessonIds.includes(l.id);
                                return (
                                  <label
                                    key={l.id}
                                    className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-xs font-semibold text-slate-800 transition hover:bg-white dark:text-slate-200 dark:hover:bg-white/5"
                                  >
                                    <input
                                      type="checkbox"
                                      checked={active}
                                      onChange={() =>
                                        setAiLessonIds((curr) =>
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
                  );
                })()}
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-200">Additional instructions (optional)</label>
                  <textarea
                    rows={3}
                    value={aiInstructions}
                    onChange={(e) => setAiInstructions(e.target.value)}
                    placeholder="e.g. Include edge cases for empty arrays, negative numbers, and large inputs."
                    className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm dark:border-white/15 dark:bg-slate-800 dark:text-white"
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <button type="button" onClick={() => setAiOpen(false)} className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-bold text-slate-700 dark:border-white/15 dark:text-slate-200">
                    Cancel
                  </button>
                  <button type="submit" disabled={aiGenerating} className="inline-flex items-center gap-2 rounded-xl bg-teal-700 px-4 py-2 text-xs font-bold text-white hover:bg-teal-800 disabled:opacity-50">
                    {aiGenerating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
                    {aiGenerating ? "Generating…" : "Generate Practical"}
                  </button>
                </div>
              </form>
            ) : (
              <div className="mt-4 space-y-4">
                <div className="rounded-2xl border border-teal-200 bg-teal-50/70 p-4 dark:border-teal-300/20 dark:bg-teal-400/10">
                  <p className="text-sm font-black text-teal-900 dark:text-teal-200">{aiDraft.title}</p>
                  <p className="text-xs text-teal-800/80 dark:text-teal-200/80">Folder: {aiDraft.topicFolder}/ · {aiDraft.questions.length} questions generated</p>
                  <p className="mt-1 text-xs text-slate-700 dark:text-slate-300">{aiDraft.summary}</p>
                </div>
                <div className="space-y-2">
                  {aiDraft.questions.map((q) => (
                    <div key={q.orderIndex} className="rounded-xl border border-slate-200 p-3 dark:border-white/10">
                      <p className="text-sm font-bold text-slate-900 dark:text-white">q{q.orderIndex}: {q.title}</p>
                      <p className="mt-1 line-clamp-2 text-xs text-slate-600 dark:text-slate-300">{q.prompt}</p>
                    </div>
                  ))}
                </div>
                {classrooms.length > 0 && (
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-200">Assign to classrooms</label>
                    <div className="mt-1.5 flex flex-wrap gap-2">
                      {classrooms.map((c) => {
                        const active = aiClassroomIds.includes(c.id);
                        return (
                          <button
                            key={c.id}
                            type="button"
                            onClick={() =>
                              setAiClassroomIds((curr) => (active ? curr.filter((x) => x !== c.id) : [...curr, c.id]))
                            }
                            className={`rounded-lg border px-2.5 py-1 text-xs font-bold ${
                              active
                                ? "border-teal-600 bg-teal-600 text-white"
                                : "border-slate-300 text-slate-700 dark:border-white/15 dark:text-slate-200"
                            }`}
                          >
                            {c.name}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
                <div className="flex justify-end gap-2">
                  <button type="button" onClick={() => setAiDraft(null)} className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-bold text-slate-700 dark:border-white/15 dark:text-slate-200">
                    Regenerate
                  </button>
                  <button type="button" disabled={aiSaving} onClick={() => void handleSaveAiDraft()} className="inline-flex items-center gap-2 rounded-xl bg-teal-700 px-4 py-2 text-xs font-bold text-white hover:bg-teal-800 disabled:opacity-50">
                    {aiSaving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    {aiSaving ? "Saving…" : "Save Draft Practical"}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Assign Classrooms Modal */}
      {assignTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-white/10 dark:bg-slate-900">
            <h2 className="text-lg font-black text-slate-900 dark:text-white">Assign Classrooms</h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Practical_{fmtNum(assignTarget.exerciseNumber)} · {assignTarget.title}
            </p>
            <div className="mt-4 space-y-2">
              {classrooms.length === 0 ? (
                <p className="text-xs text-slate-500">No classrooms created yet.</p>
              ) : (
                classrooms.map((c) => {
                  const checked = assignIds.includes(c.id);
                  return (
                    <label key={c.id} className="flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 p-2.5 text-sm font-semibold dark:border-white/10">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setAssignIds((curr) => (checked ? curr.filter((x) => x !== c.id) : [...curr, c.id]))
                        }
                        className="h-4 w-4 accent-teal-700"
                      />
                      <span>{c.name}</span>
                    </label>
                  );
                })
              )}
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" onClick={() => setAssignTarget(null)} className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-bold text-slate-700 dark:border-white/15 dark:text-slate-200">
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  const target = assignTarget;
                  setAssignTarget(null);
                  await patchPractical(target.id, { classroomIds: assignIds }, "Updated classroom assignments.");
                }}
                className="rounded-xl bg-teal-700 px-4 py-2 text-xs font-bold text-white hover:bg-teal-800"
              >
                Save
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
