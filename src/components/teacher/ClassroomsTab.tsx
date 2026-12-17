// Change history
// - 2026-12-17: Added an Existing class selector to the create classroom modal; selected class active students are assigned to the new teacher classroom.
// - 2026-12-17: Renamed classroom form labels from Name/Subject to Class/Module Code.
// - 2026-12-17: Removed the grade-range field from the classroom form and cards.
// - 2026-12-17: Moved student management to a dedicated Student List page; classroom cards now link to it with a Student List button.
// - 2026-12-17: Created teacher classroom management tab with classroom CRUD and student add/edit/block/remove.

"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Pencil, Plus, Trash2, Users, X } from "lucide-react";

type Classroom = {
  id: string;
  name: string;
  subject: string;
  description: string | null;
  members: { role: string }[];
  _count?: { members: number; lessons: number; quizzes: number };
};

type ClassroomForm = { name: string; subject: string; description: string; sourceClassroomId: string };

type SelectableClass = {
  id: string;
  name: string;
  subject: string;
  studentCount: number;
};

const emptyClassroomForm: ClassroomForm = { name: "", subject: "", description: "", sourceClassroomId: "" };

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
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  const [classroomModalOpen, setClassroomModalOpen] = useState(false);
  const [editingClassroom, setEditingClassroom] = useState<Classroom | null>(null);
  const [classroomForm, setClassroomForm] = useState<ClassroomForm>(emptyClassroomForm);

  async function load() {
    try {
      setLoading(true);
      const data = await requestJson("/api/teacher/classrooms");
      setClassrooms(data.classrooms || []);
      setAvailableClasses(data.availableClasses || []);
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
      description: classroom.description || "",
      sourceClassroomId: "",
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
        : classroomForm;
      await requestJson(
        editingClassroom ? `/api/teacher/classrooms/${editingClassroom.id}` : "/api/teacher/classrooms",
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
      await requestJson(`/api/teacher/classrooms/${classroom.id}`, { method: "DELETE" });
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
                    <p className="mt-2 text-xs font-semibold text-slate-500 dark:text-slate-400">{classroom._count?.lessons ?? 0} lessons · {classroom._count?.quizzes ?? 0} quizzes</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button type="button" onClick={() => openEditClassroom(classroom)} disabled={busy} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-sm font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-white/10 dark:text-slate-200 dark:hover:bg-white/5"><Pencil className="h-4 w-4" /> Edit</button>
                    <button type="button" onClick={() => deleteClassroom(classroom)} disabled={busy} className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 px-3 py-2 text-sm font-bold text-red-700 hover:bg-red-50 disabled:opacity-50"><Trash2 className="h-4 w-4" /> Delete</button>
                  </div>
                </div>

                <div className="mt-5 border-t border-slate-100 pt-4 dark:border-white/10">
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3 dark:border-white/10 dark:bg-white/5">
                    <div className="flex items-center gap-3">
                      <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-teal-100 text-teal-800 dark:bg-teal-300/15 dark:text-teal-200"><Users className="h-4 w-4" /></span>
                      <div>
                        <p className="text-sm font-bold text-slate-900 dark:text-white">Students</p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">{studentCount} {studentCount === 1 ? "student" : "students"}</p>
                      </div>
                    </div>
                    <Link href={`/teacher/classrooms/${classroom.id}/students`} className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-3 py-2 text-sm font-bold text-white hover:bg-teal-800">
                      Student List
                    </Link>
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
              <label className="text-sm font-bold text-slate-700 dark:text-slate-200">Class<input required maxLength={120} value={classroomForm.name} onChange={(e) => setClassroomForm({ ...classroomForm, name: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white" /></label>
              <label className="text-sm font-bold text-slate-700 dark:text-slate-200">Module Code<input required maxLength={100} value={classroomForm.subject} onChange={(e) => setClassroomForm({ ...classroomForm, subject: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white" /></label>
            </div>
            {!editingClassroom && (
              <label className="mt-4 block text-sm font-bold text-slate-700 dark:text-slate-200">
                Existing class
                <select
                  required
                  value={classroomForm.sourceClassroomId}
                  onChange={(e) => setClassroomForm({ ...classroomForm, sourceClassroomId: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white"
                >
                  <option value="">Select an existing class</option>
                  {availableClasses.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}{item.subject.trim() ? ` (${item.subject})` : ""} · {item.studentCount} {item.studentCount === 1 ? "student" : "students"}
                    </option>
                  ))}
                </select>
                <span className="mt-1.5 block text-xs font-medium text-slate-500 dark:text-slate-400">
                  Active students from the selected class will be assigned to this new classroom.
                </span>
                {availableClasses.length === 0 && (
                  <span className="mt-1.5 block text-xs font-semibold text-amber-700 dark:text-amber-300">
                    No existing classes are available yet. Ask an administrator to create a class first.
                  </span>
                )}
              </label>
            )}
            <label className="mt-4 block text-sm font-bold text-slate-700 dark:text-slate-200">Description<textarea rows={3} maxLength={1000} value={classroomForm.description} onChange={(e) => setClassroomForm({ ...classroomForm, description: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white" /></label>
            <div className="mt-6 flex justify-end gap-3">
              <button type="button" onClick={() => setClassroomModalOpen(false)} className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-bold text-slate-700">Cancel</button>
              <button type="submit" disabled={busy || (!editingClassroom && availableClasses.length === 0)} className="rounded-xl bg-navy px-5 py-2.5 text-sm font-bold text-white disabled:opacity-50">{busy ? "Saving…" : "Save classroom"}</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
