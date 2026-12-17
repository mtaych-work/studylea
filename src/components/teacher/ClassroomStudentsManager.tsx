// Change history
// - 2026-12-17: Removed teacher CSV import and account creation/editing; teachers now search the administrator-managed student directory to assign existing students to their classroom, and can block, unblock, or remove them from this classroom.
// - 2026-12-17: Fixed import result panel and skipped-row colors for dark mode so the summary and error messages stay readable.
// - 2026-12-17: Renamed classroom removal buttons to "Remove" to clarify teachers remove students from a classroom without deleting the student account.
// - 2026-12-17: Added duplicate Student ID prompts with overwrite or reject choices for CSV import and manual add.
// - 2026-12-17: Add student form now uses Student ID, Name, auto-generated greyed-out email, and default password.
// - 2026-12-17: Added multi-select checkboxes with bulk block and bulk delete actions on the student list.
// - 2026-12-17: Created dedicated classroom student list management page component with CSV import, add, edit, block, and remove actions.

"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Ban, CheckCircle2, Search, Trash2, UserPlus, Users, X } from "lucide-react";
import ThemeToggle from "@/components/ThemeToggle";

type Member = {
  id: string;
  role: string;
  status: string;
  user: { id: string; name: string | null; email: string; studentId: string | null; role: string; mustChangePassword?: boolean };
};

type DirectoryStudent = {
  id: string;
  name: string | null;
  studentId: string | null;
  email: string;
};

type Classroom = {
  id: string;
  name: string;
  subject: string;
  description: string | null;
  members: Member[];
};

async function requestJson(url: string, options?: RequestInit) {
  const response = await fetch(url, {
    ...options,
    headers: { "Content-Type": "application/json", ...(options?.headers || {}) },
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(typeof data.error === "string" ? data.error : "Request failed.");
  }
  return data;
}

/**
 * Teacher classroom student manager.
 * Teachers assign existing student accounts (managed by an administrator) to
 * their classroom, then block, unblock, or remove those students for this class.
 */
export default function ClassroomStudentsManager({ classroomId }: { classroomId: string }) {
  const [classroom, setClassroom] = useState<Classroom | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const [directory, setDirectory] = useState<DirectoryStudent[]>([]);
  const [directoryLoading, setDirectoryLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  /**
   * Reloads the classroom detail (including members) from the teacher API.
   * Also prunes any selected membership IDs that no longer exist.
   */
  async function load() {
    try {
      setLoading(true);
      const data = await requestJson(`/api/teacher/classrooms/${classroomId}`);
      const loaded = (data.classroom || null) as Classroom | null;
      setClassroom(loaded);
      setSelectedIds((current) => loaded
        ? current.filter((id) => loaded.members.some((member) => member.id === id && member.role === "STUDENT"))
        : []);
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load the student list.");
    } finally {
      setLoading(false);
    }
  }

  /**
   * Searches admin-managed student accounts that are not yet in this classroom.
   * Called on first render and whenever the search term changes.
   */
  async function loadDirectory(query: string) {
    try {
      setDirectoryLoading(true);
      const data = await requestJson(`/api/teacher/classrooms/${classroomId}/available-students?q=${encodeURIComponent(query)}`);
      setDirectory((data.students || []) as DirectoryStudent[]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load student accounts.");
    } finally {
      setDirectoryLoading(false);
    }
  }

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [classroomId]);

  // Debounce directory search so typing does not trigger a request per keystroke.
  useEffect(() => {
    const timer = setTimeout(() => {
      void loadDirectory(searchQuery.trim());
    }, 250);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [classroomId, searchQuery, classroom?.members.length]);

  const students = classroom ? classroom.members.filter((member) => member.role === "STUDENT") : [];
  const allSelected = students.length > 0 && students.every((member) => selectedIds.includes(member.id));

  function toggleSelect(id: string) {
    setSelectedIds((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id]);
  }

  function toggleSelectAll() {
    if (allSelected) setSelectedIds([]);
    else setSelectedIds(students.map((member) => member.id));
  }

  /**
   * Assigns an existing admin-managed student account to this classroom.
   */
  async function assignStudent(student: DirectoryStudent) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await requestJson(`/api/teacher/classrooms/${classroomId}/members`, {
        method: "POST",
        body: JSON.stringify({ userId: student.id }),
      });
      setNotice(`${student.name || student.studentId || student.email} assigned to this classroom.`);
      await load();
      await loadDirectory(searchQuery.trim());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not assign the student.");
    } finally {
      setBusy(false);
    }
  }

  async function toggleBlock(member: Member) {
    const nextStatus = member.status === "BLOCKED" ? "ACTIVE" : "BLOCKED";
    setBusy(true);
    setError("");
    try {
      await requestJson(`/api/teacher/classrooms/${classroomId}/members/${member.id}`, {
        method: "PATCH",
        body: JSON.stringify({ status: nextStatus }),
      });
      setNotice(nextStatus === "BLOCKED" ? "Student blocked." : "Student unblocked.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update student.");
    } finally {
      setBusy(false);
    }
  }

  async function removeStudent(member: Member) {
    if (!classroom) return;
    if (!window.confirm(`Remove ${member.user.name || member.user.email} from "${classroom.name}"? Their student account will remain.`)) return;
    setBusy(true);
    setError("");
    try {
      await requestJson(`/api/teacher/classrooms/${classroomId}/members/${member.id}`, { method: "DELETE" });
      setNotice("Student removed from classroom. Their account still exists.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not remove student.");
    } finally {
      setBusy(false);
    }
  }

  async function bulkSetStatus(status: "BLOCKED" | "ACTIVE") {
    if (selectedIds.length === 0) return;
    setBusy(true);
    setError("");
    try {
      const data = await requestJson(`/api/teacher/classrooms/${classroomId}/members/bulk`, {
        method: "POST",
        body: JSON.stringify({ action: status === "BLOCKED" ? "BLOCK" : "UNBLOCK", memberIds: selectedIds }),
      });
      const count = Number(data.updated ?? 0);
      setNotice(status === "BLOCKED"
        ? `${count} ${count === 1 ? "student" : "students"} blocked.`
        : `${count} ${count === 1 ? "student" : "students"} unblocked.`);
      setSelectedIds([]);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update the selected students.");
    } finally {
      setBusy(false);
    }
  }

  async function bulkRemove() {
    if (!classroom || selectedIds.length === 0) return;
    if (!window.confirm(`Remove ${selectedIds.length} selected ${selectedIds.length === 1 ? "student" : "students"} from "${classroom.name}"? Their accounts will remain.`)) return;
    setBusy(true);
    setError("");
    try {
      const data = await requestJson(`/api/teacher/classrooms/${classroomId}/members/bulk`, {
        method: "POST",
        body: JSON.stringify({ action: "DELETE", memberIds: selectedIds }),
      });
      const count = Number(data.deleted ?? 0);
      setNotice(`${count} ${count === 1 ? "student" : "students"} removed from classroom.`);
      setSelectedIds([]);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not remove the selected students.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="min-h-screen bg-[#f5f7f2] dark:bg-[#101a1a]">
      <header className="sticky top-0 z-20 border-b border-gray-200 bg-white/85 backdrop-blur-xl dark:border-white/10 dark:bg-[#172625]/90">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-3 px-4 sm:px-6">
          <Link href="/teacher/classrooms/management" className="inline-flex items-center gap-2 text-sm font-semibold text-gray-600 hover:text-teal-700 dark:text-slate-300 dark:hover:text-teal-300">
            <ArrowLeft className="h-4 w-4" /> Classroom Management
          </Link>
          <span className="font-bold text-gray-900 dark:text-white">Student List</span>
          <ThemeToggle />
        </div>
      </header>

      <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
        <section className="mb-6 rounded-3xl border border-teal-400 bg-gradient-to-br from-teal-100 via-white to-cyan-100 p-6 dark:border-teal-300/15 dark:from-[#153d37] dark:via-slate-800 dark:to-[#153444]">
          <p className="text-sm font-extrabold uppercase tracking-[.16em] text-teal-900 dark:text-teal-300">Classroom students</p>
          <h1 className="mt-1 text-3xl font-black tracking-tight text-gray-900 dark:text-white">{classroom ? classroom.name : "Student List"}</h1>
          {classroom && (
            <p className="mt-1 text-sm font-semibold text-teal-900 dark:text-teal-200">
              Module Code: {classroom.subject} · {students.length} {students.length === 1 ? "student" : "students"}
            </p>
          )}
          <p className="mt-2 max-w-2xl text-sm text-gray-700 dark:text-slate-300">
            Assign existing student accounts to this classroom, block or unblock access, and remove students from this classroom.
            Student accounts, CSV imports, and account deletion are handled by an administrator.
          </p>
        </section>

        {loading ? (
          <p className="rounded-2xl bg-white p-6 text-sm text-slate-600 shadow-sm dark:bg-slate-800 dark:text-slate-300">Loading student list…</p>
        ) : !classroom ? (
          <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-sm font-semibold text-red-700">
            {error || "Classroom not found."}
          </div>
        ) : (
          <div className="space-y-5">
            {error && <p className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-semibold text-red-700 dark:border-red-300/20 dark:bg-red-950/40 dark:text-red-200">{error}</p>}
            {notice && (
              <div className="flex items-start justify-between gap-3 rounded-xl border border-teal-200 bg-teal-50 p-3 text-sm font-semibold text-teal-900 dark:border-teal-300/20 dark:bg-teal-300/10 dark:text-teal-100">
                <span>{notice}</span>
                <button type="button" onClick={() => setNotice("")} aria-label="Dismiss"><X className="h-4 w-4" /></button>
              </div>
            )}

            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-slate-800">
              <h2 className="mb-4 flex items-center gap-2 text-lg font-black text-navy dark:text-white"><Users className="h-5 w-5" /> Assigned students</h2>

              {students.length === 0 ? (
                <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-500 dark:bg-white/5 dark:text-slate-400">No students in this classroom yet. Assign a student from the list below.</p>
              ) : (
                <div className="overflow-hidden rounded-xl border border-slate-200 dark:border-white/10">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50/70 px-3 py-2 dark:border-white/10 dark:bg-white/5">
                    <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-600 dark:text-slate-300">
                      <input type="checkbox" checked={allSelected} onChange={toggleSelectAll} disabled={busy} className="h-4 w-4 rounded border-slate-300 accent-teal-700" />
                      Select all ({students.length})
                    </label>
                    {selectedIds.length > 0 && (
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">{selectedIds.length} selected</span>
                        <button type="button" onClick={() => bulkSetStatus("BLOCKED")} disabled={busy} className="inline-flex items-center gap-1 rounded-lg border border-amber-200 px-2.5 py-1.5 text-xs font-bold text-amber-800 hover:bg-amber-50 disabled:opacity-50 dark:border-amber-300/30 dark:text-amber-200 dark:hover:bg-amber-300/10"><Ban className="h-3.5 w-3.5" /> Block selected</button>
                        <button type="button" onClick={() => bulkSetStatus("ACTIVE")} disabled={busy} className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 px-2.5 py-1.5 text-xs font-bold text-emerald-800 hover:bg-emerald-50 disabled:opacity-50 dark:border-emerald-300/30 dark:text-emerald-200 dark:hover:bg-emerald-300/10"><CheckCircle2 className="h-3.5 w-3.5" /> Unblock selected</button>
                        <button type="button" onClick={bulkRemove} disabled={busy} className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2.5 py-1.5 text-xs font-bold text-red-700 hover:bg-red-50 disabled:opacity-50 dark:border-red-300/30 dark:text-red-200 dark:hover:bg-red-300/10"><Trash2 className="h-3.5 w-3.5" /> Remove selected</button>
                      </div>
                    )}
                  </div>
                  <ul className="divide-y divide-slate-100 dark:divide-white/10">
                    {students.map((member) => (
                      <li key={member.id} className="flex flex-wrap items-center justify-between gap-3 p-3">
                        <div className="flex min-w-0 items-start gap-3">
                          <input type="checkbox" checked={selectedIds.includes(member.id)} onChange={() => toggleSelect(member.id)} disabled={busy} aria-label={`Select ${member.user.name || member.user.email}`} className="mt-1 h-4 w-4 shrink-0 rounded border-slate-300 accent-teal-700" />
                          <div className="min-w-0">
                            <p className="truncate text-sm font-bold text-slate-900 dark:text-white">{member.user.name || "Unnamed student"}</p>
                            <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                              {member.user.studentId
                                ? `Student ID: ${member.user.studentId} · ${member.user.email}`
                                : member.user.email}
                            </p>
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${member.status === "BLOCKED" ? "bg-red-100 text-red-700 dark:bg-red-300/15 dark:text-red-200" : "bg-emerald-100 text-emerald-700 dark:bg-emerald-300/15 dark:text-emerald-200"}`}>{member.status === "BLOCKED" ? "Blocked" : "Active"}</span>
                          <button type="button" onClick={() => toggleBlock(member)} disabled={busy} className="inline-flex items-center gap-1 rounded-lg border border-amber-200 px-2.5 py-1.5 text-xs font-bold text-amber-800 hover:bg-amber-50 disabled:opacity-50 dark:border-amber-300/30 dark:text-amber-200 dark:hover:bg-amber-300/10">
                            {member.status === "BLOCKED" ? <><CheckCircle2 className="h-3.5 w-3.5" /> Unblock</> : <><Ban className="h-3.5 w-3.5" /> Block</>}
                          </button>
                          <button type="button" onClick={() => removeStudent(member)} disabled={busy} className="rounded-lg border border-red-200 px-2.5 py-1.5 text-xs font-bold text-red-700 hover:bg-red-50 disabled:opacity-50 dark:border-red-300/30 dark:text-red-200 dark:hover:bg-red-300/10">Remove</button>
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </section>

            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-slate-800">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="flex items-center gap-2 text-lg font-black text-navy dark:text-white"><UserPlus className="h-5 w-5" /> Assign students</h2>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Search student accounts created by an administrator and assign them to this classroom.</p>
                </div>
              </div>

              <label className="relative block">
                <span className="sr-only">Search student accounts</span>
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(event) => setSearchQuery(event.target.value)}
                  placeholder="Search by name, Student ID, or email"
                  className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-9 pr-3 text-sm text-slate-900 outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/15 dark:border-white/10 dark:bg-slate-900 dark:text-white"
                />
              </label>

              <div className="mt-4">
                {directoryLoading ? (
                  <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-500 dark:bg-white/5 dark:text-slate-400">Loading student accounts…</p>
                ) : directory.length === 0 ? (
                  <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-500 dark:bg-white/5 dark:text-slate-400">
                    {searchQuery.trim()
                      ? "No matching student accounts are available to assign."
                      : "No unassigned student accounts found. Ask an administrator to create or import students."}
                  </p>
                ) : (
                  <ul className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 dark:divide-white/10 dark:border-white/10">
                    {directory.map((student) => (
                      <li key={student.id} className="flex flex-wrap items-center justify-between gap-3 p-3">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-bold text-slate-900 dark:text-white">{student.name || "Unnamed student"}</p>
                          <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                            {student.studentId ? `Student ID: ${student.studentId} · ${student.email}` : student.email}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => assignStudent(student)}
                          disabled={busy}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-teal-800 disabled:opacity-50"
                        >
                          <UserPlus className="h-3.5 w-3.5" /> Assign
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </section>
          </div>
        )}
      </div>
    </main>
  );
}
