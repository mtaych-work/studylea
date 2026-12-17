// Change history
// - 2026-12-17: Created admin quiz management page to review generated quizzes, top up the question bank, set time limits, edit questions, publish, and delete.

"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowLeft, CheckCircle2, ClipboardList, Clock, ListPlus, Pencil, Plus, Trash2, X } from "lucide-react";
import ThemeToggle from "@/components/ThemeToggle";

type QuizQuestion = { prompt: string; options: string[]; correctAnswer: number };
type AdminQuiz = {
  id: string;
  title: string;
  description: string;
  questions: QuizQuestion[];
  durationMinutes: number | null;
  status: string;
  classrooms: { id: string; name: string }[];
  sourceLessons: { id: string; title: string }[];
  createdBy: { id: string; name: string | null; email: string } | null;
  attemptCount: number;
  updatedAt: string;
};
type EditForm = {
  title: string;
  description: string;
  durationMinutes: string;
  status: string;
  questions: QuizQuestion[];
};
type Message = { text: string; error: boolean } | null;

const emptyQuestion = (): QuizQuestion => ({ prompt: "", options: ["", "", "", ""], correctAnswer: 0 });
const jsonHeaders = { "Content-Type": "application/json" };

async function requestJson(url: string, options?: RequestInit) {
  const response = await fetch(url, { ...options, headers: { ...jsonHeaders, ...(options?.headers || {}) } });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "Request failed.");
  return data;
}

export default function AdminQuizzesPage() {
  const [quizzes, setQuizzes] = useState<AdminQuiz[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<Message>(null);
  const [topUpCounts, setTopUpCounts] = useState<Record<string, number>>({});
  const [editing, setEditing] = useState<AdminQuiz | null>(null);
  const [form, setForm] = useState<EditForm>({ title: "", description: "", durationMinutes: "", status: "GENERATED", questions: [] });

  async function load() {
    try {
      const data = await requestJson("/api/admin/quizzes");
      setQuizzes(data.quizzes ?? []);
    } catch (error) {
      setMessage({ text: error instanceof Error ? error.message : "Could not load quizzes.", error: true });
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void load(); }, []);

  function openEdit(quiz: AdminQuiz) {
    setEditing(quiz);
    setForm({
      title: quiz.title,
      description: quiz.description || "",
      durationMinutes: quiz.durationMinutes ? String(quiz.durationMinutes) : "",
      status: quiz.status,
      questions: quiz.questions.length
        ? quiz.questions.map((question) => ({ prompt: question.prompt, options: [...question.options], correctAnswer: question.correctAnswer }))
        : [emptyQuestion()],
    });
    setMessage(null);
  }

  function closeEdit() {
    setEditing(null);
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
        return { ...question, options: question.options.map((option, oi) => (oi === optionIndex ? value : option)) };
      }),
    }));
  }

  function addOption(questionIndex: number) {
    setForm((current) => ({
      ...current,
      questions: current.questions.map((question, i) => (
        i === questionIndex && question.options.length < 6 ? { ...question, options: [...question.options, ""] } : question
      )),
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
    setForm((current) => ({
      ...current,
      questions: current.questions.length <= 1 ? current.questions : current.questions.filter((_, i) => i !== index),
    }));
  }

  async function saveEdit(event: React.FormEvent) {
    event.preventDefault();
    if (!editing) return;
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

    setBusy("edit");
    setMessage(null);
    try {
      await requestJson(`/api/admin/quizzes/${editing.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          title: form.title,
          description: form.description,
          durationMinutes: form.durationMinutes.trim() === "" ? null : Number(form.durationMinutes),
          status: form.status,
          questions,
        }),
      });
      setMessage({ text: "Quiz updated.", error: false });
      closeEdit();
      await load();
    } catch (error) {
      setMessage({ text: error instanceof Error ? error.message : "Could not update quiz.", error: true });
    } finally {
      setBusy(null);
    }
  }

  async function topUp(quiz: AdminQuiz) {
    const count = Math.max(1, Math.min(20, Math.floor(topUpCounts[quiz.id] || 5)));
    setBusy(`topup-${quiz.id}`);
    setMessage(null);
    try {
      const data = await requestJson(`/api/admin/quizzes/${quiz.id}/top-up`, {
        method: "POST",
        body: JSON.stringify({ count }),
      });
      setMessage({ text: `Added ${data.added} question${data.added === 1 ? "" : "s"} to "${quiz.title}".`, error: false });
      await load();
    } catch (error) {
      setMessage({ text: error instanceof Error ? error.message : "Could not top up the question bank.", error: true });
    } finally {
      setBusy(null);
    }
  }

  async function publish(quiz: AdminQuiz) {
    setBusy(`publish-${quiz.id}`);
    setMessage(null);
    try {
      await requestJson(`/api/admin/quizzes/${quiz.id}`, { method: "PATCH", body: JSON.stringify({ status: "PUBLISHED" }) });
      setMessage({ text: `"${quiz.title}" is now published to its assigned classes.`, error: false });
      await load();
    } catch (error) {
      setMessage({ text: error instanceof Error ? error.message : "Could not publish quiz.", error: true });
    } finally {
      setBusy(null);
    }
  }

  async function remove(quiz: AdminQuiz) {
    if (!window.confirm(`Delete quiz "${quiz.title}"? This cannot be undone.`)) return;
    setBusy(`delete-${quiz.id}`);
    setMessage(null);
    try {
      await requestJson(`/api/admin/quizzes/${quiz.id}`, { method: "DELETE" });
      setMessage({ text: "Quiz deleted.", error: false });
      await load();
    } catch (error) {
      setMessage({ text: error instanceof Error ? error.message : "Could not delete quiz.", error: true });
    } finally {
      setBusy(null);
    }
  }

  const pendingCount = quizzes.filter((quiz) => quiz.status === "GENERATED").length;

  return (
    <div className="min-h-screen bg-[#f5f7f2] dark:bg-[#101a1a]">
      <nav className="border-b border-slate-200 bg-white/90 dark:border-white/10 dark:bg-[#172625]/95">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
          <Link href="/admin" className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white/70 px-3.5 py-2 text-sm font-semibold text-slate-600 shadow-sm transition hover:border-teal-300 hover:bg-teal-50 hover:text-teal-800 dark:border-white/10 dark:bg-white/5 dark:text-slate-300">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Back to Admin
          </Link>
          <ThemeToggle />
        </div>
      </nav>

      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="inline-flex items-center gap-2 text-xs font-extrabold uppercase tracking-[.14em] text-teal-700 dark:text-aqua">
              <ClipboardList className="h-4 w-4" /> Classroom Quizzes
            </p>
            <h1 className="mt-2 text-3xl font-black text-navy dark:text-white">Quiz Management</h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
              Review quizzes generated from teacher lessons, top up the question bank, set time limits, and edit or publish quizzes.
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm shadow-sm dark:border-white/10 dark:bg-slate-800">
            <span className="font-black text-navy dark:text-white">{quizzes.length}</span> total ·{" "}
            <span className="font-black text-amber-700 dark:text-amber-300">{pendingCount}</span> awaiting review
          </div>
        </div>

        {message && (
          <div className={`mt-5 flex items-start justify-between gap-3 rounded-xl border p-3 text-sm font-semibold ${message.error ? "border-red-200 bg-red-50 text-red-700" : "border-teal-200 bg-teal-50 text-teal-900"}`}>
            <span>{message.text}</span>
            <button type="button" onClick={() => setMessage(null)} aria-label="Dismiss"><X className="h-4 w-4" /></button>
          </div>
        )}

        {loading ? (
          <p className="mt-6 rounded-2xl bg-white p-6 text-sm text-slate-600 shadow-sm dark:bg-slate-800 dark:text-slate-300">Loading quizzes…</p>
        ) : quizzes.length === 0 ? (
          <p className="mt-6 rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-600 dark:border-white/10 dark:bg-slate-800 dark:text-slate-300">
            No classroom quizzes have been created yet. Quizzes generated by teachers will appear here for review.
          </p>
        ) : (
          <div className="mt-6 grid gap-5">
            {quizzes.map((quiz) => (
              <article key={quiz.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-slate-800">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-lg font-black text-navy dark:text-white">{quiz.title}</h2>
                      <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${quiz.status === "GENERATED" ? "bg-amber-100 text-amber-800" : "bg-emerald-100 text-emerald-700"}`}>
                        {quiz.status === "GENERATED" ? "Awaiting review" : "Published"}
                      </span>
                    </div>
                    {quiz.description && <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{quiz.description}</p>}
                    <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-semibold text-slate-500 dark:text-slate-400">
                      <span>{quiz.questions.length} {quiz.questions.length === 1 ? "question" : "questions"} in bank</span>
                      <span className="inline-flex items-center gap-1"><Clock className="h-3.5 w-3.5" /> {quiz.durationMinutes ? `${quiz.durationMinutes} min limit` : "No time limit"}</span>
                      <span>{quiz.attemptCount} {quiz.attemptCount === 1 ? "attempt" : "attempts"}</span>
                      {quiz.createdBy && <span>By {quiz.createdBy.name || quiz.createdBy.email}</span>}
                    </p>
                    {quiz.sourceLessons.length > 0 && (
                      <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                        Source lessons: {quiz.sourceLessons.map((lesson) => lesson.title).join(", ")}
                      </p>
                    )}
                    <div className="mt-3 flex flex-wrap items-center gap-1.5">
                      {quiz.classrooms.length === 0 ? (
                        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-500 dark:bg-white/10 dark:text-slate-400">Not assigned to a class</span>
                      ) : quiz.classrooms.map((classroom) => (
                        <span key={classroom.id} className="rounded-full bg-teal-100 px-2.5 py-0.5 text-xs font-bold text-teal-800 dark:bg-teal-300/10 dark:text-teal-200">{classroom.name}</span>
                      ))}
                    </div>
                  </div>

                  <div className="flex flex-col items-stretch gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <button type="button" onClick={() => openEdit(quiz)} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-sm font-bold text-slate-700 hover:bg-slate-50 dark:border-white/10 dark:text-slate-200 dark:hover:bg-white/5">
                        <Pencil className="h-4 w-4" /> Review & edit
                      </button>
                      {quiz.status === "GENERATED" && (
                        <button type="button" onClick={() => publish(quiz)} disabled={busy === `publish-${quiz.id}`} className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3 py-2 text-sm font-bold text-white hover:bg-teal-800 disabled:opacity-50">
                          <CheckCircle2 className="h-4 w-4" /> Publish
                        </button>
                      )}
                      <button type="button" onClick={() => remove(quiz)} disabled={busy === `delete-${quiz.id}`} className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 px-3 py-2 text-sm font-bold text-red-700 hover:bg-red-50 disabled:opacity-50">
                        <Trash2 className="h-4 w-4" /> Delete
                      </button>
                    </div>
                    <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 dark:border-white/10 dark:bg-white/5">
                      <ListPlus className="h-4 w-4 text-slate-500" />
                      <label className="text-xs font-bold text-slate-600 dark:text-slate-300" htmlFor={`topup-${quiz.id}`}>Top up</label>
                      <input
                        id={`topup-${quiz.id}`}
                        type="number"
                        min={1}
                        max={20}
                        value={topUpCounts[quiz.id] ?? 5}
                        onChange={(e) => setTopUpCounts((current) => ({ ...current, [quiz.id]: Math.max(1, Math.min(20, Number(e.target.value) || 1)) }))}
                        className="w-14 rounded-lg border border-slate-300 bg-white px-2 py-1 text-sm text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white"
                      />
                      <button type="button" onClick={() => topUp(quiz)} disabled={busy === `topup-${quiz.id}` || quiz.sourceLessons.length === 0} title={quiz.sourceLessons.length === 0 ? "Only quizzes linked to source lessons can be topped up" : "Add questions from the linked lessons"} className="rounded-lg bg-navy px-3 py-1.5 text-xs font-bold text-white disabled:opacity-40">
                        {busy === `topup-${quiz.id}` ? "Adding…" : "Add questions"}
                      </button>
                    </div>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </main>

      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form onSubmit={saveEdit} className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-3xl bg-white p-6 shadow-xl dark:bg-slate-800">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-xl font-black text-navy dark:text-white">Review & edit quiz</h3>
              <button type="button" onClick={closeEdit} aria-label="Close"><X className="h-5 w-5" /></button>
            </div>
            {message?.error && <p className="mb-3 rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-semibold text-red-700">{message.text}</p>}

            <label className="block text-sm font-bold text-slate-700 dark:text-slate-200">Title
              <input required maxLength={200} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white" />
            </label>
            <label className="mt-4 block text-sm font-bold text-slate-700 dark:text-slate-200">Description
              <textarea rows={2} maxLength={1000} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white" />
            </label>

            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <label className="block text-sm font-bold text-slate-700 dark:text-slate-200">Time limit (minutes)
                <input type="number" min={1} max={600} placeholder="No time limit" value={form.durationMinutes} onChange={(e) => setForm({ ...form, durationMinutes: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white" />
                <span className="mt-1 block text-xs font-normal text-slate-500 dark:text-slate-400">Leave blank for no limit. Students auto-submit when time runs out.</span>
              </label>
              <label className="block text-sm font-bold text-slate-700 dark:text-slate-200">Status
                <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white">
                  <option value="GENERATED">Awaiting review (hidden from students)</option>
                  <option value="PUBLISHED">Published (visible to assigned classes)</option>
                </select>
              </label>
            </div>

            <div className="mt-5 space-y-4">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-black uppercase tracking-wide text-slate-600 dark:text-slate-300">Question bank ({form.questions.length})</h4>
                {form.questions.length < 50 && (
                  <button type="button" onClick={addQuestion} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-white/10 dark:text-slate-200 dark:hover:bg-white/5">
                    <Plus className="h-3.5 w-3.5" /> Add question
                  </button>
                )}
              </div>
              {form.questions.map((question, questionIndex) => (
                <section key={questionIndex} className="rounded-2xl border border-slate-200 p-4 dark:border-white/10">
                  <div className="mb-2 flex items-center justify-between">
                    <h5 className="text-sm font-black text-slate-700 dark:text-slate-200">Question {questionIndex + 1}</h5>
                    {form.questions.length > 1 && (
                      <button type="button" onClick={() => removeQuestion(questionIndex)} className="inline-flex items-center gap-1 text-xs font-bold text-red-600 hover:underline">
                        <Trash2 className="h-3.5 w-3.5" /> Remove question
                      </button>
                    )}
                  </div>
                  <textarea required rows={2} maxLength={1000} value={question.prompt} onChange={(e) => updateQuestion(questionIndex, { prompt: e.target.value })} placeholder="Question prompt" className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white" />
                  <div className="mt-3 space-y-2">
                    {question.options.map((option, optionIndex) => (
                      <div key={optionIndex} className="flex items-center gap-2">
                        <input type="radio" name={`admin-correct-${questionIndex}`} checked={question.correctAnswer === optionIndex} onChange={() => updateQuestion(questionIndex, { correctAnswer: optionIndex })} aria-label={`Mark option ${optionIndex + 1} correct`} className="h-4 w-4 text-teal-700" />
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
            </div>

            <div className="mt-6 flex justify-end gap-3">
              <button type="button" onClick={closeEdit} className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-bold text-slate-700">Cancel</button>
              <button type="submit" disabled={busy === "edit"} className="inline-flex items-center gap-2 rounded-xl bg-navy px-5 py-2.5 text-sm font-bold text-white disabled:opacity-50">
                <CheckCircle2 className="h-4 w-4" /> {busy === "edit" ? "Saving…" : "Save quiz"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
