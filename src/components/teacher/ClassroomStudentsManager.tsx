// Change history
// - 2026-12-17: Added duplicate Student ID prompts with overwrite or reject choices for CSV import and manual add.
// - 2026-12-17: Add student form now uses Student ID, Name, auto-generated greyed-out email, and default password.
// - 2026-12-17: Added multi-select checkboxes with bulk block and bulk delete actions on the student list.
// - 2026-12-17: Created dedicated classroom student list management page component with CSV import, add, edit, block, and remove actions.

"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Ban, CheckCircle2, FileUp, Trash2, UserPlus, Users, X } from "lucide-react";
import ThemeToggle from "@/components/ThemeToggle";

type Member = {
  id: string;
  role: string;
  status: string;
  user: { id: string; name: string | null; email: string; studentId: string | null; role: string; mustChangePassword?: boolean };
};

type ImportDuplicate = {
  row: number;
  studentId: string;
  name: string;
  existingName: string | null;
  existingEmail: string;
  alreadyMember: boolean;
};

type ImportReport = {
  total: number;
  created: number;
  linked: number;
  overwritten: number;
  rejected: number;
  alreadyMember: number;
  failed: number;
  temporaryPassword: string;
  errors: { row: number; studentId?: string; message: string }[];
  duplicates?: ImportDuplicate[];
};

type ManualDuplicate = {
  studentId: string;
  name: string | null;
  email: string;
  alreadyMember: boolean;
};

type Classroom = {
  id: string;
  name: string;
  subject: string;
  description: string | null;
  gradeRange: string | null;
  members: Member[];
};

type StudentForm = { studentId: string; name: string; email: string; password: string };

const emptyStudentForm: StudentForm = { studentId: "", name: "", email: "", password: "" };

function previewStudentEmail(studentId: string) {
  const slug = studentId.trim().toLowerCase().replace(/[^a-z0-9._-]/g, "-").replace(/^-+|-+$/g, "");
  return slug ? `${slug}@studylea.com` : "";
}

type ApiError = Error & { status?: number; code?: string; data?: { duplicate?: ManualDuplicate } };

async function requestJson(url: string, options?: RequestInit) {
  const response = await fetch(url, {
    ...options,
    headers: { "Content-Type": "application/json", ...(options?.headers || {}) },
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const err = new Error(data.error || "Request failed.") as ApiError;
    err.status = response.status;
    err.code = typeof data.code === "string" ? data.code : undefined;
    err.data = data;
    throw err;
  }
  return data;
}

export default function ClassroomStudentsManager({ classroomId }: { classroomId: string }) {
  const [classroom, setClassroom] = useState<Classroom | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const [studentModal, setStudentModal] = useState<{ member?: Member } | null>(null);
  const [studentForm, setStudentForm] = useState<StudentForm>(emptyStudentForm);
  const [studentDuplicate, setStudentDuplicate] = useState<{ existing: ManualDuplicate; studentId: string; name: string; password: string } | null>(null);

  const [importModalOpen, setImportModalOpen] = useState(false);
  const [importFile, setImportFile] = useState<File | null>(null);
  const [importResult, setImportResult] = useState<ImportReport | null>(null);
  const [importDuplicates, setImportDuplicates] = useState<ImportDuplicate[] | null>(null);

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

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [classroomId]);

  const students = classroom ? classroom.members.filter((member) => member.role === "STUDENT") : [];
  const allSelected = students.length > 0 && students.every((member) => selectedIds.includes(member.id));

  function toggleSelect(id: string) {
    setSelectedIds((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id]);
  }

  function toggleSelectAll() {
    if (allSelected) setSelectedIds([]);
    else setSelectedIds(students.map((member) => member.id));
  }

  function openAddStudent() {
    setStudentModal({});
    setStudentForm(emptyStudentForm);
    setStudentDuplicate(null);
  }

  function openEditStudent(member: Member) {
    setStudentModal({ member });
    setStudentForm({
      studentId: member.user.studentId || "",
      name: member.user.name || "",
      email: member.user.email,
      password: "",
    });
    setStudentDuplicate(null);
  }

  function openImport() {
    setImportModalOpen(true);
    setImportFile(null);
    setImportResult(null);
    setImportDuplicates(null);
    setError("");
  }

  async function importStudents(event: React.FormEvent) {
    event.preventDefault();
    await runImport();
  }

  async function runImport(duplicateAction?: "overwrite" | "reject") {
    if (!importFile) {
      setError("Choose a CSV file to upload.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const formData = new FormData();
      formData.append("file", importFile);
      if (duplicateAction) formData.append("duplicateAction", duplicateAction);
      const response = await fetch(`/api/teacher/classrooms/${classroomId}/members/import`, {
        method: "POST",
        body: formData,
      });
      const data = await response.json().catch(() => ({}));
      if (data.requiresConfirmation) {
        setImportDuplicates(data.duplicates || []);
        return;
      }
      if (!response.ok) throw new Error(data.error || "Could not import students.");
      setImportDuplicates(null);
      setImportResult(data as ImportReport);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not import students.");
    } finally {
      setBusy(false);
    }
  }

  async function saveStudent(event: React.FormEvent) {
    event.preventDefault();
    if (!studentModal) return;
    if (studentModal.member) {
      setBusy(true);
      setError("");
      try {
        const payload: Record<string, string> = { name: studentForm.name };
        if (studentForm.password) payload.password = studentForm.password;
        await requestJson(`/api/teacher/classrooms/${classroomId}/members/${studentModal.member.id}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
        setNotice("Student updated.");
        setStudentModal(null);
        await load();
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not save student.");
      } finally {
        setBusy(false);
      }
      return;
    }
    await submitNewStudent(
      { studentId: studentForm.studentId, name: studentForm.name, password: studentForm.password },
      undefined,
    );
  }

  async function submitNewStudent(
    payload: { studentId: string; name: string; password: string },
    duplicateAction?: "overwrite" | "reject",
  ) {
    setBusy(true);
    setError("");
    try {
      const data = await requestJson(`/api/teacher/classrooms/${classroomId}/members`, {
        method: "POST",
        body: JSON.stringify({ ...payload, ...(duplicateAction ? { duplicateAction } : {}) }),
      });
      if (data.overwritten) {
        setNotice(`Existing student overwritten. Temporary password: ${data.temporaryPassword} — share it securely; they will be asked to change it on first sign-in.`);
      } else {
        setNotice(data.temporaryPassword
          ? `Student added. Temporary password: ${data.temporaryPassword} — share it securely; they will be asked to change it on first sign-in.`
          : "Student added to the classroom.");
      }
      setStudentDuplicate(null);
      setStudentModal(null);
      await load();
    } catch (err) {
      const apiError = err as ApiError;
      if (apiError.code === "DUPLICATE_STUDENT_ID" && apiError.data?.duplicate) {
        setStudentDuplicate({ existing: apiError.data.duplicate, ...payload });
        return;
      }
      if (apiError.code === "DUPLICATE_REJECTED") {
        setNotice("Entry rejected — a student with that Student ID already exists.");
        setStudentDuplicate(null);
        setStudentModal(null);
        return;
      }
      setError(err instanceof Error ? err.message : "Could not save student.");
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
    if (!window.confirm(`Remove ${member.user.name || member.user.email} from "${classroom.name}"?`)) return;
    setBusy(true);
    setError("");
    try {
      await requestJson(`/api/teacher/classrooms/${classroomId}/members/${member.id}`, { method: "DELETE" });
      setNotice("Student removed from classroom.");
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

  async function bulkDelete() {
    if (!classroom || selectedIds.length === 0) return;
    if (!window.confirm(`Remove ${selectedIds.length} selected ${selectedIds.length === 1 ? "student" : "students"} from "${classroom.name}"?`)) return;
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
      setError(err instanceof Error ? err.message : "Could not delete the selected students.");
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
              {classroom.subject} · {students.length} {students.length === 1 ? "student" : "students"}
            </p>
          )}
          <p className="mt-2 max-w-2xl text-sm text-gray-700 dark:text-slate-300">
            Import students from a CSV, add students individually, edit details, reset passwords, block or unblock access, and remove students from this classroom.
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
            {error && <p className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-semibold text-red-700">{error}</p>}
            {notice && <div className="flex items-start justify-between gap-3 rounded-xl border border-teal-200 bg-teal-50 p-3 text-sm font-semibold text-teal-900"><span>{notice}</span><button type="button" onClick={() => setNotice("")} aria-label="Dismiss"><X className="h-4 w-4" /></button></div>}

            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-slate-800">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <h2 className="flex items-center gap-2 text-lg font-black text-navy dark:text-white"><Users className="h-5 w-5" /> Students</h2>
                <div className="flex flex-wrap items-center gap-2">
                  <button type="button" onClick={openImport} className="inline-flex items-center gap-1.5 rounded-lg border border-teal-700 px-3 py-2 text-sm font-bold text-teal-800 hover:bg-teal-50 dark:border-teal-300/40 dark:text-teal-200 dark:hover:bg-white/5"><FileUp className="h-4 w-4" /> Import CSV</button>
                  <button type="button" onClick={openAddStudent} className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3 py-2 text-sm font-bold text-white hover:bg-teal-800"><UserPlus className="h-4 w-4" /> Add student</button>
                </div>
              </div>

              {students.length === 0 ? (
                <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-500 dark:bg-white/5 dark:text-slate-400">No students in this classroom yet.</p>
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
                        <button type="button" onClick={bulkDelete} disabled={busy} className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2.5 py-1.5 text-xs font-bold text-red-700 hover:bg-red-50 disabled:opacity-50 dark:border-red-300/30 dark:text-red-200 dark:hover:bg-red-300/10"><Trash2 className="h-3.5 w-3.5" /> Delete selected</button>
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
                          <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${member.status === "BLOCKED" ? "bg-red-100 text-red-700" : "bg-emerald-100 text-emerald-700"}`}>{member.status === "BLOCKED" ? "Blocked" : "Active"}</span>
                          <button type="button" onClick={() => openEditStudent(member)} disabled={busy} className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-white/10 dark:text-slate-200 dark:hover:bg-white/5">Edit</button>
                          <button type="button" onClick={() => toggleBlock(member)} disabled={busy} className="inline-flex items-center gap-1 rounded-lg border border-amber-200 px-2.5 py-1.5 text-xs font-bold text-amber-800 hover:bg-amber-50 disabled:opacity-50">
                            {member.status === "BLOCKED" ? <><CheckCircle2 className="h-3.5 w-3.5" /> Unblock</> : <><Ban className="h-3.5 w-3.5" /> Block</>}
                          </button>
                          <button type="button" onClick={() => removeStudent(member)} disabled={busy} className="rounded-lg border border-red-200 px-2.5 py-1.5 text-xs font-bold text-red-700 hover:bg-red-50 disabled:opacity-50">Delete</button>
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </section>
          </div>
        )}
      </div>

      {studentModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form onSubmit={saveStudent} className="w-full max-w-md rounded-3xl bg-white p-6 shadow-xl dark:bg-slate-800">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-xl font-black text-navy dark:text-white">{studentModal.member ? "Edit student" : "Add student"}</h3>
              <button type="button" onClick={() => setStudentModal(null)} aria-label="Close"><X className="h-5 w-5" /></button>
            </div>
            <p className="mb-4 text-xs text-slate-500 dark:text-slate-400">
              {studentModal.member
                ? "Update the student's name or set a new temporary password."
                : "New student accounts sign in with their Student ID and the default password 0123, and must change it on first sign-in. Their email is generated automatically as <studentID>@studylea.com."}
            </p>
            <label className="block text-sm font-bold text-slate-700 dark:text-slate-200">Student ID
              <input
                required
                maxLength={64}
                disabled={Boolean(studentModal.member)}
                value={studentForm.studentId}
                onChange={(e) => {
                  const studentId = e.target.value;
                  setStudentForm({ ...studentForm, studentId, email: previewStudentEmail(studentId) });
                }}
                placeholder="e.g. S12345"
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500 dark:border-white/10 dark:bg-slate-900 dark:text-white dark:disabled:bg-slate-700/50 dark:disabled:text-slate-400"
              />
            </label>
            <label className="mt-4 block text-sm font-bold text-slate-700 dark:text-slate-200">Name
              <input
                required
                maxLength={120}
                value={studentForm.name}
                onChange={(e) => setStudentForm({ ...studentForm, name: e.target.value })}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white"
              />
            </label>
            <label className="mt-4 block text-sm font-bold text-slate-600 dark:text-slate-300">Email (generated)
              <input
                type="email"
                disabled
                value={studentModal.member ? studentForm.email : previewStudentEmail(studentForm.studentId)}
                placeholder="Generated from Student ID"
                className="mt-1 w-full cursor-not-allowed rounded-xl border border-slate-200 bg-slate-100 px-3 py-2.5 text-sm text-slate-500 dark:border-white/10 dark:bg-slate-700/50 dark:text-slate-400"
              />
            </label>
            <label className="mt-4 block text-sm font-bold text-slate-700 dark:text-slate-200">
              {studentModal.member ? "Reset temporary password (optional)" : "Default password (optional)"}
              <input
                type="text"
                minLength={6}
                maxLength={128}
                value={studentForm.password}
                onChange={(e) => setStudentForm({ ...studentForm, password: e.target.value })}
                placeholder="Leave blank to use 0123"
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white"
              />
              {!studentModal.member && (
                <span className="mt-1.5 block text-xs font-normal text-slate-500 dark:text-slate-400">
                  Students sign in with their Student ID and the default password <code className="rounded bg-slate-100 px-1 py-0.5 font-mono dark:bg-white/10">0123</code>, and must change it on first sign-in.
                </span>
              )}
            </label>
            {studentDuplicate && (
              <div className="mt-4 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-300/30 dark:bg-amber-300/10 dark:text-amber-100">
                <p className="font-bold">Student ID already exists</p>
                <p className="mt-1">
                  A student with Student ID <strong>{studentDuplicate.existing.studentId || studentDuplicate.studentId}</strong> already exists
                  {studentDuplicate.existing.name ? ` (${studentDuplicate.existing.name} · ${studentDuplicate.existing.email})` : ` (${studentDuplicate.existing.email})`}
                  {studentDuplicate.existing.alreadyMember ? " and is already in this classroom" : ""}.
                  Choose whether to overwrite the existing student or reject this entry.
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => submitNewStudent({ studentId: studentDuplicate.studentId, name: studentDuplicate.name, password: studentDuplicate.password }, "overwrite")}
                    className="rounded-lg bg-amber-600 px-3 py-2 text-xs font-bold text-white hover:bg-amber-700 disabled:opacity-50"
                  >
                    Overwrite existing student
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => submitNewStudent({ studentId: studentDuplicate.studentId, name: studentDuplicate.name, password: studentDuplicate.password }, "reject")}
                    className="rounded-lg border border-amber-400 bg-white px-3 py-2 text-xs font-bold text-amber-900 hover:bg-amber-100 disabled:opacity-50 dark:border-amber-300/30 dark:bg-transparent dark:text-amber-100 dark:hover:bg-amber-300/10"
                  >
                    Reject entry
                  </button>
                </div>
              </div>
            )}
            <div className="mt-6 flex justify-end gap-3">
              <button type="button" onClick={() => setStudentModal(null)} className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-bold text-slate-700">Cancel</button>
              {!studentDuplicate && (
                <button type="submit" disabled={busy} className="rounded-xl bg-teal-700 px-5 py-2.5 text-sm font-bold text-white disabled:opacity-50">{busy ? "Saving…" : studentModal.member ? "Save student" : "Add student"}</button>
              )}
            </div>
          </form>
        </div>
      )}

      {importModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form onSubmit={importStudents} className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-3xl bg-white p-6 shadow-xl dark:bg-slate-800">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-xl font-black text-navy dark:text-white">Import students from CSV</h3>
              <button type="button" onClick={() => setImportModalOpen(false)} aria-label="Close"><X className="h-5 w-5" /></button>
            </div>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              Upload students to <strong>{classroom?.name}</strong>. Each student gets an account with email <strong>&lt;studentID&gt;@studylea.com</strong> that signs in with their <strong>studentID</strong> and the default password <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-xs dark:bg-white/10">0123</code>, and must change it on first sign-in.
            </p>
            <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600 dark:border-white/10 dark:bg-white/5 dark:text-slate-300">
              <p className="font-bold">CSV format</p>
              <pre className="mt-2 overflow-x-auto font-mono">StudentID,Name{"\n"}S12345,Jane Doe{"\n"}S12346,John Smith</pre>
              <p className="mt-2">A header row is optional. Columns can be in either order if the header names are included.</p>
            </div>
            <label className="mt-4 block text-sm font-bold text-slate-700 dark:text-slate-200">CSV file
              <input
                type="file"
                accept=".csv,text/csv,text/plain"
                required
                onChange={(e) => { setImportFile(e.target.files?.[0] ?? null); setImportResult(null); setImportDuplicates(null); }}
                className="mt-1 block w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 file:mr-3 file:rounded-lg file:border-0 file:bg-teal-700 file:px-3 file:py-1.5 file:text-xs file:font-bold file:text-white dark:border-white/10 dark:bg-slate-900 dark:text-white"
              />
            </label>

            {error && <p className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-semibold text-red-700">{error}</p>}

            {importDuplicates && importDuplicates.length > 0 && (
              <div className="mt-4 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-300/30 dark:bg-amber-300/10 dark:text-amber-100">
                <p className="font-bold">Existing Student IDs found</p>
                <p className="mt-1">The following students already exist. Choose whether to overwrite them or reject those entries.</p>
                <ul className="mt-2 max-h-40 space-y-1 overflow-y-auto text-xs">
                  {importDuplicates.map((dup) => (
                    <li key={`${dup.row}-${dup.studentId}`}>
                      Row {dup.row}: <strong>{dup.studentId}</strong> → existing student {dup.existingName || "Unnamed"} ({dup.existingEmail}){dup.alreadyMember ? " · already in this classroom" : ""}
                    </li>
                  ))}
                </ul>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => runImport("overwrite")}
                    className="rounded-lg bg-amber-600 px-3 py-2 text-xs font-bold text-white hover:bg-amber-700 disabled:opacity-50"
                  >
                    Overwrite existing students
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => runImport("reject")}
                    className="rounded-lg border border-amber-400 bg-white px-3 py-2 text-xs font-bold text-amber-900 hover:bg-amber-100 disabled:opacity-50 dark:border-amber-300/30 dark:bg-transparent dark:text-amber-100 dark:hover:bg-amber-300/10"
                  >
                    Reject duplicate entries
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setImportDuplicates(null)}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-white/10 dark:bg-transparent dark:text-slate-200"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}

            {importResult && (
              <div className="mt-4 rounded-xl border border-teal-200 bg-teal-50 p-4 text-sm text-teal-900">
                <p className="font-bold">Import complete</p>
                <p className="mt-1">
                  {importResult.created} new {importResult.created === 1 ? "account" : "accounts"} created, {importResult.overwritten} existing {importResult.overwritten === 1 ? "account" : "accounts"} overwritten, {importResult.rejected} {importResult.rejected === 1 ? "entry" : "entries"} rejected, {importResult.alreadyMember} already in this classroom.
                </p>
                <p className="mt-1">Default password for new accounts: <code className="rounded bg-white/70 px-1 py-0.5 font-mono text-xs">{importResult.temporaryPassword}</code></p>
                {importResult.errors.length > 0 && (
                  <div className="mt-3">
                    <p className="font-bold text-red-700">{importResult.failed} {importResult.failed === 1 ? "row" : "rows"} skipped:</p>
                    <ul className="mt-1 max-h-40 space-y-1 overflow-y-auto text-xs text-red-700">
                      {importResult.errors.map((item, index) => (
                        <li key={`${item.row}-${index}`}>Row {item.row}{item.studentId ? ` (${item.studentId})` : ""}: {item.message}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}

            <div className="mt-6 flex justify-end gap-3">
              <button type="button" onClick={() => setImportModalOpen(false)} className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-bold text-slate-700 dark:border-white/10 dark:text-slate-200">{importResult ? "Done" : "Cancel"}</button>
              {!importDuplicates && (
                <button type="submit" disabled={busy} className="inline-flex items-center gap-2 rounded-xl bg-teal-700 px-5 py-2.5 text-sm font-bold text-white disabled:opacity-50">
                  <FileUp className="h-4 w-4" /> {busy ? "Importing..." : "Import students"}
                </button>
              )}
            </div>
          </form>
        </div>
      )}
    </main>
  );
}
