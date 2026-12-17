// Change history
// - 2026-12-17: Created teacher quizzes tab with create/edit/delete, question builder, and classroom assignment.

"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, Pencil, Plus, Trash2, X } from "lucide-react";

type ClassroomOption = { id: string; name: string };
type QuizQuestion = { prompt: string; options: string[]; correctAnswer: number };
type TeacherQuiz = {
  id: string;
  title: string;
  description: string;
  questions: QuizQuestion[];
  classrooms: ClassroomOption[];
  attemptCount: number;
  updatedAt: string;
};
type QuizForm = { title: string; description: string; classroomIds: string[]; questions: QuizQuestion[] };

const emptyQuestion = (): QuizQuestion => ({ prompt: "", options: ["", "", "", ""], correctAnswer: 0 });

async function requestJson(url: string, options?: RequestInit) {
  const response = await fetch(url, {
    ...options,
    headers: { "Content-Type": "application/json", ...(options?.headers || {}) },
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "Request failed.");
  return data;
}

export default function QuizzesTab() {
  const [quizzes, setQuizzes] = useState<TeacherQuiz[]>([]);
  const [classrooms, setClassrooms] = useState<ClassroomOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<TeacherQuiz | null>(null);
  const [form, setForm] = useState<QuizForm>({ title: "", description: "", classroomIds: [], questions: [emptyQuestion()] });

  async function load() {
    try {
      setLoading(true);
      const [quizData, classroomData] = await Promise.all([
        requestJson("/api/teacher/quizzes"),
        requestJson("/api/teacher/classrooms"),
      ]);
      setQuizzes(quizData.quizzes || []);
      setClassrooms((classroomData.classrooms || []).map((item: ClassroomOption) => ({ id: item.id, name: item.name })));
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load quizzes.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); }, []);

  function openCreate() {
    setEditing(null);
    setForm({ title: "", description: "", classroomIds: [], questions: [emptyQuestion()] });
    setModalOpen(true);
  }

  function openEdit(quiz: TeacherQuiz) {
    setEditing(quiz);
    setForm({
      title: quiz.title,
      description: quiz.description || "",
      classroomIds: quiz.classrooms.map((classroom) => classroom.id),
      questions: quiz.questions.length
        ? quiz.questions.map((question) => ({ prompt: question.prompt, options: [...question.options], correctAnswer: question.correctAnswer }))
        : [emptyQuestion()],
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

  function updateQuestion(index: number, patch: Partial<QuizQuestion>) {
    setForm((current) => ({
      ...current,
      questions: current.questions.map((question, i) => (i === index ? { ...question, ...patch } : question)),
    }));
  }

  function updateOption(questionIndex: number, optionIndex: number, value: string) {
    setForm((current) => ({
      ...current,
      questions: current.questions.map((question, i) => {
        if (i !== questionIndex) return question;
        const options = question.options.map((option, oi) => (oi === optionIndex ? value : option));
        return { ...question, options };
      }),
    }));
  }

  function addOption(questionIndex: number) {
    setForm((current) => ({
      ...current,
      questions: current.questions.map((question, i) => (i === questionIndex && question.options.length < 6 ? { ...question, options: [...question.options, ""] } : question)),
    }));
  }

  function removeOption(questionIndex: number, optionIndex: number) {
    setForm((current) => ({
      ...current,
      questions: current.questions.map((question, i) => {
        if (i !== questionIndex || question.options.length <= 2) return question;
        const options = question.options.filter((_, oi) => oi !== optionIndex);
        const correctAnswer = question.correctAnswer === optionIndex
          ? 0
          : question.correctAnswer > optionIndex ? question.correctAnswer - 1 : question.correctAnswer;
        return { ...question, options, correctAnswer };
      }),
    }));
  }

  function addQuestion() {
    setForm((current) => ({ ...current, questions: [...current.questions, emptyQuestion()] }));
  }

  function removeQuestion(index: number) {
    setForm((current) => ({ ...current, questions: current.questions.length <= 1 ? current.questions : current.questions.filter((_, i) => i !== index) }));
  }

  async function saveQuiz(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");

    const questions = form.questions.map((question) => {
      const paired = question.options
        .map((text, index) => ({ text: text.trim(), index }))
        .filter((item) => item.text.length > 0);
      return {
        prompt: question.prompt.trim(),
        options: paired.map((item) => item.text),
        correctAnswer: Math.max(paired.findIndex((item) => item.index === question.correctAnswer), 0),
      };
    });

    try {
      await requestJson(editing ? `/api/teacher/quizzes/${editing.id}` : "/api/teacher/quizzes", {
        method: editing ? "PATCH" : "POST",
        body: JSON.stringify({ ...form, questions }),
      });
      setModalOpen(false);
      setNotice(editing ? "Quiz updated." : "Quiz created and assigned.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save quiz.");
    } finally {
      setBusy(false);
    }
  }

  async function deleteQuiz(quiz: TeacherQuiz) {
    if (!window.confirm(`Delete quiz "${quiz.title}"? This cannot be undone.`)) return;
    setBusy(true);
    setError("");
    try {
      await requestJson(`/api/teacher/quizzes/${quiz.id}`, { method: "DELETE" });
      setNotice("Quiz deleted.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete quiz.");
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <p className="rounded-2xl bg-white p-6 text-sm text-slate-600 shadow-sm dark:bg-slate-800 dark:text-slate-300">Loading quizzes…</p>;

  return (
    <div className="space-y-5">
      {error && <p className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-semibold text-red-700">{error}</p>}
      {notice && <div className="flex items-start justify-between gap-3 rounded-xl border border-teal-200 bg-teal-50 p-3 text-sm font-semibold text-teal-900"><span>{notice}</span><button type="button" onClick={() => setNotice("")} aria-label="Dismiss"><X className="h-4 w-4" /></button></div>}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-slate-600 dark:text-slate-300">Build quizzes and choose which classes can take them.</p>
        <button type="button" onClick={openCreate} className="inline-flex items-center gap-2 rounded-xl bg-navy px-4 py-2.5 text-sm font-bold text-white hover:bg-navy/90">
          <Plus className="h-4 w-4" /> New quiz
        </button>
      </div>

      {quizzes.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-600 dark:border-white/10 dark:bg-slate-800 dark:text-slate-300">No quizzes yet. Create a quiz to assign it to your classrooms.</p>
      ) : (
        <div className="grid gap-4">
          {quizzes.map((quiz) => (
            <article key={quiz.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-slate-800">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <h2 className="text-lg font-black text-navy dark:text-white">{quiz.title}</h2>
                  {quiz.description && <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{quiz.description}</p>}
                  <p className="mt-2 text-xs font-semibold text-slate-500 dark:text-slate-400">{quiz.questions.length} {quiz.questions.length === 1 ? "question" : "questions"} · {quiz.attemptCount} {quiz.attemptCount === 1 ? "attempt" : "attempts"}</p>
                  <div className="mt-3 flex flex-wrap items-center gap-1.5">
                    {quiz.classrooms.length === 0 ? (
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-500 dark:bg-white/10 dark:text-slate-400">Not assigned to a class</span>
                    ) : quiz.classrooms.map((classroom) => (
                      <span key={classroom.id} className="rounded-full bg-teal-100 px-2.5 py-0.5 text-xs font-bold text-teal-800 dark:bg-teal-300/10 dark:text-teal-200">{classroom.name}</span>
                    ))}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button type="button" onClick={() => openEdit(quiz)} disabled={busy} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-sm font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-white/10 dark:text-slate-200 dark:hover:bg-white/5"><Pencil className="h-4 w-4" /> Edit</button>
                  <button type="button" onClick={() => deleteQuiz(quiz)} disabled={busy} className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 px-3 py-2 text-sm font-bold text-red-700 hover:bg-red-50 disabled:opacity-50"><Trash2 className="h-4 w-4" /> Delete</button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form onSubmit={saveQuiz} className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-3xl bg-white p-6 shadow-xl dark:bg-slate-800">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-xl font-black text-navy dark:text-white">{editing ? "Edit quiz" : "New quiz"}</h3>
              <button type="button" onClick={() => setModalOpen(false)} aria-label="Close"><X className="h-5 w-5" /></button>
            </div>
            <label className="block text-sm font-bold text-slate-700 dark:text-slate-200">Title<input required maxLength={200} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white" /></label>
            <label className="mt-4 block text-sm font-bold text-slate-700 dark:text-slate-200">Description<textarea rows={2} maxLength={1000} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white" /></label>

            <fieldset className="mt-4">
              <legend className="text-sm font-bold text-slate-700 dark:text-slate-200">Available to classes</legend>
              {classrooms.length === 0 ? <p className="mt-1 text-sm text-slate-500">Create a classroom first to assign this quiz.</p> : (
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

            <div className="mt-5 space-y-4">
              {form.questions.map((question, questionIndex) => (
                <section key={questionIndex} className="rounded-2xl border border-slate-200 p-4 dark:border-white/10">
                  <div className="mb-2 flex items-center justify-between">
                    <h4 className="text-sm font-black uppercase tracking-wide text-slate-600 dark:text-slate-300">Question {questionIndex + 1}</h4>
                    {form.questions.length > 1 && (
                      <button type="button" onClick={() => removeQuestion(questionIndex)} className="text-xs font-bold text-red-600 hover:underline">Remove question</button>
                    )}
                  </div>
                  <textarea required rows={2} maxLength={1000} value={question.prompt} onChange={(e) => updateQuestion(questionIndex, { prompt: e.target.value })} placeholder="Question prompt" className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white" />
                  <div className="mt-3 space-y-2">
                    {question.options.map((option, optionIndex) => (
                      <div key={optionIndex} className="flex items-center gap-2">
                        <input type="radio" name={`correct-${questionIndex}`} checked={question.correctAnswer === optionIndex} onChange={() => updateQuestion(questionIndex, { correctAnswer: optionIndex })} aria-label={`Mark option ${optionIndex + 1} correct`} className="h-4 w-4 text-teal-700" />
                        <input value={option} onChange={(e) => updateOption(questionIndex, optionIndex, e.target.value)} placeholder={`Option ${optionIndex + 1}${question.correctAnswer === optionIndex ? " (correct answer)" : ""}`} className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white" />
                        {question.options.length > 2 && (
                          <button type="button" onClick={() => removeOption(questionIndex, optionIndex)} aria-label="Remove option" className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"><X className="h-4 w-4" /></button>
                        )}
                      </div>
                    ))}
                  </div>
                  <div className="mt-2 flex items-center justify-between gap-2">
                    <p className="text-xs text-slate-500 dark:text-slate-400">Select the radio button beside the correct answer.</p>
                    {question.options.length < 6 && (
                      <button type="button" onClick={() => addOption(questionIndex)} className="inline-flex items-center gap-1 text-xs font-bold text-teal-700 hover:underline"><Plus className="h-3.5 w-3.5" /> Add option</button>
                    )}
                  </div>
                </section>
              ))}
              <button type="button" onClick={addQuestion} className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-bold text-slate-700 hover:bg-slate-50 dark:border-white/10 dark:text-slate-200 dark:hover:bg-white/5"><Plus className="h-4 w-4" /> Add question</button>
            </div>

            <div className="mt-6 flex justify-end gap-3">
              <button type="button" onClick={() => setModalOpen(false)} className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-bold text-slate-700">Cancel</button>
              <button type="submit" disabled={busy} className="inline-flex items-center gap-2 rounded-xl bg-navy px-5 py-2.5 text-sm font-bold text-white disabled:opacity-50"><CheckCircle2 className="h-4 w-4" /> {busy ? "Saving…" : editing ? "Save quiz" : "Create quiz"}</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
