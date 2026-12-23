// Change history
// - 2026-12-23: Converted Deletion Records to a sortable table with student name and student ID columns plus search/filter controls for student name, student ID, and email.
// - 2026-12-23: Clarified that permanently deleting Deletion Records also deletes all saved classroom, activity, coins, and progress dependencies together.
"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { ArrowDown, ArrowLeft, ArrowUp, ArrowUpDown, ClipboardList, RotateCcw, Search, Trash2 } from "lucide-react";
import ThemeToggle from "@/components/ThemeToggle";

type DeletionLog = {
  id: string;
  email: string | null;
  name: string | null;
  studentId: string | null;
  role: string | null;
  method: string;
  deletedAt: string;
  hasSnapshot?: boolean;
  dependentCount?: number;
};

type SortField = "name" | "studentId" | "email" | "role" | "method" | "deletedAt";
type SortDirection = "asc" | "desc";

function SortableHeader({
  label,
  field,
  sortField,
  sortDirection,
  onSort,
}: {
  label: string;
  field: SortField;
  sortField: SortField;
  sortDirection: SortDirection;
  onSort: (field: SortField) => void;
}) {
  const active = sortField === field;
  const Icon = !active ? ArrowUpDown : sortDirection === "asc" ? ArrowUp : ArrowDown;
  return (
    <th
      scope="col"
      aria-sort={active ? (sortDirection === "asc" ? "ascending" : "descending") : "none"}
      className="whitespace-nowrap px-4 py-3 text-xs font-extrabold uppercase tracking-wide text-gray-700 dark:text-slate-200"
    >
      <button
        type="button"
        onClick={() => onSort(field)}
        title={`Sort by ${label.toLowerCase()}`}
        className={`inline-flex items-center gap-1.5 transition hover:text-teal-700 dark:hover:text-teal-300 ${active ? "text-teal-800 dark:text-teal-300" : ""}`}
      >
        {label}
        <Icon className="h-3.5 w-3.5" />
      </button>
    </th>
  );
}

export default function DeletionLogsPage() {
  const [logs, setLogs] = useState<DeletionLog[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [deleting, setDeleting] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);
  const [nameFilter, setNameFilter] = useState("");
  const [studentIdFilter, setStudentIdFilter] = useState("");
  const [emailFilter, setEmailFilter] = useState("");
  const [sortField, setSortField] = useState<SortField>("deletedAt");
  const [sortDirection, setSortDirection] = useState<SortDirection>("desc");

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

  function handleSort(field: SortField) {
    if (sortField === field) {
      setSortDirection((current) => (current === "asc" ? "desc" : "asc"));
    } else {
      setSortField(field);
      setSortDirection(field === "deletedAt" ? "desc" : "asc");
    }
  }

  function updateFilter(setter: (value: string) => void, value: string) {
    setter(value);
    setSelected(new Set());
  }

  function clearFilters() {
    setNameFilter("");
    setStudentIdFilter("");
    setEmailFilter("");
    setSelected(new Set());
  }

  const hasActiveFilters = Boolean(nameFilter.trim() || studentIdFilter.trim() || emailFilter.trim());

  const filteredLogs = useMemo(() => {
    const nameQuery = nameFilter.trim().toLowerCase();
    const studentIdQuery = studentIdFilter.trim().toLowerCase();
    const emailQuery = emailFilter.trim().toLowerCase();
    return logs.filter((log) => {
      if (nameQuery && !(log.name ?? "").toLowerCase().includes(nameQuery)) return false;
      if (studentIdQuery && !(log.studentId ?? "").toLowerCase().includes(studentIdQuery)) return false;
      if (emailQuery && !(log.email ?? "").toLowerCase().includes(emailQuery)) return false;
      return true;
    });
  }, [logs, nameFilter, studentIdFilter, emailFilter]);

  const sortedLogs = useMemo(() => {
    const direction = sortDirection === "asc" ? 1 : -1;
    return [...filteredLogs].sort((a, b) => {
      if (sortField === "deletedAt") {
        const aTime = Date.parse(a.deletedAt) || 0;
        const bTime = Date.parse(b.deletedAt) || 0;
        return (aTime - bTime) * direction;
      }
      const aValue = (a[sortField] ?? "").toLowerCase();
      const bValue = (b[sortField] ?? "").toLowerCase();
      const aEmpty = aValue.length === 0;
      const bEmpty = bValue.length === 0;
      if (aEmpty !== bEmpty) return aEmpty ? 1 : -1;
      return aValue.localeCompare(bValue, undefined, { numeric: true, sensitivity: "base" }) * direction;
    });
  }, [filteredLogs, sortField, sortDirection]);

  const allSelected = sortedLogs.length > 0 && sortedLogs.every((log) => selected.has(log.id));

  function toggleAll() {
    if (sortedLogs.length === 0) return;
    setSelected((current) => {
      const next = new Set(current);
      if (allSelected) {
        for (const log of sortedLogs) next.delete(log.id);
      } else {
        for (const log of sortedLogs) next.add(log.id);
      }
      return next;
    });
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
    const targets = logs.filter((log) => selected.has(log.id));
    const linked = targets.reduce((sum, log) => sum + (log.dependentCount ?? 0), 0);
    const linkedNote = linked > 0
      ? ` Their ${linked} saved linked record${linked === 1 ? "" : "s"} (classroom memberships, class rosters, coins, progress, activity, etc.) will be permanently deleted together.`
      : " Any saved linked account data will be permanently deleted together.";
    if (!window.confirm(`Permanently delete ${ids.length} deletion record${ids.length === 1 ? "" : "s"}? This cannot be undone.${linkedNote}`)) return;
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
      const purged = Number(data.deletedDependents ?? 0);
      const purgedNote = purged > 0 ? ` and ${purged} saved linked record${purged === 1 ? "" : "s"}` : " and their saved linked data";
      setMessage({ text: `Deleted ${data.deleted} deletion record${data.deleted === 1 ? "" : "s"}${purgedNote}.`, error: false });
      await loadLogs();
    } catch (error) {
      setMessage({ text: error instanceof Error ? error.message : "Could not delete the selected records", error: true });
    } finally {
      setDeleting(false);
    }
  }

  const busy = deleting || restoring;
  const inputClass = "w-full rounded-xl border border-gray-200 bg-gray-50 py-2 pl-9 pr-3 text-sm text-gray-900 outline-none transition focus:border-teal-500 focus:ring-2 focus:ring-teal-500/15 dark:border-white/10 dark:bg-white/5 dark:text-white";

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
            Each record shows a deleted account&apos;s student name, student ID, email, role, time of deletion, and method. Click <strong>Restore</strong> to recover an account — records with a saved snapshot restore the original profile, password, and dependent table records, while older records without a snapshot recreate the account with the default password configured in User Management (forced change on sign-in). Permanently deleting selected records also deletes all saved student dependencies such as classroom memberships, coins, progress, and activity records together. Records are removed automatically 3 months after deletion.
          </p>
        </div>

        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <ClipboardList className="h-5 w-5 text-teal-700 dark:text-teal-300" />
            <h2 className="text-xl font-black text-gray-900 dark:text-white">Records</h2>
            <span className="rounded-full bg-gray-200 px-2.5 py-0.5 text-sm font-bold text-gray-700 dark:bg-white/10 dark:text-slate-200">
              {hasActiveFilters ? `${sortedLogs.length} of ${logs.length}` : logs.length}
            </span>
            {selected.size > 0 && (
              <span className="text-sm font-semibold text-gray-600 dark:text-slate-300">{selected.size} selected</span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-3">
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

        <div className="mb-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-white/10 dark:bg-slate-800">
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="text-sm font-bold text-gray-700 dark:text-slate-300">
              Filter by student name
              <div className="relative mt-1.5">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                <input
                  value={nameFilter}
                  onChange={(event) => updateFilter(setNameFilter, event.target.value)}
                  placeholder="Search student name…"
                  aria-label="Filter deletion records by student name"
                  className={inputClass}
                />
              </div>
            </label>
            <label className="text-sm font-bold text-gray-700 dark:text-slate-300">
              Filter by student ID
              <div className="relative mt-1.5">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                <input
                  value={studentIdFilter}
                  onChange={(event) => updateFilter(setStudentIdFilter, event.target.value)}
                  placeholder="Search student ID…"
                  aria-label="Filter deletion records by student ID"
                  className={inputClass}
                />
              </div>
            </label>
            <label className="text-sm font-bold text-gray-700 dark:text-slate-300">
              Filter by email
              <div className="relative mt-1.5">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                <input
                  value={emailFilter}
                  onChange={(event) => updateFilter(setEmailFilter, event.target.value)}
                  placeholder="Search email…"
                  aria-label="Filter deletion records by student email"
                  className={inputClass}
                />
              </div>
            </label>
          </div>
          {hasActiveFilters && (
            <div className="mt-3 flex justify-end">
              <button
                type="button"
                onClick={clearFilters}
                className="rounded-lg border border-gray-200 px-2.5 py-1.5 text-xs font-bold text-gray-700 transition hover:bg-gray-50 dark:border-white/10 dark:text-slate-200 dark:hover:bg-white/5"
              >
                Clear filters
              </button>
            </div>
          )}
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
        ) : sortedLogs.length === 0 ? (
          <div className="rounded-2xl bg-sky-200 p-8 text-center text-gray-700 dark:bg-slate-800 dark:text-slate-400">
            <p>No deletion records match the student name, student ID, or email filters.</p>
            <button
              type="button"
              onClick={clearFilters}
              className="mt-3 rounded-xl border border-teal-600/30 bg-teal-700 px-3 py-2 text-sm font-bold text-white transition hover:bg-teal-800"
            >
              Clear filters
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-violet-400 bg-white shadow-sm dark:border-white/10 dark:bg-slate-800">
            <table className="min-w-[980px] w-full divide-y divide-gray-200 text-left text-sm dark:divide-white/10">
              <thead className="bg-violet-100 dark:bg-slate-900/60">
                <tr>
                  <th scope="col" className="w-10 px-4 py-3">
                    <input
                      type="checkbox"
                      checked={allSelected}
                      disabled={sortedLogs.length === 0 || busy}
                      onChange={toggleAll}
                      aria-label="Select all shown deletion records"
                      className="h-4 w-4 rounded border-gray-300 text-teal-700 focus:ring-teal-500"
                    />
                  </th>
                  <SortableHeader label="Student Name" field="name" sortField={sortField} sortDirection={sortDirection} onSort={handleSort} />
                  <SortableHeader label="Student ID" field="studentId" sortField={sortField} sortDirection={sortDirection} onSort={handleSort} />
                  <SortableHeader label="Email" field="email" sortField={sortField} sortDirection={sortDirection} onSort={handleSort} />
                  <SortableHeader label="Role" field="role" sortField={sortField} sortDirection={sortDirection} onSort={handleSort} />
                  <th scope="col" className="whitespace-nowrap px-4 py-3 text-xs font-extrabold uppercase tracking-wide text-gray-700 dark:text-slate-200">
                    Snapshot
                  </th>
                  <SortableHeader label="Method" field="method" sortField={sortField} sortDirection={sortDirection} onSort={handleSort} />
                  <SortableHeader label="Deleted At" field="deletedAt" sortField={sortField} sortDirection={sortDirection} onSort={handleSort} />
                  <th scope="col" className="whitespace-nowrap px-4 py-3 text-xs font-extrabold uppercase tracking-wide text-gray-700 dark:text-slate-200">
                    Action
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200 dark:divide-white/10">
                {sortedLogs.map((log) => (
                  <tr
                    key={log.id}
                    className={`transition ${selected.has(log.id) ? "bg-teal-100 dark:bg-teal-300/10" : "hover:bg-violet-50 dark:hover:bg-white/5"}`}
                  >
                    <td className="px-4 py-3">
                      <input
                        type="checkbox"
                        checked={selected.has(log.id)}
                        onChange={() => toggle(log.id)}
                        aria-label={`Select deletion record for ${log.email ?? log.studentId ?? log.id}`}
                        className="h-4 w-4 rounded border-gray-300 text-teal-700 focus:ring-teal-500"
                      />
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-semibold text-gray-900 dark:text-white">
                      {log.name ?? <span className="font-normal text-gray-500 dark:text-slate-400">Not recorded</span>}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-gray-800 dark:text-slate-200">
                      {log.studentId ?? <span className="text-gray-500 dark:text-slate-400">Not recorded</span>}
                    </td>
                    <td className="break-all px-4 py-3 font-semibold text-gray-900 dark:text-white">
                      {log.email ?? "Email not recorded"}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <span className="rounded-full bg-white/80 px-2.5 py-0.5 text-xs font-extrabold uppercase tracking-wide text-slate-800 dark:bg-white/10 dark:text-slate-200">
                        {log.role ?? "Unknown role"}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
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
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-sm font-bold text-gray-700 dark:text-slate-300">{log.method}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-sm text-gray-700 dark:text-slate-300">{new Date(log.deletedAt).toLocaleString()}</td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <button
                        type="button"
                        disabled={busy || !log.email}
                        onClick={() => void restoreIds([log.id])}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-teal-600/30 bg-teal-700 px-3 py-1.5 text-xs font-bold text-white transition hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        <RotateCcw className="h-3.5 w-3.5" /> Restore
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </main>
  );
}
