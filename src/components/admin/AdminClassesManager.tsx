// Change history
// - 2026-12-17: Removed all Module Code references from admin class management UI (class list and class student views); admin-created classes store an empty module code until a teacher sets one.
// - 2026-12-17: Created admin Class Management component with add-class form and a list of every created class with Student List controls.

"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Plus, School, Users, X } from "lucide-react";
import ThemeToggle from "@/components/ThemeToggle";

type TeacherOption = {
  id: string;
  name: string | null;
  email: string;
};

type ClassroomRow = {
  id: string;
  name: string;
  subject: string;
  description: string | null;
  createdAt: string;
  createdBy: { id: string; name: string | null; email: string };
  studentCount: number;
};

/** Shared JSON fetch helper that returns parsed data or throws the API error. */
async function requestJson(url: string, options?: RequestInit) {
  const response = await fetch(url, {
    ...options,
    headers: { "Content-Type": "application/json", ...(options?.headers || {}) },
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(typeof data.error === "string" ? data.error : "Request failed.");
  return data;
}

/**
 * Admin Class Management screen.
 * Admins create classes (owned by a selected teacher) and open each class's
 * Student List control to manage the students enrolled in that class.
 */
export default function AdminClassesManager() {
  const [classrooms, setClassrooms] = useState<ClassroomRow[]>([]);
  const [teachers, setTeachers] = useState<TeacherOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  // Add-class form fields: Class, optional description, and teacher owner.
  // Module Code is intentionally not captured here; teachers set it in their classroom.
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [teacherId, setTeacherId] = useState("");

  /** Loads every classroom and the teacher options used by the add-class form. */
  async function load() {
    try {
      setLoading(true);
      const data = await requestJson("/api/admin/classes");
      const loadedClassrooms = (data.classrooms || []) as ClassroomRow[];
      const loadedTeachers = (data.teachers || []) as TeacherOption[];
      setClassrooms(loadedClassrooms);
      setTeachers(loadedTeachers);
      setTeacherId((current) => current || loadedTeachers[0]?.id || "");
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load classes.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void load(); }, []);

  /** Creates a new classroom owned by the selected teacher. */
  async function createClass(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await requestJson("/api/admin/classes", {
        method: "POST",
        body: JSON.stringify({ name, description, teacherId }),
      });
      setNotice(`Class "${name}" created.`);
      setName("");
      setDescription("");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create the class.");
    } finally {
      setBusy(false);
    }
  }

  const fieldClass = "mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/15 dark:border-white/10 dark:bg-slate-900 dark:text-white";

  return (
    <main className="min-h-screen bg-[#f5f7f2] dark:bg-[#101a1a]">
      <header className="sticky top-0 z-20 border-b border-gray-200 bg-white/85 backdrop-blur-xl dark:border-white/10 dark:bg-[#172625]/90">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
          <Link href="/admin" className="inline-flex items-center gap-2 text-sm font-semibold text-gray-600 hover:text-teal-700 dark:text-slate-300 dark:hover:text-teal-300">
            <ArrowLeft className="h-4 w-4" /> Admin
          </Link>
          <span className="font-bold text-gray-900 dark:text-white">Class Management</span>
          <ThemeToggle />
        </div>
      </header>

      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
        <div className="mb-6">
          <p className="text-sm font-extrabold uppercase tracking-[.16em] text-teal-700 dark:text-teal-300">Classes & students</p>
          <h1 className="mt-1 text-3xl font-black tracking-tight text-gray-900 dark:text-white">Class Management</h1>
          <p className="mt-2 max-w-2xl text-sm text-gray-600 dark:text-slate-300">
            Create classes and open a class's Student List to import, add, edit, remove, or re-assign students.
          </p>
        </div>

        {error && (
          <div className="mb-5 flex items-start justify-between gap-3 rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-semibold text-red-700 dark:border-red-300/20 dark:bg-red-950/40 dark:text-red-200">
            <span>{error}</span>
            <button type="button" onClick={() => setError("")} aria-label="Dismiss error"><X className="h-4 w-4" /></button>
          </div>
        )}
        {notice && (
          <div className="mb-5 flex items-start justify-between gap-3 rounded-xl border border-teal-200 bg-teal-50 p-3 text-sm font-semibold text-teal-900 dark:border-teal-300/20 dark:bg-teal-300/10 dark:text-teal-100">
            <span>{notice}</span>
            <button type="button" onClick={() => setNotice("")} aria-label="Dismiss notice"><X className="h-4 w-4" /></button>
          </div>
        )}

        <section className="mb-6 rounded-3xl border border-sky-400 bg-sky-100 p-6 shadow-sm dark:border-white/10 dark:bg-slate-800 sm:p-8">
          <h2 className="flex items-center gap-2 text-xl font-black text-gray-900 dark:text-white"><Plus className="h-5 w-5" /> Add class</h2>
          <p className="mt-1 text-sm text-gray-600 dark:text-slate-300">
            The selected teacher owns and manages the class content; administrators manage its student list.
          </p>
          <form onSubmit={createClass} className="mt-5 grid gap-4 md:grid-cols-2">
            <label className="block text-sm font-bold text-slate-700 dark:text-slate-200">Class
              <input required maxLength={120} value={name} onChange={(event) => setName(event.target.value)} placeholder="e.g. Biology 101" className={fieldClass} />
            </label>
            <label className="block text-sm font-bold text-slate-700 dark:text-slate-200">Teacher
              {teachers.length === 0 ? (
                <span className="mt-1 block rounded-xl border border-amber-200 bg-amber-50 p-2.5 text-xs font-semibold text-amber-800 dark:border-amber-300/30 dark:bg-amber-300/10 dark:text-amber-100">
                  No teacher accounts exist yet. Create a teacher account in User Management first.
                </span>
              ) : (
                <select required value={teacherId} onChange={(event) => setTeacherId(event.target.value)} className={fieldClass}>
                  {teachers.map((teacher) => (
                    <option key={teacher.id} value={teacher.id}>{teacher.name || teacher.email} ({teacher.email})</option>
                  ))}
                </select>
              )}
            </label>
            <label className="block text-sm font-bold text-slate-700 dark:text-slate-200">Description (optional)
              <input maxLength={1000} value={description} onChange={(event) => setDescription(event.target.value)} className={fieldClass} />
            </label>
            <div className="flex justify-end md:col-span-2">
              <button type="submit" disabled={busy || teachers.length === 0} className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-5 py-2.5 text-sm font-bold text-white hover:bg-teal-800 disabled:opacity-50">
                <Plus className="h-4 w-4" /> {busy ? "Creating…" : "Add class"}
              </button>
            </div>
          </form>
        </section>

        <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-slate-800 sm:p-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-xl font-black text-gray-900 dark:text-white"><School className="h-5 w-5" /> Created classes</h2>
            <span className="text-sm font-semibold text-slate-500 dark:text-slate-400">{classrooms.length} {classrooms.length === 1 ? "class" : "classes"}</span>
          </div>

          {loading ? (
            <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-500 dark:bg-white/5 dark:text-slate-400">Loading classes…</p>
          ) : classrooms.length === 0 ? (
            <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-500 dark:bg-white/5 dark:text-slate-400">No classes have been created yet. Use Add class above.</p>
          ) : (
            <ul className="grid gap-3 md:grid-cols-2">
              {classrooms.map((classroom) => (
                <li key={classroom.id} className="flex flex-col justify-between rounded-2xl border border-slate-200 p-4 dark:border-white/10">
                  <div>
                    <h3 className="text-base font-black text-slate-900 dark:text-white">{classroom.name}</h3>
                    {classroom.description && <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{classroom.description}</p>}
                    <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                      Teacher: {classroom.createdBy.name || classroom.createdBy.email}
                    </p>
                  </div>
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-sm font-bold text-slate-600 dark:text-slate-300">
                      <Users className="h-4 w-4" /> {classroom.studentCount} {classroom.studentCount === 1 ? "student" : "students"}
                    </span>
                    <Link
                      href={`/admin/classes/${classroom.id}/students`}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3 py-2 text-xs font-bold text-white hover:bg-teal-800"
                    >
                      <Users className="h-3.5 w-3.5" /> Student List
                    </Link>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </main>
  );
}
