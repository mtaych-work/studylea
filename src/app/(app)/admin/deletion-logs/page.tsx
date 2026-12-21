"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowLeft, ClipboardList, RotateCcw, Trash2 } from "lucide-react";
import ThemeToggle from "@/components/ThemeToggle";

type DeletionLog = {
  id: string;
  email: string | null;
  role: string | null;
  method: string;
  deletedAt: string;
  hasSnapshot?: boolean;
  dependentCount?: number;
};

export default function DeletionLogsPage() {
  const [logs, setLogs] = useState<DeletionLog[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [deleting, setDeleting] = useState(false);
  const [restoring, setRestoring] = useState(false);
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

  async function restoreIds(ids: string[]) {
    if (ids.length === 0) return;
    const targets = logs.filter((l) => ids.includes(l.id));
    const basicCount = targets.filter((l) => !l.hasSnapshot).length;
    const confirmMsg =
      basicCount > 0
        ? `Restore ${ids.length} account${ids.length === 1 ? "" : "s"}?\n\n${basicCount} older record${basicCount === 1 ? " has" : "s have"} no saved snapshot and will be recreated with the configured default password (must change on sign-in).`
        : `Restore ${ids.length} account${ids.length === 1 ? "" : "s"} along with their saved profile, password, and linked records?`;
    if (!window.confirm(confirmMsg)) return;

    setRestoring(true);
    setMessage(null);
    try {
      const response = await fetch("/api/admin/deletion-logs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not restore the selected accounts");

      const parts: string[] = [];
      if (data.restoredFull > 0) parts.push(`${data.restoredFull} restored from snapshot`);
      if (data.restoredDependents > 0) parts.push(`${data.restoredDependents} linked record(s) restored`);
      if (data.restoredBasic > 0) parts.push(`${data.restoredBasic} recreated (default password: ${data.defaultPasswordUsed || "configured default"}, must change on login)`);
      if (Array.isArray(data.skipped) && data.skipped.length > 0) {
        parts.push(
          `skipped ${data.skipped.length}: ${data.skipped.map((s: { email: string; reason: string }) => `${s.email} (${s.reason})`).join(", ")}`,
        );
      }
      setMessage({
        text: parts.join(" · ") || "No accounts were restored.",
        error: data.restoredFull === 0 && data.restoredBasic === 0,
      });
      await loadLogs();
    } catch (error) {
      setMessage({ text: error instanceof Error ? error.message : "Could not restore the selected accounts", error: true });
    } finally {
      setRestoring(false);
    }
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

  const busy = deleting || restoring;

  return (
    <main className="min-h-screen bg-[#f5f7f2] dark:bg-[#101a1a]">
      <header className="sticky top-0 z-20 border-b border-gray-200 bg-white/85 backdrop-blur-xl dark:border-white/10 dark:bg-[#172625]/90">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Link href="/dashboard" className="inline-flex items-center gap-2 text-sm font-semibold text-gray-600 hover:text-teal-700 dark:text-slate-300 dark:hover:text-teal-300">
            <ArrowLeft className="h-4 w-4" /> Dashboard
          </Link>
          <span className="font-bold text-gray-900 dark:text-white">Deletion Records</span>
          <ThemeToggle />
        </div>
      </header>

      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
        <div className="mb-8">
          <p className="text-sm font-extrabold uppercase tracking-[.16em] text-teal-700 dark:text-teal-300">Accounts &amp; access</p>
          <h1 className="mt-1 text-3xl font-black tracking-tight text-gray-900 dark:text-white">Deletion Records</h1>
          <p className="mt-2 text-base text-gray-600 dark:text-slate-300">
            Each record shows a deleted account&apos;s email, role, time of deletion, and method. Click <strong>Restore</strong> to recover an account — records with a saved snapshot restore the original profile, password, and dependent table records, while older records without a snapshot recreate the account with the default password configured in User Management (forced change on sign-in). Records are removed automatically 3 months after deletion.
          </p>
        </div>

        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <ClipboardList className="h-5 w-5 text-teal-700 dark:text-teal-300" />
            <h2 className="text-xl font-black text-gray-900 dark:text-white">Records</h2>
            <span className="rounded-full bg-gray-200 px-2.5 py-0.5 text-sm font-bold text-gray-700 dark:bg-white/10 dark:text-slate-200">{logs.length}</span>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex items-center gap-2 text-sm font-semibold text-gray-700 dark:text-slate-200">
              <input type="checkbox" checked={allSelected} disabled={logs.length === 0 || busy} onChange={toggleAll} className="h-4 w-4 rounded border-gray-300 text-teal-700 focus:ring-teal-500" />
              Select all
            </label>
            <button
              type="button"
              onClick={() => void restoreIds(Array.from(selected))}
              disabled={busy || selected.size === 0}
              className="inline-flex items-center gap-1.5 rounded-xl border border-teal-500/40 bg-teal-700 px-3 py-2.5 text-sm font-bold text-white transition hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <RotateCcw className="h-4 w-4" />
              {restoring ? "Restoring…" : `Restore selected (${selected.size})`}
            </button>
            <button
              type="button"
              onClick={deleteSelected}
              disabled={busy || selected.size === 0}
              className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 px-3 py-2.5 text-sm font-bold text-red-700 transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-red-300/20 dark:text-red-300 dark:hover:bg-red-300/10"
            >
              <Trash2 className="h-4 w-4" />
              {deleting ? "Deleting…" : `Delete selected (${selected.size})`}
            </button>
          </div>
        </div>

        {message && (
          <p
            className={`mb-4 rounded-xl px-4 py-3 text-sm font-medium ${message.error ? "bg-red-50 text-red-700 dark:bg-red-300/10 dark:text-red-200" : "bg-emerald-200 text-emerald-900 dark:bg-emerald-300/10 dark:text-emerald-200"}`}
            role="status"
            aria-live="polite"
          >
            {message.text}
          </p>
        )}

        {loading ? (
          <p className="rounded-2xl bg-sky-200 p-8 text-center text-gray-700 dark:bg-slate-800 dark:text-slate-400">Loading records…</p>
        ) : logs.length === 0 ? (
          <p className="rounded-2xl bg-sky-200 p-8 text-center text-gray-700 dark:bg-slate-800 dark:text-slate-400">No deletion records.</p>
        ) : (
          <div className="space-y-2">
            {logs.map((log) => (
              <div
                key={log.id}
                className="flex flex-wrap items-center gap-3 rounded-2xl border border-violet-400 bg-violet-200 p-4 shadow-sm dark:border-white/10 dark:bg-slate-800"
              >
                <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-3">
                  <input
                    type="checkbox"
                    checked={selected.has(log.id)}
                    onChange={() => toggle(log.id)}
                    className="h-4 w-4 shrink-0 rounded border-gray-300 text-teal-700 focus:ring-teal-500"
                  />
                  <span className="min-w-0 flex-1 break-all text-sm font-semibold text-gray-900 dark:text-white">
                    {log.email ?? "Email not recorded"}
                  </span>
                </label>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                    log.hasSnapshot
                      ? "bg-teal-100 text-teal-900 dark:bg-teal-400/20 dark:text-teal-200"
                      : "bg-amber-100 text-amber-900 dark:bg-amber-400/20 dark:text-amber-200"
                  }`}
                >
                  {log.hasSnapshot
                    ? log.dependentCount && log.dependentCount > 0
                      ? `Full snapshot (${log.dependentCount} linked)`
                      : "Full snapshot"
                    : "Basic restore"}
                </span>
                <span className="rounded-full bg-white/80 px-2.5 py-0.5 text-xs font-extrabold uppercase tracking-wide text-slate-800 dark:bg-white/10 dark:text-slate-200">
                  {log.role ?? "Unknown role"}
                </span>
                <span className="text-sm font-bold text-gray-700 dark:text-slate-400">{log.method}</span>
                <span className="text-sm text-gray-700 dark:text-slate-400">{new Date(log.deletedAt).toLocaleString()}</span>
                <button
                  type="button"
                  disabled={busy || !log.email}
                  onClick={() => void restoreIds([log.id])}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-teal-600/30 bg-teal-700 px-3 py-1.5 text-xs font-bold text-white transition hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <RotateCcw className="h-3.5 w-3.5" /> Restore
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </main>
  );
}
