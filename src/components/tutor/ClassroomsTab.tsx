// Change history
// - 2026-12-17: Added an Existing class selector to the create classroom modal; selected class active students are assigned to the new tutor classroom.
// - 2026-12-17: Renamed classroom form labels from Name/Subject to Class/Module Code.
// - 2026-12-17: Removed the grade-range field from the classroom form and cards.
// - 2026-12-17: Moved student management to a dedicated Student List page; classroom cards now link to it with a Student List button.
// - 2026-12-17: Created tutor classroom management tab with classroom CRUD and student add/edit/block/remove.

"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Pencil, Plus, Search, Trash2, UserPlus, X } from "lucide-react";

type Classroom = {
  id: string;
  name: string;
  subject: string;
  description: string | null;
  members: { role: string }[];
  _count?: { members: number; lessons: number; quizzes: number };
};

type ClassroomForm = { name: string; subject: string; description: string; sourceClassId: string };

type SelectableClass = {
  id: string;
  name: string;
  subject: string;
  studentCount: number;
};

type SelectableStudent = {
  id: string;
  name: string | null;
  studentId: string | null;
  email: string;
  classNames: string[];
};

const emptyClassroomForm: ClassroomForm = { name: "", subject: "", description: "", sourceClassId: "" };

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
  const [availableClasses, setAvailableClasses] = useState<SelectableClass[]>([]);
  const [availableStudents, setAvailableStudents] = useState<SelectableStudent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  const [classroomModalOpen, setClassroomModalOpen] = useState(false);
  const [editingClassroom, setEditingClassroom] = useState<Classroom | null>(null);
  const [classroomForm, setClassroomForm] = useState<ClassroomForm>(emptyClassroomForm);
  const [selectedStudentIds, setSelectedStudentIds] = useState<string[]>([]);
  const [studentPickerOpen, setStudentPickerOpen] = useState(false);
  const [studentSearch, setStudentSearch] = useState("");

  async function load() {
    try {
      setLoading(true);
      const data = await requestJson("/api/tutor/classrooms");
      setClassrooms(data.classrooms || []);
      setAvailableClasses(data.availableClasses || []);
      setAvailableStudents(data.availableStudents || []);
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
    setSelectedStudentIds([]);
    setStudentPickerOpen(false);
    setStudentSearch("");
    setClassroomModalOpen(true);
  }

  function openEditClassroom(classroom: Classroom) {
    setEditingClassroom(classroom);
    setClassroomForm({
      name: classroom.name,
      subject: classroom.subject,
      description: classroom.description || "",
      sourceClassId: "",
    });
    setClassroomModalOpen(true);
  }

  async function saveClassroom(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      // The source class selector is only used when creating; edit requests
      // keep the original classroom name/module code/description fields.
      const payload = editingClassroom
        ? { name: classroomForm.name, subject: classroomForm.subject, description: classroomForm.description }
        : {
            name: classroomForm.name,
            subject: classroomForm.subject,
            description: classroomForm.description,
            sourceClassId: classroomForm.sourceClassId,
            studentIds: selectedStudentIds,
          };
      await requestJson(
        editingClassroom ? `/api/tutor/classrooms/${editingClassroom.id}` : "/api/tutor/classrooms",
        { method: editingClassroom ? "PATCH" : "POST", body: JSON.stringify(payload) }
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
      await requestJson(`/api/tutor/classrooms/${classroom.id}`, { method: "DELETE" });
      setNotice("Classroom deleted.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete classroom.");
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <p className="rounded-2xl bg-white p-6 text-sm text-slate-600 shadow-sm dark:bg-slate-800 dark:text-slate-300">Loading classrooms.</p>;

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
          {classrooms.map((classroom) => {
            const studentCount = classroom.members.filter((member) => member.role === "STUDENT").length;
            return (
              <section key={classroom.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-slate-800">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-xl font-black text-navy dark:text-white">{classroom.name}</h2>
                      <span className="rounded-full bg-aqua/15 px-2.5 py-0.5 text-xs font-bold text-teal-800 dark:text-aqua">{classroom.subject}</span>
                    </div>
                    {classroom.description && <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{classroom.description}</p>}
                    <p className="mt-2 text-xs font-semibold text-slate-500 dark:text-slate-400">
                      {classroom._count?.lessons ?? 0} lessons · {classroom._count?.quizzes ?? 0} quizzes · {studentCount} {studentCount === 1 ? "student" : "students"}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Link href={`/tutor/classrooms/${classroom.id}/edit`} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-sm font-bold text-slate-700 hover:bg-slate-50 dark:border-white/10 dark:text-slate-200 dark:hover:bg-white/5"><Pencil className="h-4 w-4" /> Edit</Link>
                    <button type="button" onClick={() => deleteClassroom(classroom)} disabled={busy} className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 px-3 py-2 text-sm font-bold text-red-700 hover:bg-red-50 disabled:opacity-50"><Trash2 className="h-4 w-4" /> Delete</button>
                  </div>
                </div>
              </section>
            );
          })}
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
              <label className="text-sm font-bold text-slate-700 sm:col-span-2 dark:text-slate-200">Classroom<input required maxLength={200} value={classroomForm.name} onChange={(e) => setClassroomForm({ ...classroomForm, name: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white" /></label>
              <label className="text-sm font-bold text-slate-700 sm:col-span-2 dark:text-slate-200">Module Code<input required maxLength={100} value={classroomForm.subject} onChange={(e) => setClassroomForm({ ...classroomForm, subject: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white" /></label>
            </div>
            {!editingClassroom && (
              <div className="mt-4 space-y-2">
                <span className="block text-sm font-bold text-slate-700 dark:text-slate-200">
                  Existing class (optional)
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={classroomForm.sourceClassId}
                    onChange={(e) => setClassroomForm({ ...classroomForm, sourceClassId: e.target.value })}
                    className="min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white"
                  >
                    <option value="">None — assign individual students</option>
                    {availableClasses.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.name}{item.subject.trim() ? ` (${item.subject})` : ""} · {item.studentCount} {item.studentCount === 1 ? "student" : "students"}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => {
                      setStudentSearch("");
                      setStudentPickerOpen(true);
                    }}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-teal-700 px-3.5 py-2.5 text-sm font-bold text-white hover:bg-teal-800 dark:bg-teal-300 dark:text-slate-950"
                  >
                    <UserPlus className="h-4 w-4" /> Add Student
                    {selectedStudentIds.length > 0 ? ` (${selectedStudentIds.length})` : ""}
                  </button>
                </div>
                <span className="block text-xs font-medium text-slate-500 dark:text-slate-400">
                  Optionally select an existing class to copy its active students, and/or click <strong>Add Student</strong> to pick individual students directly from the user table.
                </span>
                {selectedStudentIds.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {selectedStudentIds.map((id) => {
                      const student = availableStudents.find((s) => s.id === id);
                      if (!student) return null;
                      return (
                        <span
                          key={id}
                          className="inline-flex items-center gap-1.5 rounded-full border border-teal-300 bg-teal-50 px-2.5 py-1 text-xs font-semibold text-teal-900 dark:border-teal-400/30 dark:bg-teal-400/15 dark:text-teal-200"
                        >
                          {student.name || student.email}
                          {student.studentId ? ` (${student.studentId})` : ""}
                          <button
                            type="button"
                            aria-label={`Remove ${student.name || student.email}`}
                            onClick={() => setSelectedStudentIds((curr) => curr.filter((item) => item !== id))}
                            className="hover:text-red-600 dark:hover:text-red-300"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </span>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
            <label className="mt-4 block text-sm font-bold text-slate-700 dark:text-slate-200">Description<textarea rows={3} maxLength={1000} value={classroomForm.description} onChange={(e) => setClassroomForm({ ...classroomForm, description: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white" /></label>
            <div className="mt-6 flex justify-end gap-3">
              <button type="button" onClick={() => setClassroomModalOpen(false)} className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-bold text-slate-700">Cancel</button>
              <button type="submit" disabled={busy} className="rounded-xl bg-navy px-5 py-2.5 text-sm font-bold text-white disabled:opacity-50">{busy ? "Saving…" : "Save classroom"}</button>
            </div>
          </form>
        </div>
      )}

      {studentPickerOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-3xl bg-white p-6 shadow-xl dark:bg-slate-800">
            <div className="mb-4 flex items-center justify-between gap-3">
              <div>
                <h3 className="text-xl font-black text-navy dark:text-white">Add Student</h3>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Select individual students from the user table to assign to this new classroom.
                </p>
              </div>
              <button type="button" onClick={() => setStudentPickerOpen(false)} aria-label="Close">
                <X className="h-5 w-5" />
              </button>
            </div>

            <label className="relative mb-4 block">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={studentSearch}
                onChange={(e) => setStudentSearch(e.target.value)}
                placeholder="Search by name, Student ID, or email…"
                className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-9 pr-3 text-sm text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white"
              />
            </label>

            {(() => {
              const q = studentSearch.trim().toLowerCase();
              const filtered = availableStudents.filter((s) => {
                if (!q) return true;
                return (
                  (s.name || "").toLowerCase().includes(q) ||
                  (s.studentId || "").toLowerCase().includes(q) ||
                  s.email.toLowerCase().includes(q)
                );
              });

              if (filtered.length === 0) {
                return (
                  <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-500 dark:bg-white/5 dark:text-slate-400">
                    No matching student accounts found.
                  </p>
                );
              }

              return (
                <ul className="max-h-96 divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-200 dark:divide-white/10 dark:border-white/10">
                  {filtered.map((student) => {
                    const isSelected = selectedStudentIds.includes(student.id);
                    return (
                      <li key={student.id} className="flex flex-wrap items-center justify-between gap-3 p-3">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-bold text-slate-900 dark:text-white">
                            {student.name || "Unnamed student"}
                          </p>
                          <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                            {student.studentId ? `Student ID: ${student.studentId} · ${student.email}` : student.email}
                          </p>
                          {student.classNames.length > 0 && (
                            <p className="mt-1 text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                              Class: {student.classNames.join(", ")}
                            </p>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setSelectedStudentIds((curr) =>
                              curr.includes(student.id)
                                ? curr.filter((id) => id !== student.id)
                                : [...curr, student.id],
                            )
                          }
                          className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                            isSelected
                              ? "border border-teal-300 bg-teal-50 text-teal-800 hover:bg-teal-100 dark:border-teal-400/40 dark:bg-teal-400/15 dark:text-teal-200"
                              : "bg-teal-700 text-white hover:bg-teal-800 dark:bg-teal-300 dark:text-slate-950"
                          }`}
                        >
                          <UserPlus className="h-3.5 w-3.5" />
                          {isSelected ? "Added" : "Add"}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              );
            })()}

            <div className="mt-5 flex items-center justify-between gap-3">
              <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                {selectedStudentIds.length} {selectedStudentIds.length === 1 ? "student" : "students"} selected
              </span>
              <button
                type="button"
                onClick={() => setStudentPickerOpen(false)}
                className="rounded-xl bg-teal-700 px-4 py-2 text-sm font-bold text-white hover:bg-teal-800 dark:bg-teal-300 dark:text-slate-950"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
