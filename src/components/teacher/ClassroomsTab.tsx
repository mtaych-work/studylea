// Change history
// - 2026-12-17: Added CSV import per classroom to bulk-create student accounts using student ID and default password.
// - 2026-12-17: Created teacher classroom management tab with classroom CRUD and student add/edit/block/remove.

"use client";

import { useEffect, useState } from "react";
import { Ban, CheckCircle2, FileUp, Pencil, Plus, Trash2, UserPlus, Users, X } from "lucide-react";

type Member = {
  id: string;
  role: string;
  status: string;
  user: { id: string; name: string | null; email: string; studentId: string | null; role: string; mustChangePassword?: boolean };
};

type ImportReport = {
  total: number;
  created: number;
  linked: number;
  alreadyMember: number;
  failed: number;
  temporaryPassword: string;
  errors: { row: number; studentId?: string; message: string }[];
};

type Classroom = {
  id: string;
  name: string;
  subject: string;
  description: string | null;
  gradeRange: string | null;
  members: Member[];
  _count?: { members: number; lessons: number; quizzes: number };
};

type ClassroomForm = { name: string; subject: string; gradeRange: string; description: string };
type StudentForm = { name: string; email: string; password: string };

const emptyClassroomForm: ClassroomForm = { name: "", subject: "", gradeRange: "Grade 6-8", description: "" };
const emptyStudentForm: StudentForm = { name: "", email: "", password: "" };

async function requestJson(url: string, options?: RequestInit) {
  const response = await fetch(url, {
    ...options,
    headers: { "Content-Type": "application/json", ...(options?.headers || {}) },
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "Request failed.");
  return data;
}

export default function ClassroomsTab() {
  const [classrooms, setClassrooms] = useState<Classroom[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  const [classroomModalOpen, setClassroomModalOpen] = useState(false);
  const [editingClassroom, setEditingClassroom] = useState<Classroom | null>(null);
  const [classroomForm, setClassroomForm] = useState<ClassroomForm>(emptyClassroomForm);

  const [studentModal, setStudentModal] = useState<{ classroom: Classroom; member?: Member } | null>(null);
  const [studentForm, setStudentForm] = useState<StudentForm>(emptyStudentForm);

  const [importModal, setImportModal] = useState<Classroom | null>(null);
  const [importFile, setImportFile] = useState<File | null>(null);
  const [importResult, setImportResult] = useState<ImportReport | null>(null);

  async function load() {
    try {
      setLoading(true);
      const data = await requestJson("/api/teacher/classrooms");
      setClassrooms(data.classrooms || []);
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load classrooms.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); }, []);

  function openCreateClassroom() {
    setEditingClassroom(null);
    setClassroomForm(emptyClassroomForm);
    setClassroomModalOpen(true);
  }

  function openEditClassroom(classroom: Classroom) {
    setEditingClassroom(classroom);
    setClassroomForm({
      name: classroom.name,
      subject: classroom.subject,
      gradeRange: classroom.gradeRange || "",
      description: classroom.description || "",
    });
    setClassroomModalOpen(true);
  }

  async function saveClassroom(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await requestJson(
        editingClassroom ? `/api/teacher/classrooms/${editingClassroom.id}` : "/api/teacher/classrooms",
        { method: editingClassroom ? "PATCH" : "POST", body: JSON.stringify(classroomForm) }
      );
      setClassroomModalOpen(false);
      setNotice(editingClassroom ? "Classroom updated." : "Classroom created.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save classroom.");
    } finally {
      setBusy(false);
    }
  }

  async function deleteClassroom(classroom: Classroom) {
    if (!window.confirm(`Delete "${classroom.name}"? Its student memberships and assignments will be removed.`)) return;
    setBusy(true);
    setError("");
    try {
      await requestJson(`/api/teacher/classrooms/${classroom.id}`, { method: "DELETE" });
      setNotice("Classroom deleted.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete classroom.");
    } finally {
      setBusy(false);
    }
  }

  function openAddStudent(classroom: Classroom) {
    setStudentModal({ classroom });
    setStudentForm(emptyStudentForm);
  }

  function openEditStudent(classroom: Classroom, member: Member) {
    setStudentModal({ classroom, member });
    setStudentForm({ name: member.user.name || "", email: member.user.email, password: "" });
  }

  function openImport(classroom: Classroom) {
    setImportModal(classroom);
    setImportFile(null);
    setImportResult(null);
    setError("");
  }

  async function importStudents(event: React.FormEvent) {
    event.preventDefault();
    if (!importModal) return;
    if (!importFile) {
      setError("Choose a CSV file to upload.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const formData = new FormData();
      formData.append("file", importFile);
      const response = await fetch(`/api/teacher/classrooms/${importModal.id}/members/import`, {
        method: "POST",
        body: formData,
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Could not import students.");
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
    setBusy(true);
    setError("");
    try {
      if (studentModal.member) {
        const payload: Record<string, string> = { name: studentForm.name, email: studentForm.email };
        if (studentForm.password) payload.password = studentForm.password;
        await requestJson(`/api/teacher/classrooms/${studentModal.classroom.id}/members/${studentModal.member.id}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
        setNotice("Student updated.");
      } else {
        const data = await requestJson(`/api/teacher/classrooms/${studentModal.classroom.id}/members`, {
          method: "POST",
          body: JSON.stringify(studentForm),
        });
        setNotice(data.temporaryPassword
          ? `Student added. Temporary password: ${data.temporaryPassword} — share it securely; they will be asked to change it on first sign-in.`
          : "Existing student account added to the classroom.");
      }
      setStudentModal(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save student.");
    } finally {
      setBusy(false);
    }
  }

  async function toggleBlock(classroom: Classroom, member: Member) {
    const nextStatus = member.status === "BLOCKED" ? "ACTIVE" : "BLOCKED";
    setBusy(true);
    setError("");
    try {
      await requestJson(`/api/teacher/classrooms/${classroom.id}/members/${member.id}`, {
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

  async function removeStudent(classroom: Classroom, member: Member) {
    if (!window.confirm(`Remove ${member.user.name || member.user.email} from "${classroom.name}"?`)) return;
    setBusy(true);
    setError("");
    try {
      await requestJson(`/api/teacher/classrooms/${classroom.id}/members/${member.id}`, { method: "DELETE" });
      setNotice("Student removed from classroom.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not remove student.");
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <p className="rounded-2xl bg-white p-6 text-sm text-slate-600 shadow-sm dark:bg-slate-800 dark:text-slate-300">Loading classrooms…</p>;

  return (
    <div className="space-y-5">
      {error && <p className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-semibold text-red-700">{error}</p>}
      {notice && <div className="flex items-start justify-between gap-3 rounded-xl border border-teal-200 bg-teal-50 p-3 text-sm font-semibold text-teal-900"><span>{notice}</span><button type="button" onClick={() => setNotice("")} aria-label="Dismiss"><X className="h-4 w-4" /></button></div>}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-slate-600 dark:text-slate-300">Create classes, manage students, and assign lessons and quizzes.</p>
        <button type="button" onClick={openCreateClassroom} className="inline-flex items-center gap-2 rounded-xl bg-navy px-4 py-2.5 text-sm font-bold text-white hover:bg-navy/90">
          <Plus className="h-4 w-4" /> New classroom
        </button>
      </div>

      {classrooms.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-600 dark:border-white/10 dark:bg-slate-800 dark:text-slate-300">No classrooms yet. Create your first classroom to add students and materials.</p>
      ) : (
        <div className="grid gap-5">
          {classrooms.map((classroom) => (
            <section key={classroom.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-slate-800">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-xl font-black text-navy dark:text-white">{classroom.name}</h2>
                    <span className="rounded-full bg-aqua/15 px-2.5 py-0.5 text-xs font-bold text-teal-800 dark:text-aqua">{classroom.subject}</span>
                    {classroom.gradeRange && <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-600 dark:bg-white/10 dark:text-slate-300">{classroom.gradeRange}</span>}
                  </div>
                  {classroom.description && <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{classroom.description}</p>}
                  <p className="mt-2 text-xs font-semibold text-slate-500 dark:text-slate-400">{classroom._count?.lessons ?? 0} lessons · {classroom._count?.quizzes ?? 0} quizzes · {classroom.members.filter((member) => member.role === "STUDENT").length} students</p>
                </div>
                <div className="flex items-center gap-2">
                  <button type="button" onClick={() => openEditClassroom(classroom)} disabled={busy} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-sm font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-white/10 dark:text-slate-200 dark:hover:bg-white/5"><Pencil className="h-4 w-4" /> Edit</button>
                  <button type="button" onClick={() => deleteClassroom(classroom)} disabled={busy} className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 px-3 py-2 text-sm font-bold text-red-700 hover:bg-red-50 disabled:opacity-50"><Trash2 className="h-4 w-4" /> Delete</button>
                </div>
              </div>

              <div className="mt-5 border-t border-slate-100 pt-4 dark:border-white/10">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <h3 className="flex items-center gap-2 text-sm font-black uppercase tracking-wide text-slate-600 dark:text-slate-300"><Users className="h-4 w-4" /> Students</h3>
                  <div className="flex flex-wrap items-center gap-2">
                    <button type="button" onClick={() => openImport(classroom)} className="inline-flex items-center gap-1.5 rounded-lg border border-teal-700 px-3 py-2 text-sm font-bold text-teal-800 hover:bg-teal-50 dark:border-teal-300/40 dark:text-teal-200 dark:hover:bg-white/5"><FileUp className="h-4 w-4" /> Import CSV</button>
                    <button type="button" onClick={() => openAddStudent(classroom)} className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3 py-2 text-sm font-bold text-white hover:bg-teal-800"><UserPlus className="h-4 w-4" /> Add student</button>
                  </div>
                </div>
                {classroom.members.filter((member) => member.role === "STUDENT").length === 0 ? (
                  <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-500 dark:bg-white/5 dark:text-slate-400">No students in this classroom yet.</p>
                ) : (
                  <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 dark:divide-white/10 dark:border-white/10">
                    {classroom.members.filter((member) => member.role === "STUDENT").map((member) => (
                      <li key={member.id} className="flex flex-wrap items-center justify-between gap-3 p-3">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-bold text-slate-900 dark:text-white">{member.user.name || "Unnamed student"}</p>
                          <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                            {member.user.studentId
                              ? `Student ID: ${member.user.studentId}${member.user.email.endsWith("@student.local") ? "" : ` · ${member.user.email}`}`
                              : member.user.email}
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${member.status === "BLOCKED" ? "bg-red-100 text-red-700" : "bg-emerald-100 text-emerald-700"}`}>{member.status === "BLOCKED" ? "Blocked" : "Active"}</span>
                          <button type="button" onClick={() => openEditStudent(classroom, member)} disabled={busy} className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-white/10 dark:text-slate-200 dark:hover:bg-white/5">Edit</button>
                          <button type="button" onClick={() => toggleBlock(classroom, member)} disabled={busy} className="inline-flex items-center gap-1 rounded-lg border border-amber-200 px-2.5 py-1.5 text-xs font-bold text-amber-800 hover:bg-amber-50 disabled:opacity-50">
                            {member.status === "BLOCKED" ? <><CheckCircle2 className="h-3.5 w-3.5" /> Unblock</> : <><Ban className="h-3.5 w-3.5" /> Block</>}
                          </button>
                          <button type="button" onClick={() => removeStudent(classroom, member)} disabled={busy} className="rounded-lg border border-red-200 px-2.5 py-1.5 text-xs font-bold text-red-700 hover:bg-red-50 disabled:opacity-50">Delete</button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </section>
          ))}
        </div>
      )}

      {classroomModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form onSubmit={saveClassroom} className="w-full max-w-lg rounded-3xl bg-white p-6 shadow-xl dark:bg-slate-800">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-xl font-black text-navy dark:text-white">{editingClassroom ? "Edit classroom" : "New classroom"}</h3>
              <button type="button" onClick={() => setClassroomModalOpen(false)} aria-label="Close"><X className="h-5 w-5" /></button>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="text-sm font-bold text-slate-700 dark:text-slate-200">Name<input required maxLength={120} value={classroomForm.name} onChange={(e) => setClassroomForm({ ...classroomForm, name: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white" /></label>
              <label className="text-sm font-bold text-slate-700 dark:text-slate-200">Subject<input required maxLength={100} value={classroomForm.subject} onChange={(e) => setClassroomForm({ ...classroomForm, subject: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white" /></label>
            </div>
            <label className="mt-4 block text-sm font-bold text-slate-700 dark:text-slate-200">Grade range<select value={classroomForm.gradeRange} onChange={(e) => setClassroomForm({ ...classroomForm, gradeRange: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white"><option>Grade 6-8</option><option>Grade 9-10</option><option>Grade 11-12</option><option>University</option></select></label>
            <label className="mt-4 block text-sm font-bold text-slate-700 dark:text-slate-200">Description<textarea rows={3} maxLength={1000} value={classroomForm.description} onChange={(e) => setClassroomForm({ ...classroomForm, description: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white" /></label>
            <div className="mt-6 flex justify-end gap-3">
              <button type="button" onClick={() => setClassroomModalOpen(false)} className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-bold text-slate-700">Cancel</button>
              <button type="submit" disabled={busy} className="rounded-xl bg-navy px-5 py-2.5 text-sm font-bold text-white disabled:opacity-50">{busy ? "Saving…" : "Save classroom"}</button>
            </div>
          </form>
        </div>
      )}

      {studentModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form onSubmit={saveStudent} className="w-full max-w-md rounded-3xl bg-white p-6 shadow-xl dark:bg-slate-800">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-xl font-black text-navy dark:text-white">{studentModal.member ? "Edit student" : "Add student"}</h3>
              <button type="button" onClick={() => setStudentModal(null)} aria-label="Close"><X className="h-5 w-5" /></button>
            </div>
            <p className="mb-4 text-xs text-slate-500 dark:text-slate-400">{studentModal.member ? "Update the student's account details or set a new temporary password." : "Add an existing student account by email, or create a new student account with a default password. Students can sign in with their email or student ID."}</p>
            <label className="block text-sm font-bold text-slate-700 dark:text-slate-200">Name<input required maxLength={120} value={studentForm.name} onChange={(e) => setStudentForm({ ...studentForm, name: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white" /></label>
            <label className="mt-4 block text-sm font-bold text-slate-700 dark:text-slate-200">Email<input required type="email" value={studentForm.email} onChange={(e) => setStudentForm({ ...studentForm, email: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white" /></label>
            <label className="mt-4 block text-sm font-bold text-slate-700 dark:text-slate-200">{studentModal.member ? "Reset temporary password (optional)" : "Default password (optional)"}<input type="text" minLength={6} maxLength={128} value={studentForm.password} onChange={(e) => setStudentForm({ ...studentForm, password: e.target.value })} placeholder="Leave blank to use changeMe!" className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white" /></label>
            <div className="mt-6 flex justify-end gap-3">
              <button type="button" onClick={() => setStudentModal(null)} className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-bold text-slate-700">Cancel</button>
              <button type="submit" disabled={busy} className="rounded-xl bg-teal-700 px-5 py-2.5 text-sm font-bold text-white disabled:opacity-50">{busy ? "Saving…" : studentModal.member ? "Save student" : "Add student"}</button>
            </div>
          </form>
        </div>
      )}

      {importModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form onSubmit={importStudents} className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-3xl bg-white p-6 shadow-xl dark:bg-slate-800">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-xl font-black text-navy dark:text-white">Import students from CSV</h3>
              <button type="button" onClick={() => setImportModal(null)} aria-label="Close"><X className="h-5 w-5" /></button>
            </div>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              Upload students to <strong>{importModal.name}</strong>. Each student gets an account that signs in with their <strong>studentID</strong> and the default password <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-xs dark:bg-white/10">changeMe!</code>, and must change it on first sign-in.
            </p>
            <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600 dark:border-white/10 dark:bg-white/5 dark:text-slate-300">
              <p className="font-bold">CSV format</p>
              <pre className="mt-2 overflow-x-auto font-mono">name,studentID{"\n"}Jane Doe,S12345{"\n"}John Smith,S12346</pre>
              <p className="mt-2">A header row is optional. Columns can be in either order if the header names are included.</p>
            </div>
            <label className="mt-4 block text-sm font-bold text-slate-700 dark:text-slate-200">CSV file
              <input
                type="file"
                accept=".csv,text/csv,text/plain"
                required
                onChange={(e) => { setImportFile(e.target.files?.[0] ?? null); setImportResult(null); }}
                className="mt-1 block w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 file:mr-3 file:rounded-lg file:border-0 file:bg-teal-700 file:px-3 file:py-1.5 file:text-xs file:font-bold file:text-white dark:border-white/10 dark:bg-slate-900 dark:text-white"
              />
            </label>

            {error && <p className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-semibold text-red-700">{error}</p>}

            {importResult && (
              <div className="mt-4 rounded-xl border border-teal-200 bg-teal-50 p-4 text-sm text-teal-900">
                <p className="font-bold">Import complete</p>
                <p className="mt-1">
                  {importResult.created} new {importResult.created === 1 ? "account" : "accounts"} created, {importResult.linked} existing {importResult.linked === 1 ? "account" : "accounts"} linked, {importResult.alreadyMember} already in this classroom.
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
              <button type="button" onClick={() => setImportModal(null)} className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-bold text-slate-700 dark:border-white/10 dark:text-slate-200">{importResult ? "Done" : "Cancel"}</button>
              <button type="submit" disabled={busy} className="inline-flex items-center gap-2 rounded-xl bg-teal-700 px-5 py-2.5 text-sm font-bold text-white disabled:opacity-50">
                <FileUp className="h-4 w-4" /> {busy ? "Importing..." : "Import students"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
