"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, BookOpen, Download, Eye, LayoutGrid, Loader2, Pencil, Plus, Search, Sparkles, Trash2, Upload, X } from "lucide-react";
import ThemeToggle from "@/components/ThemeToggle";
import ImportLessonsModal from "@/components/tutor/ImportLessonsModal";
import { coverColorHex, parseCoverPreset } from "@/lib/lesson-cover";
import { colorHex } from "@/lib/presentation";

export type TutorManagedLesson = {
  id: string;
  urlKey: string;
  title: string;
  summary: string;
  description: string;
  content: string;
  difficulty: string;
  isPublished: boolean;
  categoryId: string;
  categoryName: string;
  categoryColor?: string | null;
  coverImageUrl?: string | null;
  classrooms: { id: string; name: string }[];
  updatedAt: string;
};

type ClassroomOption = { id: string; name: string; subject: string };
type CategoryOption = { id: string; name: string };

type Props = {
  initialLessons: TutorManagedLesson[];
  classrooms: ClassroomOption[];
  categories: CategoryOption[];
};

type LessonForm = {
  title: string;
  subject: string;
  summary: string;
  content: string;
  difficulty: string;
  isPublished: boolean;
  classroomIds: string[];
};

const emptyForm: LessonForm = {
  title: "",
  subject: "",
  summary: "",
  content: "",
  difficulty: "beginner",
  isPublished: false,
  classroomIds: [],
};

export default function TutorLessonsContentManager({
  initialLessons,
  classrooms,
  categories,
}: Props) {
  const [lessons, setLessons] = useState<TutorManagedLesson[]>(initialLessons);

  useEffect(() => {
    setLessons(initialLessons);
  }, [initialLessons]);
  const [tab, setTab] = useState<"lessons" | "categories">("lessons");

  // Search & filters (ported from Admin Content Management)
  const [searchQuery, setSearchQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "PUBLISHED" | "DRAFT">("ALL");
  const [classroomFilter, setClassroomFilter] = useState("ALL");
  const [sortBy, setSortBy] = useState<"STATUS_TITLE_ASC" | "STATUS_TITLE_DESC" | "DRAFT_FIRST_ASC" | "TITLE_ASC" | "TITLE_DESC" | "NEWEST">("STATUS_TITLE_ASC");

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<TutorManagedLesson | null>(null);
  const [form, setForm] = useState<LessonForm>(emptyForm);
  const [busy, setBusy] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [exporting, setExporting] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [importedRef, setImportedRef] = useState(false);
  const [bulkClassroomId, setBulkClassroomId] = useState("");
  const [bulkBusy, setBulkBusy] = useState(false);

  async function bulkAssign(action: "assign" | "unassign") {
    const classroom = classrooms.find((c) => c.id === bulkClassroomId);
    if (!classroom || selectedIds.length === 0) return;
    const verb = action === "assign" ? "Assign" : "Remove";
    const prep = action === "assign" ? "to" : "from";
    if (!window.confirm(`${verb} ${selectedIds.length} selected lesson${selectedIds.length === 1 ? "" : "s"} ${prep} "${classroom.name}"?`)) return;
    setBulkBusy(true);
    setError("");
    setNotice("");
    try {
      const res = await fetch("/api/tutor/lessons/bulk-assign", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: selectedIds, classroomId: classroom.id, action }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not update lesson assignments.");
      const affected = new Set<string>(data.lessonIds ?? []);
      setLessons((curr) =>
        curr.map((l) => {
          if (!affected.has(l.id)) return l;
          const has = l.classrooms.some((c) => c.id === classroom.id);
          if (action === "assign") {
            return has ? l : { ...l, classrooms: [...l.classrooms, { id: classroom.id, name: classroom.name }] };
          }
          return { ...l, classrooms: l.classrooms.filter((c) => c.id !== classroom.id) };
        }),
      );
      setNotice(
        action === "assign"
          ? `Assigned ${data.affected} lesson${data.affected === 1 ? "" : "s"} to "${classroom.name}"${data.alreadyAssigned ? ` (${data.alreadyAssigned} already assigned)` : ""}.`
          : `Removed ${data.affected} lesson${data.affected === 1 ? "" : "s"} from "${classroom.name}".`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update lesson assignments.");
    } finally {
      setBulkBusy(false);
    }
  }

  async function exportLessons(ids: string[]) {
    if (ids.length === 0) return;
    setExporting(true);
    setError("");
    setNotice("");
    try {
      const res = await fetch("/api/tutor/lessons/export", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || "Could not export lessons.");
      }
      const blob = await res.blob();
      const disposition = res.headers.get("Content-Disposition") || "";
      const match = disposition.match(/filename="([^"]+)"/);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = match?.[1] || "studylea-lessons.json";
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setNotice(`Exported ${ids.length} lesson${ids.length === 1 ? "" : "s"}. Use Import lessons to load the file in another classroom or environment.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not export lessons.");
    } finally {
      setExporting(false);
    }
  }

  function exportSelected() {
    return exportLessons(selectedIds);
  }

  function exportAll() {
    return exportLessons(lessons.map((l) => l.id));
  }

  function toggleSelect(id: string) {
    setSelectedIds((curr) => (curr.includes(id) ? curr.filter((x) => x !== id) : [...curr, id]));
  }

  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const categoryOptions = useMemo(() => {
    const names = new Set<string>([
      ...categories.map((c) => c.name),
      ...lessons.map((l) => l.categoryName),
    ]);
    return Array.from(names).filter(Boolean).sort((a, b) => a.localeCompare(b));
  }, [categories, lessons]);

  const filteredLessons = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = lessons.filter((lesson) => {
      if (categoryFilter !== "ALL" && lesson.categoryName.toLowerCase() !== categoryFilter.toLowerCase()) return false;
      if (statusFilter === "PUBLISHED" && !lesson.isPublished) return false;
      if (statusFilter === "DRAFT" && lesson.isPublished) return false;
      if (classroomFilter === "UNASSIGNED" && lesson.classrooms.length > 0) return false;
      if (classroomFilter !== "ALL" && classroomFilter !== "UNASSIGNED") {
        if (!lesson.classrooms.some((c) => c.id === classroomFilter)) return false;
      }
      if (q) {
        const hay = `${lesson.title} ${lesson.summary} ${lesson.categoryName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const byTitleAsc = (a: TutorManagedLesson, b: TutorManagedLesson) =>
      a.title.localeCompare(b.title, undefined, { numeric: true, sensitivity: "base" });
    const byTitleDesc = (a: TutorManagedLesson, b: TutorManagedLesson) => byTitleAsc(b, a);

    if (sortBy === "TITLE_ASC") return [...list].sort(byTitleAsc);
    if (sortBy === "TITLE_DESC") return [...list].sort(byTitleDesc);
    if (sortBy === "STATUS_TITLE_ASC") {
      return [...list].sort((a, b) => {
        if (a.isPublished !== b.isPublished) return a.isPublished ? -1 : 1;
        return byTitleAsc(a, b);
      });
    }
    if (sortBy === "STATUS_TITLE_DESC") {
      return [...list].sort((a, b) => {
        if (a.isPublished !== b.isPublished) return a.isPublished ? -1 : 1;
        return byTitleDesc(a, b);
      });
    }
    if (sortBy === "DRAFT_FIRST_ASC") {
      return [...list].sort((a, b) => {
        if (a.isPublished !== b.isPublished) return a.isPublished ? 1 : -1;
        return byTitleAsc(a, b);
      });
    }
    return list;
  }, [lessons, searchQuery, categoryFilter, statusFilter, classroomFilter, sortBy]);

  const isGroupedByStatus =
    sortBy === "STATUS_TITLE_ASC" || sortBy === "STATUS_TITLE_DESC" || sortBy === "DRAFT_FIRST_ASC";

  const groupedLessonSections = useMemo(() => {
    if (!isGroupedByStatus) return [];
    const published = filteredLessons.filter((l) => l.isPublished);
    const drafts = filteredLessons.filter((l) => !l.isPublished);
    const ordered =
      sortBy === "DRAFT_FIRST_ASC"
        ? [
            { key: "DRAFT", label: "Draft", items: drafts },
            { key: "PUBLISHED", label: "Published", items: published },
          ]
        : [
            { key: "PUBLISHED", label: "Published", items: published },
            { key: "DRAFT", label: "Draft", items: drafts },
          ];
    return ordered.filter((g) => g.items.length > 0);
  }, [filteredLessons, isGroupedByStatus, sortBy]);

  const categorySummary = useMemo(() => {
    const map = new Map<string, { name: string; total: number; published: number }>();
    for (const l of lessons) {
      const entry = map.get(l.categoryName) ?? { name: l.categoryName, total: 0, published: 0 };
      entry.total += 1;
      if (l.isPublished) entry.published += 1;
      map.set(l.categoryName, entry);
    }
    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
  }, [lessons]);

  const publishedCount = lessons.filter((l) => l.isPublished).length;
  const draftCount = lessons.length - publishedCount;

  function openCreate() {
    setEditing(null);
    setForm(emptyForm);
    setError("");
    setModalOpen(true);
  }

  function openEdit(lesson: TutorManagedLesson) {
    setEditing(lesson);
    setForm({
      title: lesson.title,
      subject: lesson.categoryName,
      summary: lesson.summary || lesson.description || "",
      content: lesson.content,
      difficulty: lesson.difficulty || "beginner",
      isPublished: lesson.isPublished,
      classroomIds: lesson.classrooms.map((c) => c.id),
    });
    setError("");
    setModalOpen(true);
  }

  async function saveLesson(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const url = editing ? `/api/tutor/lessons/${editing.id}` : "/api/tutor/lessons";
      const response = await fetch(url, {
        method: editing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not save lesson.");

      const saved = data.lesson as TutorManagedLesson;
      if (editing) {
        setLessons((curr) => curr.map((item) => (item.id === editing.id ? saved : item)));
        setNotice(`Updated "${saved.title}".`);
      } else {
        setLessons((curr) => [saved, ...curr]);
        setNotice(`Created "${saved.title}".`);
      }
      setModalOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save lesson.");
    } finally {
      setBusy(false);
    }
  }

  async function togglePublished(lesson: TutorManagedLesson) {
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`/api/tutor/lessons/${lesson.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isPublished: !lesson.isPublished }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not update status.");
      setLessons((curr) => curr.map((item) => (item.id === lesson.id ? data.lesson : item)));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update status.");
    } finally {
      setBusy(false);
    }
  }

  async function deleteLesson(lesson: TutorManagedLesson) {
    if (!window.confirm(`Delete "${lesson.title}"? This removes it from all assigned classrooms.`)) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`/api/tutor/lessons/${lesson.id}`, { method: "DELETE" });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Could not delete lesson.");
      setLessons((curr) => curr.filter((item) => item.id !== lesson.id));
      setNotice(`Deleted "${lesson.title}".`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete lesson.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="min-h-screen bg-[#f5f7f2] dark:bg-[#101a1a]">
      <header className="sticky top-0 z-20 border-b border-gray-200 bg-white/85 backdrop-blur-xl dark:border-white/10 dark:bg-[#172625]/90">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
          <Link href="/dashboard" className="inline-flex items-center gap-2 text-sm font-semibold text-gray-600 hover:text-teal-700 dark:text-slate-300 dark:hover:text-teal-300">
            <ArrowLeft className="h-4 w-4" /> Dashboard
          </Link>
          <span className="font-bold text-gray-900 dark:text-white">Lesson Management</span>
          <ThemeToggle />
        </div>
      </header>

      <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
        <section className="rounded-3xl border border-emerald-400 bg-gradient-to-br from-emerald-100 via-white to-cyan-100 p-6 dark:border-emerald-300/15 dark:from-[#153d37] dark:via-slate-800 dark:to-[#153444]">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-sm font-extrabold uppercase tracking-[.16em] text-emerald-900 dark:text-emerald-300">Tutor space</p>
              <h1 className="mt-1 text-3xl font-black tracking-tight text-gray-900 dark:text-white">
                Lesson Management
              </h1>
              <p className="mt-2 max-w-2xl text-sm text-gray-700 dark:text-slate-300">
                Manage your published and draft lessons, edit content, filter by category or classroom, and assign lessons to classrooms.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link
                href="/tutor/lessons"
                className="inline-flex items-center gap-2 rounded-xl border border-teal-700 bg-white px-4 py-2.5 text-sm font-bold text-teal-800 hover:bg-teal-50 dark:border-teal-300/40 dark:bg-slate-800 dark:text-teal-200"
              >
                <Sparkles className="h-4 w-4" /> Lesson Generation with AI
              </Link>
              <button
                type="button"
                onClick={() => setImportOpen(true)}
                className="inline-flex items-center gap-2 rounded-xl border border-teal-700 bg-white px-4 py-2.5 text-sm font-bold text-teal-800 hover:bg-teal-50 dark:border-teal-300/40 dark:bg-slate-800 dark:text-teal-200"
              >
                <Upload className="h-4 w-4" /> Import lessons
              </button>
              <Link
                href="/tutor/lessons/new"
                className="inline-flex items-center gap-2 rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-bold text-white hover:bg-teal-800"
              >
                <Plus className="h-4 w-4" /> New Lesson
              </Link>
            </div>
          </div>

          <div className="mt-5 grid gap-3 sm:grid-cols-3">
            <div className="rounded-2xl border border-slate-200 bg-white/80 p-3.5 dark:border-white/10 dark:bg-slate-900/60">
              <p className="text-xs font-bold text-slate-500 dark:text-slate-400">Total Lessons</p>
              <p className="mt-0.5 text-2xl font-black text-navy dark:text-white">{lessons.length}</p>
            </div>
            <div className="rounded-2xl border border-emerald-200 bg-white/80 p-3.5 dark:border-white/10 dark:bg-slate-900/60">
              <p className="text-xs font-bold text-emerald-700 dark:text-emerald-300">Published</p>
              <p className="mt-0.5 text-2xl font-black text-emerald-800 dark:text-emerald-200">{publishedCount}</p>
            </div>
            <div className="rounded-2xl border border-amber-200 bg-white/80 p-3.5 dark:border-white/10 dark:bg-slate-900/60">
              <p className="text-xs font-bold text-amber-700 dark:text-amber-300">Draft</p>
              <p className="mt-0.5 text-2xl font-black text-amber-800 dark:text-amber-200">{draftCount}</p>
            </div>
          </div>
        </section>

        {error && <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-semibold text-red-700 dark:border-red-300/20 dark:bg-red-950/40 dark:text-red-200">{error}</div>}
        {notice && <div className="rounded-xl border border-teal-200 bg-teal-50 p-3 text-sm font-semibold text-teal-900 dark:border-teal-300/20 dark:bg-teal-300/10 dark:text-teal-100">{notice}</div>}

        {tab === "categories" ? (
          <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm dark:border-white/10 dark:bg-slate-800">
            <h2 className="mb-4 text-lg font-black text-navy dark:text-white">Lesson Categories / Subjects</h2>
            {categorySummary.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-slate-400">No categories yet.</p>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {categorySummary.map((cat) => (
                  <button
                    key={cat.name}
                    type="button"
                    onClick={() => {
                      setCategoryFilter(cat.name);
                      setTab("lessons");
                    }}
                    className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 text-left transition hover:border-teal-400 dark:border-white/10 dark:bg-white/[0.03]"
                  >
                    <p className="text-sm font-black text-navy dark:text-white">{cat.name}</p>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      {cat.total} {cat.total === 1 ? "lesson" : "lessons"} ({cat.published} published)
                    </p>
                  </button>
                ))}
              </div>
            )}
          </section>
        ) : (
          <section className="space-y-4 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm dark:border-white/10 dark:bg-slate-800">
            {/* Search & Filter bar */}
            <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
              <label className="relative flex items-center">
                <Search className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-slate-400" />
                <input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search lessons…"
                  className="w-full rounded-xl border border-slate-300 bg-white py-2 pl-8 pr-3 text-xs text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white"
                />
              </label>
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold dark:border-white/10 dark:bg-slate-900 dark:text-white"
              >
                <option value="ALL">All categories</option>
                {categoryOptions.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as "ALL" | "PUBLISHED" | "DRAFT")}
                className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold dark:border-white/10 dark:bg-slate-900 dark:text-white"
              >
                <option value="ALL">All statuses</option>
                <option value="PUBLISHED">Published</option>
                <option value="DRAFT">Draft</option>
              </select>
              <select
                value={classroomFilter}
                onChange={(e) => setClassroomFilter(e.target.value)}
                className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold dark:border-white/10 dark:bg-slate-900 dark:text-white"
              >
                <option value="ALL">All classrooms</option>
                <option value="UNASSIGNED">Unassigned only</option>
                {classrooms.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
                aria-label="Sort lessons"
                className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold dark:border-white/10 dark:bg-slate-900 dark:text-white"
              >
                <option value="STATUS_TITLE_ASC">Published → Draft (A–Z)</option>
                <option value="STATUS_TITLE_DESC">Published → Draft (Z–A)</option>
                <option value="DRAFT_FIRST_ASC">Draft → Published (A–Z)</option>
                <option value="TITLE_ASC">Title (A–Z)</option>
                <option value="TITLE_DESC">Title (Z–A)</option>
                <option value="NEWEST">Newest first</option>
              </select>
            </div>

            {filteredLessons.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50/70 px-4 py-2.5 dark:border-white/10 dark:bg-white/[0.03]">
                <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-200">
                  <input
                    type="checkbox"
                    checked={filteredLessons.length > 0 && filteredLessons.every((l) => selectedIds.includes(l.id))}
                    onChange={() => {
                      const visible = filteredLessons.map((l) => l.id);
                      const allSelected = visible.every((id) => selectedIds.includes(id));
                      setSelectedIds((curr) =>
                        allSelected ? curr.filter((id) => !visible.includes(id)) : Array.from(new Set([...curr, ...visible])),
                      );
                    }}
                    className="h-4 w-4 rounded accent-teal-700"
                  />
                  Select all shown
                </label>
                <div className="flex items-center gap-3">
                  {selectedIds.length > 0 && (
                    <button type="button" onClick={() => setSelectedIds([])} className="text-xs font-bold text-slate-600 hover:underline dark:text-slate-300">
                      Clear ({selectedIds.length})
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={exporting || lessons.length === 0}
                    onClick={() => void exportAll()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-teal-700 bg-white px-3 py-1.5 text-xs font-bold text-teal-800 hover:bg-teal-50 disabled:opacity-40 dark:border-teal-300/40 dark:bg-slate-800 dark:text-teal-200"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Export all ({lessons.length})
                  </button>
                  <button
                    type="button"
                    disabled={selectedIds.length === 0 || exporting}
                    onClick={() => void exportSelected()}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-teal-800 disabled:opacity-40"
                  >
                    {exporting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
                    Export selected ({selectedIds.length})
                  </button>
                </div>
              </div>
            )}

            {selectedIds.length > 0 && classrooms.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-sky-200 bg-sky-50/70 px-4 py-2.5 dark:border-sky-300/20 dark:bg-sky-300/5">
                <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                  {selectedIds.length} selected — classroom:
                </span>
                <select
                  value={bulkClassroomId}
                  onChange={(e) => setBulkClassroomId(e.target.value)}
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white"
                >
                  <option value="">Choose classroom…</option>
                  {classrooms.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
                <button
                  type="button"
                  disabled={!bulkClassroomId || bulkBusy}
                  onClick={() => void bulkAssign("assign")}
                  className="rounded-lg bg-sky-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-sky-800 disabled:opacity-40"
                >
                  {bulkBusy ? "Working…" : "Assign"}
                </button>
                <button
                  type="button"
                  disabled={!bulkClassroomId || bulkBusy}
                  onClick={() => void bulkAssign("unassign")}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-40 dark:border-white/15 dark:bg-slate-800 dark:text-slate-200"
                >
                  Remove from classroom
                </button>
              </div>
            )}

            {filteredLessons.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500 dark:border-white/10 dark:text-slate-400">
                {lessons.length === 0
                  ? "No lessons created yet. Click New lesson or Lesson Generation with AI."
                  : "No lessons match the current filters."}
              </p>
            ) : isGroupedByStatus ? (
              <div className="space-y-5">
                {groupedLessonSections.map((group) => (
                  <div key={group.key} className="space-y-2">
                    <div className="flex items-center gap-2 px-1">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-extrabold uppercase tracking-wider ${
                          group.key === "PUBLISHED"
                            ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-400/20 dark:text-emerald-200"
                            : "bg-amber-100 text-amber-800 dark:bg-amber-400/20 dark:text-amber-200"
                        }`}
                      >
                        {group.label} ({group.items.length})
                      </span>
                    </div>
                    <div className="divide-y divide-slate-200 overflow-hidden rounded-2xl border border-slate-200 dark:divide-white/10 dark:border-white/10">
                      {group.items.map((lesson) => {
                        const coverPreset = parseCoverPreset(lesson.coverImageUrl);
                        const lessonColor =
                          coverPreset && coverPreset.color !== "auto"
                            ? coverColorHex(coverPreset.color)
                            : colorHex(lesson.categoryColor);
                        return (
                          <div
                            key={lesson.id}
                            className="flex flex-wrap items-start justify-between gap-4 p-4 transition-colors"
                            style={{
                              background: `linear-gradient(90deg, ${lessonColor}20 0%, ${lessonColor}08 55%, transparent 100%)`,
                              boxShadow: `inset 4px 0 0 ${lessonColor}`,
                            }}
                          >
                            <input
                              type="checkbox"
                              aria-label={`Select ${lesson.title} for export`}
                              checked={selectedIds.includes(lesson.id)}
                              onChange={() => toggleSelect(lesson.id)}
                              className="mt-1 h-4 w-4 shrink-0 rounded accent-teal-700"
                            />
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <h3 className="text-base font-extrabold text-navy dark:text-white">{lesson.title}</h3>
                                <span
                                  className="rounded-full px-2.5 py-0.5 text-[11px] font-bold text-white shadow-sm"
                                  style={{ backgroundColor: lessonColor }}
                                >
                                  {lesson.categoryName}
                                </span>
                                <span
                                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                                    lesson.isPublished
                                      ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-400/20 dark:text-emerald-200"
                                      : "bg-amber-100 text-amber-800 dark:bg-amber-400/20 dark:text-amber-200"
                                  }`}
                                >
                                  {lesson.isPublished ? "Published" : "Draft"}
                                </span>
                              </div>
                              {lesson.summary && (
                                <p className="mt-1 line-clamp-2 text-xs text-slate-600 dark:text-slate-300">{lesson.summary}</p>
                              )}
                              <p className="mt-1.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                                Classrooms: {lesson.classrooms.length > 0 ? lesson.classrooms.map((c) => c.name).join(", ") : "None assigned"}
                              </p>
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <Link
                                href={`/tutor/lessons/${lesson.id}/preview`}
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-white/10 dark:text-slate-200"
                              >
                                <Eye className="h-3.5 w-3.5" /> Preview
                              </Link>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void togglePublished(lesson)}
                                className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-white/10 dark:text-slate-200"
                              >
                                {lesson.isPublished ? "Set Draft" : "Publish"}
                              </button>
                              <Link
                                href={`/tutor/lessons/${lesson.id}/edit`}
                                className="inline-flex items-center gap-1 rounded-lg border border-teal-200 px-2.5 py-1.5 text-xs font-bold text-teal-800 hover:bg-teal-50 dark:border-teal-300/30 dark:text-teal-200"
                              >
                                <Pencil className="h-3.5 w-3.5" /> Edit
                              </Link>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void deleteLesson(lesson)}
                                className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2.5 py-1.5 text-xs font-bold text-red-700 hover:bg-red-50 disabled:opacity-50 dark:border-red-300/30 dark:text-red-300"
                              >
                                <Trash2 className="h-3.5 w-3.5" /> Delete
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="divide-y divide-slate-200 overflow-hidden rounded-2xl border border-slate-200 dark:divide-white/10 dark:border-white/10">
                {filteredLessons.map((lesson) => {
                  const coverPreset = parseCoverPreset(lesson.coverImageUrl);
                  const lessonColor =
                    coverPreset && coverPreset.color !== "auto"
                      ? coverColorHex(coverPreset.color)
                      : colorHex(lesson.categoryColor);
                  return (
                  <div
                    key={lesson.id}
                    className="flex flex-wrap items-start justify-between gap-4 p-4 transition-colors"
                    style={{
                      background: `linear-gradient(90deg, ${lessonColor}20 0%, ${lessonColor}08 55%, transparent 100%)`,
                      boxShadow: `inset 4px 0 0 ${lessonColor}`,
                    }}
                  >
                    <input
                      type="checkbox"
                      aria-label={`Select ${lesson.title} for export`}
                      checked={selectedIds.includes(lesson.id)}
                      onChange={() => toggleSelect(lesson.id)}
                      className="mt-1 h-4 w-4 shrink-0 rounded accent-teal-700"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-base font-extrabold text-navy dark:text-white">{lesson.title}</h3>
                        <span
                          className="rounded-full px-2.5 py-0.5 text-[11px] font-bold text-white shadow-sm"
                          style={{ backgroundColor: lessonColor }}
                        >
                          {lesson.categoryName}
                        </span>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                            lesson.isPublished
                              ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-400/20 dark:text-emerald-200"
                              : "bg-amber-100 text-amber-800 dark:bg-amber-400/20 dark:text-amber-200"
                          }`}
                        >
                          {lesson.isPublished ? "Published" : "Draft"}
                        </span>
                      </div>
                      {lesson.summary && (
                        <p className="mt-1 line-clamp-2 text-xs text-slate-600 dark:text-slate-300">{lesson.summary}</p>
                      )}
                      <p className="mt-1.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                        Classrooms: {lesson.classrooms.length > 0 ? lesson.classrooms.map((c) => c.name).join(", ") : "None assigned"}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Link
                        href={`/tutor/lessons/${lesson.id}/preview`}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-white/10 dark:text-slate-200"
                      >
                        <Eye className="h-3.5 w-3.5" /> Preview
                      </Link>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void togglePublished(lesson)}
                        className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-white/10 dark:text-slate-200"
                      >
                        {lesson.isPublished ? "Set Draft" : "Publish"}
                      </button>
                      <Link
                        href={`/tutor/lessons/${lesson.id}/edit`}
                        className="inline-flex items-center gap-1 rounded-lg border border-teal-200 px-2.5 py-1.5 text-xs font-bold text-teal-800 hover:bg-teal-50 dark:border-teal-300/30 dark:text-teal-200"
                      >
                        <Pencil className="h-3.5 w-3.5" /> Edit
                      </Link>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void deleteLesson(lesson)}
                        className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2.5 py-1.5 text-xs font-bold text-red-700 hover:bg-red-50 disabled:opacity-50 dark:border-red-300/30 dark:text-red-300"
                      >
                        <Trash2 className="h-3.5 w-3.5" /> Delete
                      </button>
                    </div>
                  </div>
                  );
                })}
              </div>
            )}
          </section>
        )}
      </div>

      {importOpen && (
        <ImportLessonsModal
          classrooms={classrooms.map((c) => ({ id: c.id, name: c.name, subject: c.subject }))}
          onClose={() => {
            setImportOpen(false);
            // Reload so newly imported lessons appear in the list.
            if (importedRef) window.location.reload();
          }}
          onImported={() => setImportedRef(true)}
        />
      )}

      {/* Create / Edit Lesson Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form onSubmit={saveLesson} className="max-h-[90vh] w-full max-w-2xl space-y-4 overflow-y-auto rounded-3xl bg-white p-6 shadow-xl dark:bg-slate-800">
            <div className="flex items-center justify-between">
              <h3 className="text-xl font-black text-navy dark:text-white">{editing ? "Edit lesson" : "New lesson"}</h3>
              <button type="button" onClick={() => setModalOpen(false)} aria-label="Close"><X className="h-5 w-5" /></button>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block text-sm font-bold text-slate-700 dark:text-slate-200">
                Lesson title *
                <input required maxLength={200} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white" />
              </label>
              <label className="block text-sm font-bold text-slate-700 dark:text-slate-200">
                Category / Subject *
                <input required maxLength={100} list="tutor-lesson-categories" value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white" />
                <datalist id="tutor-lesson-categories">
                  {categoryOptions.map((c) => <option key={c} value={c} />)}
                </datalist>
              </label>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block text-sm font-bold text-slate-700 dark:text-slate-200">
                Difficulty
                <select value={form.difficulty} onChange={(e) => setForm({ ...form, difficulty: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white">
                  <option value="beginner">Beginner</option>
                  <option value="intermediate">Intermediate</option>
                  <option value="advanced">Advanced</option>
                </select>
              </label>
              <label className="block text-sm font-bold text-slate-700 dark:text-slate-200">
                Status
                <select value={form.isPublished ? "PUBLISHED" : "DRAFT"} onChange={(e) => setForm({ ...form, isPublished: e.target.value === "PUBLISHED" })} className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white">
                  <option value="PUBLISHED">Published</option>
                  <option value="DRAFT">Draft</option>
                </select>
              </label>
            </div>

            <label className="block text-sm font-bold text-slate-700 dark:text-slate-200">
              Summary
              <input maxLength={500} value={form.summary} onChange={(e) => setForm({ ...form, summary: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white" />
            </label>

            <label className="block text-sm font-bold text-slate-700 dark:text-slate-200">
              Lesson content *
              <textarea required rows={8} value={form.content} onChange={(e) => setForm({ ...form, content: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white" />
            </label>

            <div>
              <p className="text-sm font-bold text-slate-700 dark:text-slate-200">Assign to classrooms</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {classrooms.map((c) => {
                  const checked = form.classroomIds.includes(c.id);
                  return (
                    <label key={c.id} className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold dark:border-white/10 dark:bg-slate-900">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setForm((curr) => ({
                            ...curr,
                            classroomIds: checked
                              ? curr.classroomIds.filter((x) => x !== c.id)
                              : [...curr.classroomIds, c.id],
                          }))
                        }
                      />
                      <span>{c.name} ({c.subject})</span>
                    </label>
                  );
                })}
              </div>
            </div>

            <div className="flex justify-end gap-2 border-t border-slate-200 pt-4 dark:border-white/10">
              <button type="button" onClick={() => setModalOpen(false)} className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-bold text-slate-700 dark:border-white/15 dark:text-slate-200">Cancel</button>
              <button type="submit" disabled={busy} className="rounded-xl bg-teal-700 px-5 py-2 text-sm font-bold text-white hover:bg-teal-800 disabled:opacity-50">
                {busy ? "Saving…" : editing ? "Save changes" : "Create lesson"}
              </button>
            </div>
          </form>
        </div>
      )}
    </main>
  );
}
