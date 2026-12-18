"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, RotateCcw, Trash2 } from "lucide-react";

type TrashItem = {
  id: string;
  title: string;
  description: string | null;
  estimatedMinutes: number;
  contentCount: number;
  categoryName: string | null;
  deletedAt: string;
};

type TrashCategory = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  brainBreakCount: number;
  deletedAt: string;
};

const fieldClass = "rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm dark:border-white/10 dark:bg-slate-800";

export default function TrashPage() {
  const [items, setItems] = useState<TrashItem[]>([]);
  const [categories, setCategories] = useState<TrashCategory[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [retentionDays, setRetentionDays] = useState(30);
  const [savedRetentionDays, setSavedRetentionDays] = useState(30);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; kind: "success" | "error" } | null>(null);

  const load = useCallback(async () => {
    const [response, categoryResponse] = await Promise.all([
      fetch("/api/admin/trash", { cache: "no-store" }),
      fetch("/api/admin/category-trash", { cache: "no-store" }),
    ]);
    if (!response.ok) {
      setMessage({ text: "Trashed lessons are unavailable right now. Refresh the page to try again.", kind: "error" });
      return;
    }
    const data = await response.json();
    setItems(data.items);
    setRetentionDays(data.retentionDays);
    setSavedRetentionDays(data.retentionDays);
    setSelected((current) => current.filter((id) => data.items.some((item: TrashItem) => item.id === id)));
    if (categoryResponse.ok) setCategories((await categoryResponse.json()).items);
  }, []);


  useEffect(() => {
    load();
  }, [load]);

  async function act(action: "restore" | "delete", ids: string[]) {
    if (ids.length === 0) return;
    if (action === "delete" && !window.confirm(`Permanently delete ${ids.length} lesson(s)? This cannot be undone.`)) return;
    setBusy(true);
    setMessage(null);
    try {
      const response = await fetch("/api/admin/trash", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, ids }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not update the trash");
      if (action === "restore") {
        const failed = data.failed.length;
        setMessage({
          text: failed
            ? `Restored ${data.restored} lesson(s). ${failed} could not be restored because their category no longer exists.`
            : `Restored ${data.restored} lesson(s). They are back in pending review.`,
          kind: failed ? "error" : "success",
        });
      } else {
        setMessage({ text: `Permanently deleted ${data.deleted} lesson(s).`, kind: "success" });
      }
      setSelected([]);
      await load();
    } catch (error) {
      setMessage({ text: error instanceof Error ? error.message : "Could not update the trash", kind: "error" });
    } finally {
      setBusy(false);
    }
  }

  async function actCategory(action: "restore" | "delete", id: string) {
    if (action === "delete" && !window.confirm("Permanently delete this category and its Brain Break challenges? This cannot be undone.")) return;
    setBusy(true);
    setMessage(null);
    try {
      const response = await fetch("/api/admin/category-trash", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, ids: [id] }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not update the category trash");
      setMessage({
        text: action === "restore" ? "Category restored. It is back in Content Management." : "Category permanently deleted.",
        kind: "success",
      });
      await load();
    } catch (error) {
      setMessage({ text: error instanceof Error ? error.message : "Could not update the category trash", kind: "error" });
    } finally {
      setBusy(false);
    }
  }

  async function saveRetention() {
    setBusy(true);
    setMessage(null);
    try {
      const response = await fetch("/api/admin/trash", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ retentionDays }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not save the retention period");
      setSavedRetentionDays(data.retentionDays);
      setRetentionDays(data.retentionDays);
      setMessage({ text: `Trashed lessons are now purged after ${data.retentionDays} day(s).`, kind: "success" });
    } catch (error) {
      setMessage({ text: error instanceof Error ? error.message : "Could not save the retention period", kind: "error" });
    } finally {
      setBusy(false);
    }
  }

  const allSelected = items.length > 0 && selected.length === items.length;

  return (
    <div className="min-h-screen bg-gray-50 p-6 dark:bg-[#101a1a]">
      <div className="mx-auto max-w-5xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-extrabold text-gray-900 dark:text-white">Trash</h1>
            <p className="text-sm text-gray-700 dark:text-slate-400">Rejected draft lessons and empty categories. Restore them or delete them permanently.</p>
          </div>
          <Link href="/dashboard" className="inline-flex items-center gap-2 rounded-xl border border-gray-200 bg-white px-3.5 py-2 text-sm font-semibold text-gray-600 dark:border-white/10 dark:bg-white/5 dark:text-slate-300">
            <ArrowLeft className="h-4 w-4" /> Dashboard
          </Link>
        </div>

        <div className="flex flex-wrap items-end gap-3 rounded-2xl bg-amber-200 p-4 shadow-sm dark:bg-slate-800">
          <label className="text-sm font-bold text-gray-700 dark:text-slate-400">
            Auto-purge after (days)
            <input type="number" min={1} max={3650} value={retentionDays} onChange={(event) => setRetentionDays(Number(event.target.value))} className={`${fieldClass} mt-1.5 block w-36`} />
          </label>
          <button type="button" onClick={saveRetention} disabled={busy || retentionDays === savedRetentionDays} className="rounded-xl bg-violet-700 px-4 py-2 text-sm font-bold text-white hover:bg-violet-800 disabled:opacity-50 dark:bg-violet-300 dark:text-slate-950">
            Save retention
          </button>
        </div>

        {message && (
          <p role="status" className={`rounded-xl p-3 text-sm font-semibold ${message.kind === "error" ? "bg-red-50 text-red-700 dark:bg-red-300/10 dark:text-red-200" : "bg-emerald-200 text-emerald-900 dark:bg-emerald-300/10 dark:text-emerald-200"}`}>
            {message.text}
          </p>
        )}

        <div className="flex flex-wrap items-center gap-3">
          <label className="inline-flex items-center gap-2 text-sm font-semibold text-gray-700 dark:text-slate-200">
            <input type="checkbox" aria-label="Select all trashed lessons" checked={allSelected} disabled={items.length === 0} onChange={(event) => setSelected(event.target.checked ? items.map((item) => item.id) : [])} className="h-4 w-4 rounded border-gray-300" />
            Select all
          </label>
          <button type="button" onClick={() => act("restore", selected)} disabled={busy || selected.length === 0} className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-3.5 py-2 text-sm font-bold text-white hover:bg-emerald-800 disabled:opacity-50">
            <RotateCcw className="h-4 w-4" />Restore selected ({selected.length})
          </button>
          <button type="button" onClick={() => act("delete", selected)} disabled={busy || selected.length === 0} className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 px-3.5 py-2 text-sm font-bold text-red-700 hover:bg-red-50 disabled:opacity-50 dark:border-red-300/20 dark:text-red-300">
            <Trash2 className="h-4 w-4" />Delete selected
          </button>
        </div>

        {items.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-gray-300 bg-white/60 p-10 text-center text-gray-700 dark:border-white/15 dark:bg-white/5 dark:text-slate-400">The trash is empty.</p>
        ) : (
          <ul className="divide-y divide-gray-100 overflow-hidden rounded-2xl bg-rose-200 shadow-sm dark:divide-white/10 dark:bg-slate-800">
            {items.map((item) => (
              <li key={item.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
                <input type="checkbox" aria-label={`Select ${item.title}`} checked={selected.includes(item.id)} onChange={(event) => setSelected((current) => event.target.checked ? [...current, item.id] : current.filter((id) => id !== item.id))} className="h-4 w-4 shrink-0 rounded border-gray-300" />
                <div className="min-w-0 flex-1">
                  <h3 className="font-bold text-gray-900 dark:text-white">{item.title}</h3>
                  <p className="text-sm text-gray-700 dark:text-slate-400">
                    {item.categoryName ?? "Category removed"} · {item.contentCount} block(s) · {item.estimatedMinutes} min · Deleted {new Date(item.deletedAt).toLocaleString()}
                  </p>
                </div>
                <div className="flex shrink-0 gap-2">
                  <button type="button" onClick={() => act("restore", [item.id])} disabled={busy} className="rounded-xl border border-emerald-400 px-3 py-1.5 text-sm font-bold text-emerald-700 hover:bg-emerald-100 disabled:opacity-50 dark:border-emerald-300/20 dark:text-emerald-300">Restore</button>
                  <button type="button" onClick={() => act("delete", [item.id])} disabled={busy} className="rounded-xl border border-red-200 px-3 py-1.5 text-sm font-bold text-red-700 hover:bg-red-50 disabled:opacity-50 dark:border-red-300/20 dark:text-red-300">Delete</button>
                </div>
              </li>
            ))}
          </ul>
        )}

        <section aria-labelledby="trashed-categories-title" className="space-y-3">
          <h2 id="trashed-categories-title" className="text-lg font-bold text-gray-900 dark:text-white">Trashed categories</h2>
          <p className="text-sm text-gray-700 dark:text-slate-400">Categories with no lessons were moved here automatically. They are never purged automatically.</p>
          {categories.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-gray-300 bg-white/60 p-6 text-center text-gray-700 dark:border-white/15 dark:bg-white/5 dark:text-slate-400">No trashed categories.</p>
          ) : (
            <ul className="divide-y divide-gray-100 overflow-hidden rounded-2xl bg-rose-200 shadow-sm dark:divide-white/10 dark:bg-slate-800">
              {categories.map((category) => (
                <li key={category.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
                  <div className="min-w-0 flex-1">
                    <h3 className="font-bold text-gray-900 dark:text-white">{category.name}</h3>
                    <p className="text-sm text-gray-700 dark:text-slate-400">
                      {category.slug || "no slug"} · {category.brainBreakCount} Brain Break challenge(s) · Deleted {new Date(category.deletedAt).toLocaleString()}
                    </p>
                  </div>
                  <div className="flex shrink-0 gap-2">
                    <button type="button" onClick={() => actCategory("restore", category.id)} disabled={busy} className="rounded-xl border border-emerald-400 px-3 py-1.5 text-sm font-bold text-emerald-700 hover:bg-emerald-100 disabled:opacity-50 dark:border-emerald-300/20 dark:text-emerald-300">Restore</button>
                    <button type="button" onClick={() => actCategory("delete", category.id)} disabled={busy} className="rounded-xl border border-red-200 px-3 py-1.5 text-sm font-bold text-red-700 hover:bg-red-50 disabled:opacity-50 dark:border-red-300/20 dark:text-red-300">Delete</button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
