/*
 * Change history
 * - 2026-12-15: Source table Edit and Delete actions are icon-only, matching category and lesson tables.
 * - 2026-12-15: Added an edit-form Published/Draft status selector so admins can unpublish or republish a lesson.
 * - 2026-12-15: Lesson title edits keep the slug synchronized and surface clear save/network errors; changing a title does not change the source relation or lesson URL key.
 * - 2026-12-14: Sources tab has a Delete action per source. It trashes that source's lessons via /api/admin/sources/delete.
 * - 2026-12-14: Added an admin palette for reassigning the shared learning-path and lesson theme.
 * - 2026-12-12: Lessons are grouped by their linked book (bookId) when they have one, so renamed or differently worded source text still groups under one book. Lessons without a book group by source text.
 * - 2026-12-12: Source names show without the type prefix (Book:, Website:, Article:, Idea:), with the book's author when one is set.
 * - 2026-12-13: Each lesson row shows its lesson ID in small monospace text under the title, so admins can match IDs during troubleshooting.
 */

"use client";

import { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import { ArrowLeft, Plus, Trash2, Edit3, BookOpen, Library, LayoutGrid, Search, Eye, GitCompare } from "lucide-react";
import ThemeToggle from "@/components/ThemeToggle";
import { LessonCompareDialog, LessonViewDialog } from "@/components/admin/LessonReviewDialogs";
import SourceHeaderDialog from "@/components/admin/SourceHeaderDialog";
import { sourceDisplayName } from "@/lib/source-display";
import { CATEGORY_THEME_OPTIONS, colorHex } from "@/lib/presentation";
import { slugify } from "@/lib/utils";

type Category = { id: string; name: string; slug: string; color: string | null };
type Lesson = { id: string; title: string; slug?: string; categoryId: string; sourceId?: string | null; readTime?: number; estimatedMinutes?: number; isPublished?: boolean; contents?: { type: string; content: string }[]; source?: { sourceType: string; author?: string | null } | null };
const sourceTypeLabels: Record<string, string> = { book: "Book", website: "Website URL", article: "Article text", idea: "Idea or topic" };
type FormData = {
  id?: string;
  name?: string;
  title?: string;
  slug?: string;
  color?: string;
  categoryId?: string;
  readTime?: string | number;
  source?: string;
  isPublished?: boolean;
};
function normalizeTitle(title: string): string {
  return title.toLowerCase().replace(/[^a-z0-9\u00c0-\uffff]+/g, " ").trim();
}

function titlesSimilar(a: string, b: string): boolean {
  const normalizedA = normalizeTitle(a);
  const normalizedB = normalizeTitle(b);
  if (!normalizedA || !normalizedB) return false;
  if (normalizedA === normalizedB) return true;
  const tokensA = new Set(normalizedA.split(" "));
  const tokensB = new Set(normalizedB.split(" "));
  const shared = Array.from(tokensA).filter((token) => tokensB.has(token)).length;
  const union = tokensA.size + tokensB.size - shared;
  return union > 0 && shared / union >= 0.6;
}

type SortState = { key: string; dir: "asc" | "desc" };
type SortValue = string | number;

function sortRows<T>(rows: T[], sort: SortState | undefined, getValue: (row: T, key: string) => SortValue): T[] {
  if (!sort) return rows;
  const direction = sort.dir === "asc" ? 1 : -1;
  return [...rows].sort((a, b) => {
    const av = getValue(a, sort.key);
    const bv = getValue(b, sort.key);
    const result = typeof av === "number" && typeof bv === "number" ? av - bv : String(av).localeCompare(String(bv), undefined, { numeric: true, sensitivity: "base" });
    return result * direction;
  });
}

function SortableHeader({ label, sortKey, sort, onSort, className = "" }: { label: string; sortKey: string; sort?: SortState; onSort: (key: string) => void; className?: string }) {
  const active = sort?.key === sortKey;
  return (
    <th scope="col" aria-sort={active ? (sort.dir === "asc" ? "ascending" : "descending") : "none"} className={`px-6 py-3 text-sm font-semibold text-gray-900 dark:text-slate-300 ${className}`}>
      <button type="button" onClick={() => onSort(sortKey)} className="inline-flex items-center gap-1 hover:text-indigo-700 dark:hover:text-indigo-200">
        {label}
        <span aria-hidden="true" className="w-3 text-xs">{active ? (sort.dir === "asc" ? "▲" : "▼") : "↕"}</span>
      </button>
    </th>
  );
}

export default function ContentPage() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [lessons, setLessons] = useState<Lesson[]>([]);
  const [activeTab, setActiveTab] = useState("categories");
  const [loading, setLoading] = useState(true);
  const [formOpen, setFormOpen] = useState(false);
  const [formType, setFormType] = useState<"category" | "lesson">("category");
  const [formData, setFormData] = useState<FormData>({});
  const [searchText, setSearchText] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [migrationSourceId, setMigrationSourceId] = useState("");
  const [migrationTargetId, setMigrationTargetId] = useState("");
  const [migrating, setMigrating] = useState(false);
  const [migrationNotice, setMigrationNotice] = useState("");
  const [viewingLessonId, setViewingLessonId] = useState<string | null>(null);
  const [editingSource, setEditingSource] = useState<string | null>(null);
  const [deletingSource, setDeletingSource] = useState<string | null>(null);
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [compareOpen, setCompareOpen] = useState(false);
  const [duplicatesOnly, setDuplicatesOnly] = useState(false);
  const [sourceTypeFilter, setSourceTypeFilter] = useState("all");
  const [sourceCategoryFilter, setSourceCategoryFilter] = useState("all");
  const [sorts, setSorts] = useState<Record<string, SortState | undefined>>({});
  const sortBy = (tab: string) => (key: string) =>
    setSorts((current) => {
      const previous = current[tab];
      const dir = previous?.key === key && previous.dir === "asc" ? "desc" : "asc";
      return { ...current, [tab]: { key, dir } };
    });
  const duplicateIds = useMemo(() => {
    const ids = new Set<string>();
    for (let i = 0; i < lessons.length; i++) {
      for (let j = i + 1; j < lessons.length; j++) {
        if (titlesSimilar(lessons[i].title, lessons[j].title)) {
          ids.add(lessons[i].id);
          ids.add(lessons[j].id);
        }
      }
    }
    return ids;
  }, [lessons]);
  const filteredCategories = useMemo(() => {
    const query = searchText.trim().toLowerCase();
    return categories.filter((category) => !query || `${category.name} ${category.slug}`.toLowerCase().includes(query));
  }, [categories, searchText]);
  const filteredLessons = useMemo(() => {
    const query = searchText.trim().toLowerCase();
    return lessons.filter((lesson) => {
      const category = categories.find((item) => item.id === lesson.categoryId);
      const source = lesson.contents?.find((item) => item.type === "source")?.content ?? "";
      const matchesQuery = !query || `${lesson.title} ${lesson.slug ?? ""} ${category?.name ?? ""} ${source}`.toLowerCase().includes(query);
      const matchesCategory = categoryFilter === "all" || lesson.categoryId === categoryFilter;
      const matchesStatus = statusFilter === "all" || (statusFilter === "published" ? lesson.isPublished : !lesson.isPublished);
      const matchesDuplicate = !duplicatesOnly || duplicateIds.has(lesson.id);
      return matchesQuery && matchesCategory && matchesStatus && matchesDuplicate;
    });
  }, [lessons, categories, searchText, categoryFilter, statusFilter, duplicatesOnly, duplicateIds]);
  const sourceOf = (lesson: Lesson) => lesson.contents?.find((item) => item.type === "source")?.content?.trim() ?? "";
  const sourceGroups = useMemo(() => {
    const groups = new Map<string, { source: string; sourceId: string | null; lessonIds: string[]; type: string | null; author: string | null; categories: Set<string>; count: number; published: number }>();
    for (const lesson of filteredLessons) {
      if (sourceTypeFilter !== "all" && lesson.source?.sourceType !== sourceTypeFilter) continue;
      if (sourceCategoryFilter !== "all" && lesson.categoryId !== sourceCategoryFilter) continue;
      const source = sourceOf(lesson);
      // Lessons linked to a book group by that book's ID; lessons without one group by their source text.
      const key = lesson.sourceId ? `book:${lesson.sourceId}` : `text:${source}`;
      const group = groups.get(key) ?? { source, sourceId: lesson.sourceId ?? null, lessonIds: [], type: null, author: lesson.source?.author ?? null, categories: new Set<string>(), count: 0, published: 0 };
      group.type = group.type ?? lesson.source?.sourceType ?? null;
      group.categories.add(categories.find((item) => item.id === lesson.categoryId)?.name || "Uncategorized");
      group.lessonIds.push(lesson.id);
      group.count += 1;
      if (lesson.isPublished) group.published += 1;
      groups.set(key, group);
    }
    return Array.from(groups.values())
      .map((group) => ({ ...group, categories: Array.from(group.categories).sort() }))
      .sort((a, b) => (!a.source !== !b.source ? (a.source ? -1 : 1) : a.source.localeCompare(b.source)));
  }, [filteredLessons, categories, sourceTypeFilter, sourceCategoryFilter]);

  const sortedCategories = useMemo(
    () =>
      sortRows(filteredCategories, sorts.categories, (cat, key) => {
        if (key === "name") return cat.name;
        if (key === "slug") return cat.slug;
        return lessons.filter((lesson) => lesson.categoryId === cat.id).length;
      }),
    [filteredCategories, sorts.categories, lessons],
  );
  const sortedSourceGroups = useMemo(
    () =>
      sortRows(sourceGroups, sorts.sources, (group, key) => {
        if (key === "source") return group.source;
        if (key === "type") return group.type ? sourceTypeLabels[group.type] ?? group.type : "";
        if (key === "category") return group.categories.join(", ");
        if (key === "lessons") return group.count;
        return group.published;
      }),
    [sourceGroups, sorts.sources],
  );
  const sortedLessons = useMemo(
    () =>
      sortRows(filteredLessons, sorts.lessons, (lesson, key) => {
        if (key === "title") return lesson.title;
        if (key === "category") return categories.find((item) => item.id === lesson.categoryId)?.name || "Uncategorized";
        if (key === "source") return sourceOf(lesson) || "Not set";
        if (key === "readTime") return lesson.estimatedMinutes ?? lesson.readTime ?? 5;
        return lesson.isPublished ? "Published" : "Draft";
      }),
    [filteredLessons, sorts.lessons, categories],
  );

  function toggleCompare(id: string) {
    setCompareIds((current) => {
      if (current.includes(id)) return current.filter((item) => item !== id);
      return current.length >= 2 ? [current[1], id] : [...current, id];
    });
  }

  function handleLessonChanged() {
    setCompareIds([]);
    setCompareOpen(false);
    loadData();
  }

  useEffect(() => {
    async function launch() {
      // Empty categories are moved to the Trash for admin review before the list loads.
      await fetch("/api/admin/category-trash", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "trash-empty" }),
      }).catch((error) => console.error("Failed to trash empty categories:", error));
      await loadData();
    }
    launch();
  }, []);

  async function loadData() {
    try {
      const [catRes, lesRes] = await Promise.all([
        fetch("/api/categories"),
        fetch("/api/lessons"),
      ]);
      const catData = await catRes.json();
      const lesData = await lesRes.json();
      setCategories(catData.categories || []);
      setLessons(lesData.lessons || []);
    } catch (error) {
      console.error("Failed to load data:", error);
    } finally {
      setLoading(false);
    }
  }

  async function saveCategory(data: FormData) {
    const res = await fetch(data.id ? `/api/categories/${data.id}` : "/api/categories", {
      method: data.id ? "PATCH" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
    return res.json();
  }

  async function saveLesson(data: FormData) {
    try {
      const res = await fetch(data.id ? `/api/lessons/${data.id}` : "/api/lessons", {
        method: data.id ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      const result = await res.json().catch(() => null);
      if (!res.ok) {
        return { error: result?.error || "Could not save the lesson." };
      }
      return result ?? {};
    } catch {
      return { error: "Could not connect to the server. Check your connection and try again." };
    }
  }

  async function deleteCategory(id: string) {
    const res = await fetch(`/api/categories/${id}`, { method: "DELETE" });
    if (!res.ok) {
      const data = await res.json().catch(() => null);
      window.alert(data?.error || "Could not delete the category.");
      return;
    }
    loadData();
  }

  async function deleteLesson(id: string) {
    await fetch(`/api/lessons/${id}`, { method: "DELETE" });
    loadData();
  }

  async function deleteSourceGroup(group: { source: string; lessonIds: string[]; count: number }) {
    const label = group.source ? sourceDisplayName(group.source, null) : "this source";
    if (!window.confirm(`Delete “${label}” and its ${group.count} lesson(s)? The lessons will be moved to the Trash and can be restored from there.`)) return;
    setDeletingSource(group.source || "not-set");
    try {
      const response = await fetch("/api/admin/sources/delete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lessonIds: group.lessonIds }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(data?.error || "Could not delete the source.");
      await loadData();
    } catch (error) {
      window.alert(error instanceof Error ? error.message : "Could not delete the source.");
    } finally {
      setDeletingSource(null);
    }
  }

  async function migrateLessons() {
    const source = categories.find((category) => category.id === migrationSourceId);
    const target = categories.find((category) => category.id === migrationTargetId);
    const count = lessons.filter((lesson) => lesson.categoryId === migrationSourceId).length;
    if (!source || !target || source.id === target.id || count === 0) return;
    if (!window.confirm(`Move ${count} lesson(s) from “${source.name}” to “${target.name}”? The lessons and their learner progress will be kept.`)) return;
    setMigrating(true);
    setMigrationNotice("");
    try {
      const response = await fetch("/api/categories/migrate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sourceCategoryId: source.id, targetCategoryId: target.id }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not move lessons");
      setMigrationNotice(`${data.moved} lesson(s) moved from “${source.name}” to “${target.name}”.`);
      await loadData();
    } catch (error) {
      setMigrationNotice(error instanceof Error ? error.message : "Could not move lessons");
    } finally {
      setMigrating(false);
    }
  }

  function handleCategorySubmit(e: React.FormEvent) {
    e.preventDefault();
    saveCategory(formData).then((result) => {
      if (result.error) throw new Error(result.error);
      setFormOpen(false);
      loadData();
    }).catch((error) => window.alert(error instanceof Error ? error.message : "Could not save category"));
  }

  async function handleLessonSubmit(e: React.FormEvent) {
    e.preventDefault();
    try {
      const result = await saveLesson(formData);
      if (result.error) throw new Error(result.error);
      setFormOpen(false);
      await loadData();
    } catch (error) {
      window.alert(error instanceof Error ? error.message : "Could not save lesson");
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-[#f5f7f2] dark:bg-[#101a1a] flex items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-indigo-600"></div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#f5f7f2] dark:bg-[#101a1a]">
      <header className="sticky top-0 z-20 border-b border-gray-200 bg-white/85 backdrop-blur-xl dark:border-white/10 dark:bg-[#172625]/90"><div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6"><Link href="/dashboard" className="inline-flex items-center gap-2 text-sm font-semibold text-gray-600 hover:text-teal-700 dark:text-slate-300 dark:hover:text-teal-300"><ArrowLeft className="h-4 w-4" /> Dashboard</Link><span className="font-bold text-gray-900 dark:text-white">Content Management</span><ThemeToggle /></div></header>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-3xl font-bold text-gray-900 dark:text-white">Content Management</h1>
                        <p className="text-base text-gray-900 dark:text-slate-300 mt-1">
              Manage categories and lessons for microlearning
            </p>
          </div>
          {activeTab === "categories" && (
            <button
              onClick={() => {
                setFormType("category");
                setFormData({ color: "indigo" });
                setFormOpen(true);
              }}
              className="flex items-center gap-2 px-4 py-3 bg-indigo-600 text-white rounded-xl font-medium hover:bg-indigo-700 transition-colors dark:bg-indigo-300 dark:text-slate-950 dark:hover:bg-indigo-200"
            >
              <Plus className="w-4 h-4" />
              <span>Add Category</span>
            </button>
          )}
        </div>

        {migrationNotice && <p className={`mb-5 rounded-xl border px-4 py-3 text-sm font-semibold ${migrationNotice.startsWith("Could not") ? "border-red-400 bg-red-200 text-red-900 dark:border-red-300/20 dark:bg-red-300/10 dark:text-white" : "border-emerald-400 bg-emerald-200 text-emerald-900 dark:border-emerald-300/20 dark:bg-emerald-300/10 dark:text-white"}`} role={migrationNotice.startsWith("Could not") ? "alert" : "status"}>{migrationNotice}</p>}

        <div className="flex gap-4 mb-6">
          <button
            onClick={() => setActiveTab("categories")}
            className={cn(
              "px-4 py-2 sm:px-6 rounded-xl font-medium transition-all",
              activeTab === "categories"
                ? "bg-indigo-600 text-white shadow-sm dark:bg-indigo-300 dark:text-slate-950"
                              : "bg-white text-gray-900 border border-gray-200 hover:bg-gray-100 dark:border-white/10 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-white/5"
            )}
          >
            <LayoutGrid className="w-4 h-4 mr-2" />
            Categories ({categories.length})
          </button>
          <button
            onClick={() => setActiveTab("sources")}
            className={cn(
              "px-4 py-2 sm:px-6 rounded-xl font-medium transition-all",
              activeTab === "sources"
                ? "bg-indigo-600 text-white shadow-sm dark:bg-indigo-300 dark:text-slate-950"
                : "bg-white text-gray-900 border border-gray-200 hover:bg-gray-100 dark:border-white/10 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-white/5"
            )}
          >
            <Library className="w-4 h-4 mr-2" />
            Sources ({sourceGroups.length})
          </button>
          <button
            onClick={() => setActiveTab("lessons")}
            className={cn(
              "px-4 py-2 sm:px-6 rounded-xl font-medium transition-all",
              activeTab === "lessons"
                ? "bg-indigo-600 text-white shadow-sm dark:bg-indigo-300 dark:text-slate-950"
                : "bg-white text-gray-900 border border-gray-200 hover:bg-gray-100 dark:border-white/10 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-white/5"
            )}
          >
            <BookOpen className="w-4 h-4 mr-2" />
            Lessons ({lessons.length})
          </button>
        </div>

        <div className="mb-5 flex flex-col gap-3 rounded-2xl border border-teal-400 bg-teal-200 p-4 shadow-sm sm:flex-row sm:items-center dark:border-teal-300/20 dark:bg-teal-300/10">
          <label className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-900 dark:text-slate-400" />
            <input type="search" value={searchText} onChange={(event) => setSearchText(event.target.value)} placeholder={activeTab === "categories" ? "Search categories by name or slug" : activeTab === "sources" ? "Search sources" : "Search lessons by title, category, or source"} aria-label="Search content" className="w-full rounded-xl border border-gray-300 bg-white py-2.5 pl-9 pr-3 text-sm text-gray-900 placeholder:text-gray-800 outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100 dark:border-white/10 dark:bg-slate-800 dark:text-white dark:placeholder:text-slate-400" />
          </label>
          {activeTab === "sources" && (
            <select aria-label="Filter sources by type" value={sourceTypeFilter} onChange={(event) => setSourceTypeFilter(event.target.value)} className="rounded-xl border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-900 dark:border-white/10 dark:bg-slate-800 dark:text-white">
              <option value="all">All types</option>
              {Object.entries(sourceTypeLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          )}
          {activeTab === "sources" && (
            <select aria-label="Filter sources by category" value={sourceCategoryFilter} onChange={(event) => setSourceCategoryFilter(event.target.value)} className="rounded-xl border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-900 dark:border-white/10 dark:bg-slate-800 dark:text-white">
              <option value="all">All categories</option>
              {categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
            </select>
          )}
          {activeTab === "lessons" && <>
            <select aria-label="Filter lessons by category" value={categoryFilter} onChange={(event) => setCategoryFilter(event.target.value)} className="rounded-xl border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-900 dark:border-white/10 dark:bg-slate-800 dark:text-white">
              <option value="all">All categories</option>
              {categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
            </select>
            <select aria-label="Filter lessons by status" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} className="rounded-xl border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-900 dark:border-white/10 dark:bg-slate-800 dark:text-white">
              <option value="all">All statuses</option><option value="published">Published</option><option value="draft">Drafts</option>
            </select>
            <button type="button" onClick={() => setDuplicatesOnly((value) => !value)} aria-pressed={duplicatesOnly} className={`inline-flex items-center gap-2 whitespace-nowrap rounded-xl border px-3 py-2.5 text-sm font-medium ${duplicatesOnly ? "border-amber-400 bg-amber-200 text-amber-900 dark:border-amber-300/20 dark:bg-amber-300/10 dark:text-white" : "border-gray-300 bg-white text-gray-900 dark:border-white/10 dark:bg-slate-800 dark:text-slate-200"}`}>
              Possible duplicates ({duplicateIds.size})
            </button>
            <button type="button" onClick={() => setCompareOpen(true)} disabled={compareIds.length !== 2} className="inline-flex items-center gap-2 whitespace-nowrap rounded-xl bg-indigo-600 px-3 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-indigo-300 dark:text-slate-950 dark:hover:bg-indigo-200">
              <GitCompare className="h-4 w-4" /> Compare {compareIds.length}/2
            </button>
          </>}
          <span className="shrink-0 text-sm text-gray-900 dark:text-white">{activeTab === "categories" ? `${filteredCategories.length} of ${categories.length} categories` : activeTab === "sources" ? `${sourceGroups.length} sources` : `${filteredLessons.length} of ${lessons.length} lessons`}</span>
        </div>

        {activeTab === "categories" && <section className="mb-5 rounded-2xl border border-indigo-400 bg-indigo-200 p-4 sm:p-5 dark:border-indigo-300/20 dark:bg-indigo-300/10" aria-labelledby="migration-title">
          <h2 id="migration-title" className="font-bold text-gray-900 dark:text-white">Move lessons between categories</h2>
          <p className="mt-1 text-base text-gray-900 dark:text-white">Move every lesson in one category into another. Lesson content and learner progress are preserved.</p>
          <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center">
            <select aria-label="Category to move lessons from" value={migrationSourceId} onChange={(event) => setMigrationSourceId(event.target.value)} className="min-w-0 flex-1 rounded-xl border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-900 dark:border-white/10 dark:bg-slate-800 dark:text-white">
              <option value="">Move lessons from…</option>{categories.map((category) => <option key={category.id} value={category.id}>{category.name} ({lessons.filter((lesson) => lesson.categoryId === category.id).length})</option>)}
            </select>
            <span className="text-center text-sm font-semibold text-gray-900 dark:text-white">to</span>
                        <select aria-label="Destination category" value={migrationTargetId} onChange={(event) => setMigrationTargetId(event.target.value)} className="min-w-0 flex-1 rounded-xl border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-900 dark:border-white/10 dark:bg-slate-800 dark:text-white">
              <option value="">Choose destination…</option>{categories.filter((category) => category.id !== migrationSourceId).map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
            </select>
            <button type="button" onClick={migrateLessons} disabled={migrating || !migrationSourceId || !migrationTargetId || migrationSourceId === migrationTargetId || !lessons.some((lesson) => lesson.categoryId === migrationSourceId)} className="rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-indigo-300 dark:text-slate-950 dark:hover:bg-indigo-200">{migrating ? "Moving…" : `Move ${lessons.filter((lesson) => lesson.categoryId === migrationSourceId).length} lesson${lessons.filter((lesson) => lesson.categoryId === migrationSourceId).length === 1 ? "" : "s"}`}</button>
          </div>
        </section>}

        {activeTab === "categories" ? (
          <div className="overflow-x-auto rounded-2xl border border-sky-400 bg-sky-200 shadow-sm dark:border-amber-300/20 dark:bg-amber-300/10">
            <table className="w-full min-w-[40rem] text-left">
              <thead>
                <tr className="bg-sky-300 border-b border-sky-400 dark:border-white/10 dark:bg-white/5">
                  <SortableHeader label="Name" sortKey="name" sort={sorts.categories} onSort={sortBy("categories")} />
                  <SortableHeader label="Slug" sortKey="slug" sort={sorts.categories} onSort={sortBy("categories")} />
                  <SortableHeader label="Lessons" sortKey="lessons" sort={sorts.categories} onSort={sortBy("categories")} />
                  <th className="px-6 py-3 text-sm font-semibold text-gray-900 dark:text-slate-300 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200 dark:divide-white/10">
                              {filteredCategories.length === 0 && <tr><td colSpan={4} className="px-6 py-10 text-center text-sm text-gray-900 dark:text-slate-400">No categories match these filters.</td></tr>}
                {sortedCategories.map((cat) => (
                  <tr key={cat.id} className="bg-sky-100 hover:bg-sky-50 dark:bg-transparent dark:hover:bg-white/5 transition-colors">
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-3">
                        <div
                          className="flex h-8 w-8 items-center justify-center rounded-full text-sm font-bold text-white shadow-sm"
                          style={{ backgroundColor: colorHex(cat.color) }}
                          title={`${cat.name} theme`}
                        >
                          {cat.name.charAt(0).toUpperCase()}
                        </div>
                        <span className="font-medium text-gray-900 dark:text-white">{cat.name}</span>
                      </div>
                    </td>
                    <td className="px-6 py-4 text-sm text-gray-900 dark:text-white">{cat.slug}</td>
                                        <td className="px-6 py-4 text-sm text-gray-900 dark:text-white">
                      {lessons.filter((l) => l.categoryId === cat.id).length}
                    </td>
                    <td className="px-6 py-4 text-right">
                      <button
                        onClick={() => {
                          setFormType("category");
                          setFormData({ id: cat.id, name: cat.name, slug: cat.slug, color: cat.color ?? "indigo" });
                          setFormOpen(true);
                        }}
                        aria-label={`Edit ${cat.name}`}
                        className="text-indigo-700 hover:text-indigo-800 dark:text-indigo-300 dark:hover:text-indigo-200 mr-3"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => deleteCategory(cat.id)}
                                                className="text-red-900 hover:text-red-900 dark:text-red-300 dark:hover:text-red-200"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : activeTab === "sources" ? (
          <div className="overflow-x-auto rounded-2xl border border-violet-400 bg-violet-200 shadow-sm dark:border-violet-300/20 dark:bg-violet-300/10">
            <table className="w-full min-w-[40rem] text-left">
              <thead>
                <tr className="bg-violet-300 border-b border-violet-400 dark:border-white/10 dark:bg-white/5">
                  <SortableHeader label="Source" sortKey="source" sort={sorts.sources} onSort={sortBy("sources")} />
                  <SortableHeader label="Type" sortKey="type" sort={sorts.sources} onSort={sortBy("sources")} />
                  <SortableHeader label="Category" sortKey="category" sort={sorts.sources} onSort={sortBy("sources")} />
                  <SortableHeader label="Lessons" sortKey="lessons" sort={sorts.sources} onSort={sortBy("sources")} />
                  <SortableHeader label="Published" sortKey="published" sort={sorts.sources} onSort={sortBy("sources")} />
                  <th className="px-6 py-3 text-sm font-semibold text-gray-900 dark:text-slate-300 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200 dark:divide-white/10">
                {sourceGroups.length === 0 && <tr><td colSpan={6} className="px-6 py-10 text-center text-sm text-gray-900 dark:text-slate-400">No sources match these filters.</td></tr>}
                {sortedSourceGroups.map((group) => (
                  <tr key={group.source || "not-set"} className="bg-violet-100 hover:bg-violet-50 dark:bg-transparent dark:hover:bg-white/5 transition-colors">
                    <td className="max-w-md px-6 py-4 text-sm font-medium text-gray-900 dark:text-white">
                      {group.source ? sourceDisplayName(group.source, group.author) : <span className="font-semibold text-amber-900 dark:text-amber-200">Not set</span>}
                    </td>
                    <td className="whitespace-nowrap px-6 py-4 text-sm text-gray-900 dark:text-white">{group.type ? sourceTypeLabels[group.type] ?? group.type : "—"}</td>
                    <td className="px-6 py-4 text-sm text-gray-900 dark:text-white">{group.categories.join(", ")}</td>
                    <td className="whitespace-nowrap px-6 py-4 text-sm text-gray-900 dark:text-white">{group.count}</td>
                    <td className="whitespace-nowrap px-6 py-4 text-sm text-gray-900 dark:text-white">{group.published}</td>
                    <td className="whitespace-nowrap px-6 py-4 text-right">
                      <button
                        type="button"
                        onClick={() => setEditingSource(group.source)}
                        disabled={!group.source}
                        aria-label={`Edit source header for ${group.source}`}
                        title="Edit the source header for this source"
                        className="inline-flex items-center justify-center rounded-lg p-2 text-indigo-700 hover:bg-indigo-100 disabled:cursor-not-allowed disabled:opacity-40 dark:text-indigo-300 dark:hover:bg-indigo-300/10"
                      >
                        <Edit3 className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteSourceGroup(group)}
                        disabled={(!group.source && !group.sourceId) || deletingSource !== null}
                        aria-label={`Delete source ${group.source || "not set"}`}
                        title="Move this source and its lessons to the Trash"
                        className="ml-1 inline-flex items-center justify-center rounded-lg p-2 text-red-700 hover:bg-red-100 disabled:cursor-not-allowed disabled:opacity-40 dark:text-red-300 dark:hover:bg-red-300/10"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-violet-400 bg-violet-200 shadow-sm dark:border-violet-300/20 dark:bg-violet-300/10">
            <table className="w-full min-w-[56rem] text-left">
              <thead>
                <tr className="bg-violet-300 border-b border-violet-400 dark:border-white/10 dark:bg-white/5">
                  <SortableHeader label="Title" sortKey="title" sort={sorts.lessons} onSort={sortBy("lessons")} />
                  <SortableHeader label="Category" sortKey="category" sort={sorts.lessons} onSort={sortBy("lessons")} />
                  <SortableHeader label="Source" sortKey="source" sort={sorts.lessons} onSort={sortBy("lessons")} />
                  <SortableHeader label="Read Time" sortKey="readTime" sort={sorts.lessons} onSort={sortBy("lessons")} />
                  <SortableHeader label="Status" sortKey="status" sort={sorts.lessons} onSort={sortBy("lessons")} />
                  <th className="px-6 py-3 text-sm font-semibold text-gray-900 dark:text-slate-300 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200 dark:divide-white/10">
                {filteredLessons.length === 0 && <tr><td colSpan={6} className="px-6 py-10 text-center text-sm text-gray-900 dark:text-slate-400">No lessons match these filters.</td></tr>}
                {sortedLessons.map((les) => (
                  <tr key={les.id} className="bg-violet-100 hover:bg-violet-50 dark:bg-transparent dark:hover:bg-white/5 transition-colors">
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full bg-purple-200 flex items-center justify-center text-purple-900 dark:bg-purple-300/15 dark:text-purple-200 text-sm font-medium">
                          <span>📖</span>
                        </div>
                        <input type="checkbox" checked={compareIds.includes(les.id)} disabled={!compareIds.includes(les.id) && compareIds.length >= 2} onChange={() => toggleCompare(les.id)} aria-label={`Select ${les.title} to compare`} className="h-4 w-4 shrink-0 rounded border-gray-300 bg-white dark:border-white/10 dark:bg-slate-800" />
                        <div className="flex flex-col">
                          <span className="font-medium text-gray-900 dark:text-white">{les.title}</span>
                          <span className="font-mono text-xs text-gray-500 dark:text-slate-400 select-all">{les.id}</span>
                        </div>
                        {duplicateIds.has(les.id) && <span className="whitespace-nowrap rounded-full bg-amber-200 px-2 py-0.5 text-sm font-bold text-amber-900 dark:bg-amber-300/15 dark:text-amber-200">Similar name</span>}
                      </div>
                    </td>
                    <td className="px-6 py-4 text-sm text-gray-900 dark:text-white">
                      {categories.find((c) => c.id === les.categoryId)?.name || "Uncategorized"}
                    </td>
                    <td className="max-w-xs px-6 py-4 text-sm text-gray-900 dark:text-white"><span className={les.contents?.find((item) => item.type === "source") ? "line-clamp-2" : "font-semibold text-amber-900 dark:text-amber-200"}>{les.contents?.find((item) => item.type === "source") ? sourceDisplayName(les.contents.find((item) => item.type === "source")?.content, les.source?.author) : "Not set"}</span></td>
                    <td className="whitespace-nowrap px-6 py-4 text-sm text-gray-900 dark:text-white">{les.estimatedMinutes ?? les.readTime ?? 5} min</td>
                    <td className="whitespace-nowrap px-6 py-4"><span className={`whitespace-nowrap rounded-full px-2.5 py-1 text-sm font-bold ${les.isPublished ? "bg-green-200 text-green-900 dark:bg-green-300/15 dark:text-green-200" : "bg-amber-200 text-amber-900 dark:bg-amber-300/15 dark:text-amber-200"}`}>{les.isPublished ? "Published" : "Draft · review"}</span></td>
                    <td className="whitespace-nowrap px-6 py-4 text-right">
                      <button
                        type="button"
                        onClick={() => setViewingLessonId(les.id)}
                        title="View and edit lesson content"
                        aria-label={`View ${les.title}`}
                        className="mr-2 inline-flex items-center gap-1 rounded-lg px-2 py-2 text-sm font-semibold text-teal-900 hover:bg-teal-100 dark:text-teal-300 dark:hover:bg-teal-300/10"
                      >
                        <Eye className="h-4 w-4" />
                        <span className="hidden xl:inline">View</span>
                      </button>
                      <button
                        onClick={() => {
                          setFormType("lesson");
                          setFormData({ ...les, readTime: les.estimatedMinutes, source: les.contents?.find((item) => item.type === "source")?.content ?? "" });
                          setFormOpen(true);
                        }}
                        className="mr-2 text-indigo-700 hover:text-indigo-800 dark:text-indigo-300 dark:hover:text-indigo-200"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => deleteLesson(les.id)}
                        className="text-red-900 hover:text-red-900 dark:text-red-300 dark:hover:text-red-200"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {viewingLessonId && <LessonViewDialog lessonId={viewingLessonId} onClose={() => setViewingLessonId(null)} onSaved={loadData} />}
        {editingSource && <SourceHeaderDialog source={editingSource} onClose={() => setEditingSource(null)} onSaved={loadData} />}
        {compareOpen && compareIds.length === 2 && <LessonCompareDialog lessonIds={[compareIds[0], compareIds[1]]} onClose={() => setCompareOpen(false)} onMerged={handleLessonChanged} />}

        {formOpen && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
            <div className="bg-white border border-gray-200 rounded-2xl shadow-xl max-w-md w-full max-h-[90vh] overflow-y-auto p-6 dark:border-white/10 dark:bg-slate-800">
              <h2 className="text-xl font-bold text-gray-900 dark:text-white mb-4">
                {formType === "category" ? (formData.id ? "Edit Category" : "Add Category") : formData.id ? "Edit Lesson" : "Add Lesson"}
              </h2>
              <form
                onSubmit={
                  formType === "category" ? handleCategorySubmit : handleLessonSubmit
                }
                className="space-y-4"
              >
                <div>
                  <label className="block text-sm font-medium                   text-gray-900 dark:text-slate-200 mb-1">
                    Title / Name
                  </label>
                  <input
                    type="text"
                    required
                    value={formData.name || formData.title || ""}
                    onChange={(e) => {
                      if (formType === "category") {
                        setFormData({ ...formData, name: e.target.value });
                      } else {
                        setFormData({ ...formData, title: e.target.value, slug: slugify(e.target.value) });
                      }
                    }}
                                    className="w-full pl-3 pr-3 py-2 rounded-xl border border-gray-300 bg-white text-gray-900 placeholder:text-gray-800 dark:border-white/10 dark:bg-slate-800 dark:text-white dark:placeholder:text-slate-400 focus:ring-2 focus:ring-indigo-500 focus:border-transparent outline-none"
                  />
                </div>

                {formType === "category" && (
                  <div>
                    <label className="block text-sm font-medium                     text-gray-900 dark:text-slate-200 mb-1">
                      Slug
                    </label>
                    <input
                      type="text"
                      value={formData.slug || ""}
                      onChange={(e) =>
                        setFormData({ ...formData, slug: e.target.value })
                      }
                      placeholder="e.g. personal-growth"
                                            className="w-full pl-3 pr-3 py-2 rounded-xl border border-gray-300 bg-white text-gray-900 placeholder:text-gray-800 dark:border-white/10 dark:bg-slate-800 dark:text-white dark:placeholder:text-slate-400 focus:ring-2 focus:ring-indigo-500 focus:border-transparent outline-none"
                    />
                  </div>
                )}

                {formType === "category" && (
                  <fieldset>
                    <legend className="mb-2 block text-sm font-medium text-gray-900 dark:text-slate-200">Learning path &amp; lesson theme</legend>
                    <div className="grid grid-cols-6 gap-2">
                                            {CATEGORY_THEME_OPTIONS.map(([value, label]) => {
                                              const selected = (formData.color || "indigo") === value;
                                              return (
                                                <button
                                                  key={value}
                                                  type="button"
                                                  onClick={() => setFormData({ ...formData, color: value })}
                                                  className={`relative h-9 rounded-xl border-2 transition hover:scale-105 focus:outline-none focus:ring-2 focus:ring-indigo-500 ${selected ? "border-slate-900 dark:border-white" : "border-transparent"}`}
                                                  style={{ backgroundColor: colorHex(value) }}
                                                  aria-label={`Use ${label} theme`}
                                                  aria-pressed={selected}
                                                  title={label}
                                                >
                                                  {selected && <span className="absolute inset-0 flex items-center justify-center text-sm font-black text-white drop-shadow">✓</span>}
                                                </button>
                                              );
                                            })}
                    </div>
                    <p className="mt-2 text-sm text-gray-900 dark:text-slate-400">This theme is reused across the path card, lesson cards, and lesson page.</p>
                  </fieldset>
                )}

                {formType === "lesson" && (
                  <>
                    <div>
                      <label className="block text-sm font-medium text-gray-900 dark:text-slate-200 mb-1">Slug</label>
                      <input
                        type="text"
                        value={formData.slug || ""}
                        onChange={(e) => setFormData({ ...formData, slug: e.target.value })}
                        placeholder="e.g. lesson-title"
                                                                      className="w-full pl-3 pr-3 py-2 rounded-xl border border-gray-300 bg-white text-gray-900 placeholder:text-gray-800 dark:border-white/10 dark:bg-slate-800 dark:text-white dark:placeholder:text-slate-400 focus:ring-2 focus:ring-indigo-500 focus:border-transparent outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-900 dark:text-slate-200 mb-1">Source <span className="font-normal text-gray-900 dark:text-slate-400">(optional)</span></label>
                      <textarea
                        value={formData.source || ""}
                        onChange={(e) => setFormData({ ...formData, source: e.target.value })}
                        rows={3}
                        maxLength={2000}
                        placeholder="e.g. Book: The Art of War by Sun Tzu, or a source URL"
                                              className="w-full rounded-xl border border-gray-300 bg-white text-gray-900 placeholder:text-gray-800 px-3 py-2 dark:border-white/10 dark:bg-slate-800 dark:text-white dark:placeholder:text-slate-400 focus:ring-2 focus:ring-indigo-500 focus:border-transparent outline-none"
                      />
                                            <p className="mt-1 text-sm text-gray-900 dark:text-slate-400">Add or correct the source shown on this lesson and its dashboard card.</p>
                    </div>
                    <div>
                      <label className="block text-sm font-medium                       text-gray-900 dark:text-slate-200 mb-1">
                        Category
                      </label>
                      <select
                        value={formData.categoryId || ""}
                        onChange={(e) =>
                          setFormData({ ...formData, categoryId: e.target.value })
                        }
                        className="w-full pl-3 pr-3 py-2 rounded-xl border border-gray-300 bg-white text-gray-900 dark:border-white/10 dark:bg-slate-800 dark:text-white focus:ring-2 focus:ring-indigo-500 focus:border-transparent outline-none"
                      >
                        <option value="">Select a category</option>
                        {categories.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-sm font-medium                       text-gray-900 dark:text-slate-200 mb-1">
                        Read Time (minutes)
                      </label>
                      <input
                        type="number"
                        value={formData.readTime || ""}
                        onChange={(e) =>
                          setFormData({ ...formData, readTime: e.target.value })
                        }
                        className="w-full pl-3 pr-3 py-2 rounded-xl border border-gray-300 bg-white text-gray-900 dark:border-white/10 dark:bg-slate-800 dark:text-white focus:ring-2 focus:ring-indigo-500 focus:border-transparent outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-900 dark:text-slate-200 mb-1">Status</label>
                      <select
                        value={formData.isPublished ? "published" : "draft"}
                        onChange={(e) => setFormData({ ...formData, isPublished: e.target.value === "published" })}
                        className="w-full rounded-xl border border-gray-300 bg-white px-3 py-2 text-gray-900 dark:border-white/10 dark:bg-slate-800 dark:text-white focus:border-transparent focus:ring-2 focus:ring-indigo-500"
                      >
                        <option value="published">Published</option>
                        <option value="draft">Draft - not published</option>
                      </select>
                      <p className="mt-1 text-sm text-gray-900 dark:text-slate-400">Draft lessons remain available to admins but are hidden from learner feeds and lesson searches.</p>
                    </div>
                  </>
                )}

                <div className="flex justify-end gap-3 pt-4">
                  <button
                    type="button"
                    onClick={() => setFormOpen(false)}
                    className="px-4 py-2 text-gray-900 rounded-xl hover:bg-gray-100 dark:text-slate-200 dark:hover:bg-white/5"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 bg-indigo-600 text-white rounded-xl hover:bg-indigo-700 dark:bg-indigo-300 dark:text-slate-950 dark:hover:bg-indigo-200"
                  >
                    Save
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function cn(...classes: (string | boolean | undefined)[]): string {
  return classes.filter(Boolean).join(" ");
}
