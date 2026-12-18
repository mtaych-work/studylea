// Change history
// - 2026-12-17: Created tutor lessons tab with create/edit/delete and classroom assignment.

"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { BookOpen, ExternalLink, Pencil, Plus, Trash2, X } from "lucide-react";

type ClassroomOption = { id: string; name: string };

type TutorLesson = {
  id: string;
  urlKey: string;
  title: string;
  summary: string;
  description: string;
  content: string;
  difficulty: string;
  categoryName: string;
  classrooms: ClassroomOption[];
  updatedAt: string;
};

type LessonForm = {
  title: string;
  subject: string;
  summary: string;
  content: string;
  difficulty: string;
  classroomIds: string[];
};

const emptyForm: LessonForm = { title: "", subject: "", summary: "", content: "", difficulty: "beginner", classroomIds: [] };

async function requestJson(url: string, options?: RequestInit) {
  const response = await fetch(url, {
    ...options,
    headers: { "Content-Type": "application/json", ...(options?.headers || {}) },
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "Request failed.");
  return data;
}

export default function LessonsTab() {
  const [lessons, setLessons] = useState<TutorLesson[]>([]);
  const [classrooms, setClassrooms] = useState<ClassroomOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<TutorLesson | null>(null);
  const [form, setForm] = useState<LessonForm>(emptyForm);

  async function load() {
    try {
      setLoading(true);
      const [lessonData, classroomData] = await Promise.all([
        requestJson("/api/tutor/lessons"),
        requestJson("/api/tutor/classrooms"),
      ]);
      setLessons(lessonData.lessons || []);
      setClassrooms((classroomData.classrooms || []).map((item: ClassroomOption) => ({ id: item.id, name: item.name })));
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load lessons.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); }, []);

  function openCreate() {
    setEditing(null);
    setForm(emptyForm);
    setModalOpen(true);
  }

  function openEdit(lesson: TutorLesson) {
    setEditing(lesson);
    setForm({
      title: lesson.title,
      subject: lesson.categoryName,
      summary: lesson.summary || lesson.description || "",
      content: lesson.content,
      difficulty: lesson.difficulty || "beginner",
      classroomIds: lesson.classrooms.map((classroom) => classroom.id),
    });
    setModalOpen(true);
  }

  function toggleClassroom(id: string) {
    setForm((current) => ({
      ...current,
      classroomIds: current.classroomIds.includes(id)
        ? current.classroomIds.filter((item) => item !== id)
        : [...current.classroomIds, id],
    }));
  }

  async function saveLesson(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await requestJson(editing ? `/api/tutor/lessons/${editing.id}` : "/api/tutor/lessons", {
        method: editing ? "PATCH" : "POST",
        body: JSON.stringify(form),
      });
      setModalOpen(false);
      setNotice(editing ? "Lesson updated." : "Lesson created and assigned.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save lesson.");
    } finally {
      setBusy(false);
    }
  }

  async function deleteLesson(lesson: TutorLesson) {
    if (!window.confirm(`Delete lesson "${lesson.title}"? This cannot be undone.`)) return;
    setBusy(true);
    setError("");
    try {
      await requestJson(`/api/tutor/lessons/${lesson.id}`, { method: "DELETE" });
      setNotice("Lesson deleted.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete lesson.");
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <p className="rounded-2xl bg-white p-6 text-sm text-slate-600 shadow-sm dark:bg-slate-800 dark:text-slate-300">Loading lessons…</p>;

  return (
    <div className="space-y-5">
      {error && <p className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-semibold text-red-700">{error}</p>}
      {notice && <div className="flex items-start justify-between gap-3 rounded-xl border border-teal-200 bg-teal-50 p-3 text-sm font-semibold text-teal-900"><span>{notice}</span><button type="button" onClick={() => setNotice("")} aria-label="Dismiss"><X className="h-4 w-4" /></button></div>}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-slate-600 dark:text-slate-300">Create lessons and choose which classes can see them.</p>
        <button type="button" onClick={openCreate} className="inline-flex items-center gap-2 rounded-xl bg-navy px-4 py-2.5 text-sm font-bold text-white hover:bg-navy/90">
          <Plus className="h-4 w-4" /> New lesson
        </button>
      </div>

      {lessons.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-600 dark:border-white/10 dark:bg-slate-800 dark:text-slate-300">No lessons yet. Create a lesson to assign it to your classrooms.</p>
      ) : (
        <div className="grid gap-4">
          {lessons.map((lesson) => (
            <article key={lesson.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-slate-800">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <BookOpen className="h-4 w-4 text-teal-700 dark:text-aqua" />
                    <h2 className="text-lg font-black text-navy dark:text-white">{lesson.title}</h2>
                    <span className="rounded-full bg-aqua/15 px-2.5 py-0.5 text-xs font-bold capitalize text-teal-800 dark:text-aqua">{lesson.difficulty}</span>
                  </div>
                  <p className="mt-1 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">{lesson.categoryName}</p>
                  {(lesson.summary || lesson.description) && <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">{lesson.summary || lesson.description}</p>}
                  <div className="mt-3 flex flex-wrap items-center gap-1.5">
                    {lesson.classrooms.length === 0 ? (
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-500 dark:bg-white/10 dark:text-slate-400">Not assigned to a class</span>
                    ) : lesson.classrooms.map((classroom) => (
                      <span key={classroom.id} className="rounded-full bg-teal-100 px-2.5 py-0.5 text-xs font-bold text-teal-800 dark:bg-teal-300/10 dark:text-teal-200">{classroom.name}</span>
                    ))}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <a href={`/lessons/${lesson.urlKey}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-sm font-bold text-slate-700 hover:bg-slate-50 dark:border-white/10 dark:text-slate-200 dark:hover:bg-white/5"><ExternalLink className="h-4 w-4" /> View</a>
                  <Link href={`/tutor/lessons/${lesson.id}/edit`} className="inline-flex items-center gap-1.5 rounded-lg border border-teal-200 px-3 py-2 text-sm font-bold text-teal-800 hover:bg-teal-50 dark:border-teal-300/30 dark:text-teal-200 dark:hover:bg-teal-300/10"><Pencil className="h-4 w-4" /> Edit &amp; AI resources</Link>
                  <button type="button" onClick={() => openEdit(lesson)} disabled={busy} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-sm font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-white/10 dark:text-slate-200 dark:hover:bg-white/5"><Pencil className="h-4 w-4" /> Quick Edit</button>
                  <button type="button" onClick={() => deleteLesson(lesson)} disabled={busy} className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 px-3 py-2 text-sm font-bold text-red-700 hover:bg-red-50 disabled:opacity-50"><Trash2 className="h-4 w-4" /> Delete</button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form onSubmit={saveLesson} className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-3xl bg-white p-6 shadow-xl dark:bg-slate-800">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-xl font-black text-navy dark:text-white">{editing ? "Edit lesson" : "New lesson"}</h3>
              <button type="button" onClick={() => setModalOpen(false)} aria-label="Close"><X className="h-5 w-5" /></button>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="text-sm font-bold text-slate-700 dark:text-slate-200">Title<input required maxLength={200} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white" /></label>
              <label className="text-sm font-bold text-slate-700 dark:text-slate-200">Subject<input required maxLength={100} value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white" /></label>
            </div>
            <label className="mt-4 block text-sm font-bold text-slate-700 dark:text-slate-200">Summary<input maxLength={500} value={form.summary} onChange={(e) => setForm({ ...form, summary: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white" /></label>
            <label className="mt-4 block text-sm font-bold text-slate-700 dark:text-slate-200">Lesson content<textarea required rows={8} value={form.content} onChange={(e) => setForm({ ...form, content: e.target.value })} placeholder="Write the lesson. Separate paragraphs with a blank line." className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white" /></label>
            <label className="mt-4 block text-sm font-bold text-slate-700 dark:text-slate-200">Difficulty<select value={form.difficulty} onChange={(e) => setForm({ ...form, difficulty: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white sm:w-56"><option value="beginner">Beginner</option><option value="intermediate">Intermediate</option><option value="advanced">Advanced</option></select></label>
            <fieldset className="mt-4">
              <legend className="text-sm font-bold text-slate-700 dark:text-slate-200">Available to classes</legend>
              {classrooms.length === 0 ? <p className="mt-1 text-sm text-slate-500">Create a classroom first to assign this lesson.</p> : (
                <div className="mt-2 grid gap-2 sm:grid-cols-2">
                  {classrooms.map((classroom) => (
                    <label key={classroom.id} className="flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700 dark:border-white/10 dark:text-slate-200">
                      <input type="checkbox" checked={form.classroomIds.includes(classroom.id)} onChange={() => toggleClassroom(classroom.id)} className="h-4 w-4 rounded border-slate-300 text-teal-700" />
                      {classroom.name}
                    </label>
                  ))}
                </div>
              )}
            </fieldset>
            <div className="mt-6 flex justify-end gap-3">
              <button type="button" onClick={() => setModalOpen(false)} className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-bold text-slate-700">Cancel</button>
              <button type="submit" disabled={busy} className="rounded-xl bg-navy px-5 py-2.5 text-sm font-bold text-white disabled:opacity-50">{busy ? "Saving…" : editing ? "Save lesson" : "Create lesson"}</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
