"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowLeft, ClipboardList, Trash2 } from "lucide-react";
import ThemeToggle from "@/components/ThemeToggle";

type DeletionLog = {
  id: string;
  email: string | null;
  role: string | null;
  method: string;
  deletedAt: string;
};

export default function DeletionLogsPage() {
  const [logs, setLogs] = useState<DeletionLog[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [deleting, setDeleting] = useState(false);
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);

  async function loadLogs() {
    try {
      const response = await fetch("/api/admin/deletion-logs");
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not load deletion records");
      setLogs(data.logs ?? []);
      setSelected(new Set());
    } catch (error) {
      setMessage({ text: error instanceof Error ? error.message : "Could not load deletion records", error: true });
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void loadLogs(); }, []);

  function toggle(id: string) {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  const allSelected = logs.length > 0 && selected.size === logs.length;

  function toggleAll() {
    setSelected(allSelected ? new Set() : new Set(logs.map((log) => log.id)));
  }

  async function deleteSelected() {
    const ids = Array.from(selected);
    if (ids.length === 0) return;
    if (!window.confirm(`Permanently delete ${ids.length} deletion record${ids.length === 1 ? "" : "s"}? This cannot be undone.`)) return;
    setDeleting(true);
    setMessage(null);
    try {
      const response = await fetch("/api/admin/deletion-logs", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not delete the selected records");
      setMessage({ text: `Deleted ${data.deleted} record${data.deleted === 1 ? "" : "s"}.`, error: false });
      await loadLogs();
    } catch (error) {
      setMessage({ text: error instanceof Error ? error.message : "Could not delete the selected records", error: true });
    } finally {
      setDeleting(false);
    }
  }

  return (
    <main className="min-h-screen bg-[#f5f7f2] dark:bg-[#101a1a]">
      <header className="sticky top-0 z-20 border-b border-gray-200 bg-white/85 backdrop-blur-xl dark:border-white/10 dark:bg-[#172625]/90"><div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6"><Link href="/dashboard" className="inline-flex items-center gap-2 text-sm font-semibold text-gray-600 hover:text-teal-700 dark:text-slate-300 dark:hover:text-teal-300"><ArrowLeft className="h-4 w-4" /> Dashboard</Link><span className="font-bold text-gray-900 dark:text-white">Deletion Records</span><ThemeToggle /></div></header>

      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
        <div className="mb-8"><p className="text-sm font-extrabold uppercase tracking-[.16em] text-teal-700 dark:text-teal-300">Accounts & access</p><h1 className="mt-1 text-3xl font-black tracking-tight text-gray-900 dark:text-white">Deletion Records</h1><p className="mt-2 text-base text-gray-600 dark:text-slate-300">Each record shows that an account was deleted. It holds the account email, role, the time of deletion and the method. Records are removed automatically 3 months after deletion. Select records to remove them sooner.</p></div>

        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2"><ClipboardList className="h-5 w-5 text-teal-700 dark:text-teal-300" /><h2 className="text-xl font-black text-gray-900 dark:text-white">Records</h2><span className="rounded-full bg-gray-200 px-2.5 py-0.5 text-sm font-bold text-gray-700 dark:bg-white/10 dark:text-slate-200">{logs.length}</span></div>
          <div className="flex items-center gap-3">
            <label className="inline-flex items-center gap-2 text-sm font-semibold text-gray-700 dark:text-slate-200"><input type="checkbox" checked={allSelected} disabled={logs.length === 0} onChange={toggleAll} className="h-4 w-4 rounded border-gray-300 text-teal-700 focus:ring-teal-500" />Select all</label>
            <button type="button" onClick={deleteSelected} disabled={deleting || selected.size === 0} className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 px-3 py-2.5 text-sm font-bold text-red-700 transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-red-300/20 dark:text-red-300 dark:hover:bg-red-300/10"><Trash2 className="h-4 w-4" />{deleting ? "Deleting…" : `Delete selected (${selected.size})`}</button>
          </div>
        </div>

        {message && <p className={`mb-4 rounded-xl px-4 py-3 text-sm font-medium ${message.error ? "bg-red-50 text-red-700 dark:bg-red-300/10 dark:text-red-200" : "bg-emerald-200 text-emerald-900 dark:bg-emerald-300/10 dark:text-emerald-200"}`} role="status" aria-live="polite">{message.text}</p>}

        {loading ? <p className="rounded-2xl bg-sky-200 p-8 text-center text-gray-700 dark:bg-slate-800 dark:text-slate-400">Loading records…</p> : logs.length === 0 ? <p className="rounded-2xl bg-sky-200 p-8 text-center text-gray-700 dark:bg-slate-800 dark:text-slate-400">No deletion records.</p> : <div className="space-y-2">{logs.map((log) => <label key={log.id} className="flex flex-wrap cursor-pointer items-center gap-4 rounded-2xl border border-violet-400 bg-violet-200 p-4 shadow-sm dark:border-white/10 dark:bg-slate-800"><input type="checkbox" checked={selected.has(log.id)} onChange={() => toggle(log.id)} className="h-4 w-4 rounded border-gray-300 text-teal-700 focus:ring-teal-500" /><span className="min-w-0 flex-1"><span className="block break-all text-sm font-semibold text-gray-900 dark:text-white">{log.email ?? "Email not recorded"}</span></span><span className="rounded-full bg-white/80 px-2.5 py-0.5 text-xs font-extrabold uppercase tracking-wide text-slate-800 dark:bg-white/10 dark:text-slate-200">{log.role ?? "Unknown role"}</span><span className="text-sm font-bold text-gray-700 dark:text-slate-400">{log.method}</span><span className="text-sm text-gray-700 dark:text-slate-400">{new Date(log.deletedAt).toLocaleString()}</span></label>)}</div>}
      </div>
    </main>
  );
}
