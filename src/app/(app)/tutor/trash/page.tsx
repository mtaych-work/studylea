"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, BookOpen, ClipboardList, Code2, Database, Layers, Loader2, RotateCcw, Trash2 } from "lucide-react";
import ThemeToggle from "@/components/ThemeToggle";

type TrashItemType = "LESSON" | "QUIZ" | "FLASHCARD" | "QUESTION_BANK" | "PRACTICAL";

type TrashItem = {
  id: string;
  itemType: TrashItemType;
  title: string;
  summary: string | null;
  deletedAt: string;
};

const TYPE_META: Record<TrashItemType, { label: string; badge: string; icon: typeof BookOpen }> = {
  LESSON: {
    label: "Lesson",
    badge: "bg-sky-100 text-sky-800 dark:bg-sky-400/15 dark:text-sky-200",
    icon: BookOpen,
  },
  QUIZ: {
    label: "Quiz",
    badge: "bg-amber-100 text-amber-800 dark:bg-amber-400/15 dark:text-amber-200",
    icon: ClipboardList,
  },
  FLASHCARD: {
    label: "Flash Cards",
    badge: "bg-violet-100 text-violet-800 dark:bg-violet-400/15 dark:text-violet-200",
    icon: Layers,
  },
  QUESTION_BANK: {
    label: "Question Bank",
    badge: "bg-emerald-100 text-emerald-800 dark:bg-emerald-400/15 dark:text-emerald-200",
    icon: Database,
  },
  PRACTICAL: {
    label: "Coding Practical",
    badge: "bg-teal-100 text-teal-800 dark:bg-teal-400/15 dark:text-teal-200",
    icon: Code2,
  },
};

const FILTERS: Array<{ key: "ALL" | TrashItemType; label: string }> = [
  { key: "ALL", label: "All" },
  { key: "LESSON", label: "Lessons" },
  { key: "QUIZ", label: "Quizzes" },
  { key: "FLASHCARD", label: "Flash Cards" },
  { key: "QUESTION_BANK", label: "Question Banks" },
  { key: "PRACTICAL", label: "Coding Practicals" },
];

export default function TutorTrashPage() {
  const [items, setItems] = useState<TrashItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<"ALL" | TrashItemType>("ALL");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loadItems = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/tutor/trash", { cache: "no-store" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not load trash bin.");
      setItems(Array.isArray(data.items) ? data.items : []);
      setSelected(new Set());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load trash bin.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadItems();
  }, [loadItems]);

  const visibleItems = useMemo(
    () => (filter === "ALL" ? items : items.filter((item) => item.itemType === filter)),
    [filter, items],
  );

  const allSelected = visibleItems.length > 0 && visibleItems.every((item) => selected.has(item.id));

  function toggleOne(id: string) {
    setSelected((curr) => {
      const next = new Set(curr);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleAll() {
    if (allSelected) {
      setSelected(new Set());
    } else {
      setSelected(new Set(visibleItems.map((item) => item.id)));
    }
  }

  async function runAction(action: "restore" | "delete", ids: string[]) {
    if (ids.length === 0) return;
    if (action === "delete") {
      const ok = window.confirm(
        `Permanently delete ${ids.length} selected item${ids.length === 1 ? "" : "s"}? This cannot be undone.`,
      );
      if (!ok) return;
    }
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const res = await fetch("/api/tutor/trash", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, ids }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not complete action.");
      if (action === "restore") {
        const msg = `Restored ${data.restored ?? 0} item${data.restored === 1 ? "" : "s"}.`;
        setNotice(data.errors?.length ? `${msg} (${data.errors.join(" ")})` : msg);
      } else {
        setNotice(`Permanently deleted ${data.deleted ?? 0} item${data.deleted === 1 ? "" : "s"}.`);
      }
      await loadItems();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not complete action.");
    } finally {
      setBusy(false);
    }
  }

  const selectedIds = Array.from(selected);

  return (
    <main className="min-h-screen bg-[#f5f7f2] dark:bg-[#101a1a]">
      <header className="sticky top-0 z-20 border-b border-gray-200 bg-white/85 backdrop-blur-xl dark:border-white/10 dark:bg-[#172625]/90">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-2 text-sm font-semibold text-gray-600 hover:text-teal-700 dark:text-slate-300 dark:hover:text-teal-300"
          >
            <ArrowLeft className="h-4 w-4" /> Dashboard
          </Link>
          <span className="font-bold text-gray-900 dark:text-white">Trash Bin</span>
          <ThemeToggle />
        </div>
      </header>

      <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
        <section className="rounded-3xl border border-rose-300 bg-gradient-to-br from-rose-100 via-white to-amber-50 p-6 shadow-sm dark:border-white/10 dark:from-slate-800 dark:via-slate-800 dark:to-rose-950/30 sm:p-8">
          <p className="inline-flex items-center gap-2 text-xs font-extrabold uppercase tracking-[.16em] text-rose-700 dark:text-rose-300">
            <Trash2 className="h-4 w-4" /> Tutor Space
          </p>
          <h1 className="mt-2 text-3xl font-black tracking-tight text-gray-900 dark:text-white">Trash Bin</h1>
          <p className="mt-1.5 text-sm text-gray-600 dark:text-slate-300">
            Deleted lessons, quizzes, flash card decks, and question banks are held here until you restore them or confirm permanent deletion.
          </p>
        </section>

        {error && (
          <p className="rounded-2xl border border-red-300 bg-red-50 px-4 py-3 text-sm font-semibold text-red-700 dark:border-red-400/30 dark:bg-red-500/10 dark:text-red-200">
            {error}
          </p>
        )}
        {notice && (
          <p className="rounded-2xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800 dark:border-emerald-400/30 dark:bg-emerald-500/10 dark:text-emerald-200">
            {notice}
          </p>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            {FILTERS.map((f) => {
              const count = f.key === "ALL" ? items.length : items.filter((i) => i.itemType === f.key).length;
              const active = filter === f.key;
              return (
                <button
                  key={f.key}
                  type="button"
                  onClick={() => {
                    setFilter(f.key);
                    setSelected(new Set());
                  }}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                    active
                      ? "bg-teal-700 text-white dark:bg-teal-400 dark:text-slate-950"
                      : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-white/10 dark:bg-slate-800 dark:text-slate-300"
                  }`}
                >
                  {f.label} ({count})
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 dark:border-white/10 dark:bg-slate-800 dark:text-slate-200">
              <input type="checkbox" checked={allSelected} onChange={toggleAll} disabled={visibleItems.length === 0} />
              Select all
            </label>
            <button
              type="button"
              disabled={busy || selectedIds.length === 0}
              onClick={() => void runAction("restore", selectedIds)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-teal-800 disabled:opacity-50"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Restore selected ({selectedIds.length})
            </button>
            <button
              type="button"
              disabled={busy || selectedIds.length === 0}
              onClick={() => void runAction("delete", selectedIds)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-red-300 bg-red-50 px-3.5 py-1.5 text-xs font-bold text-red-700 hover:bg-red-100 disabled:opacity-50 dark:border-red-400/30 dark:bg-red-500/10 dark:text-red-200"
            >
              <Trash2 className="h-3.5 w-3.5" /> Delete permanently ({selectedIds.length})
            </button>
          </div>
        </div>

        <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-slate-800 sm:p-6">
          {loading ? (
            <div className="flex items-center justify-center gap-2 py-12 text-sm text-slate-500 dark:text-slate-400">
              <Loader2 className="h-5 w-5 animate-spin" /> Loading trash bin…
            </div>
          ) : visibleItems.length === 0 ? (
            <div className="py-12 text-center">
              <Trash2 className="mx-auto h-8 w-8 text-slate-400" />
              <p className="mt-2 font-semibold text-slate-700 dark:text-slate-200">The trash bin is empty.</p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Deleted lessons, quizzes, flash card decks, and question banks will appear here for safe recovery.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-white/10">
              {visibleItems.map((item) => {
                const meta = TYPE_META[item.itemType] ?? TYPE_META.LESSON;
                const Icon = meta.icon;
                const checked = selected.has(item.id);
                return (
                  <div
                    key={item.id}
                    className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <label className="flex min-w-0 cursor-pointer items-start gap-3">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleOne(item.id)}
                        className="mt-1 h-4 w-4 shrink-0"
                      />
                      <span className="min-w-0">
                        <span className="flex flex-wrap items-center gap-2">
                          <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${meta.badge}`}>
                            <Icon className="h-3 w-3" /> {meta.label}
                          </span>
                          <span className="truncate font-bold text-slate-900 dark:text-white">{item.title}</span>
                        </span>
                        <span className="mt-1 block text-xs text-slate-500 dark:text-slate-400">
                          {item.summary ? `${item.summary} · ` : ""}Deleted {new Date(item.deletedAt).toLocaleString()}
                        </span>
                      </span>
                    </label>
                    <div className="flex shrink-0 items-center gap-2 sm:pl-4">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void runAction("restore", [item.id])}
                        className="inline-flex items-center gap-1 rounded-lg border border-teal-300 bg-teal-50 px-3 py-1.5 text-xs font-bold text-teal-800 hover:bg-teal-100 disabled:opacity-50 dark:border-teal-400/30 dark:bg-teal-400/10 dark:text-teal-200"
                      >
                        <RotateCcw className="h-3.5 w-3.5" /> Restore
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void runAction("delete", [item.id])}
                        className="inline-flex items-center gap-1 rounded-lg border border-red-300 bg-red-50 px-3 py-1.5 text-xs font-bold text-red-700 hover:bg-red-100 disabled:opacity-50 dark:border-red-400/30 dark:bg-red-500/10 dark:text-red-200"
                      >
                        <Trash2 className="h-3.5 w-3.5" /> Delete permanently
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
