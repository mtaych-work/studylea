// Change history
// - 2026-12-17: Added lesson-selection quiz generation entry and status/source-lesson display for generated drafts.
// - 2026-12-17: Created teacher quizzes tab with create/edit/delete, question builder, and classroom assignment.

"use client";

import { useEffect, useState } from "react";
import { BookOpen, CheckCircle2, Clock, Pencil, Plus, Sparkles, Trash2, X } from "lucide-react";

type ClassroomOption = { id: string; name: string };
type LessonOption = { id: string; title: string; categoryName?: string };
type QuizQuestion = { prompt: string; options: string[]; correctAnswer: number };
type TeacherQuiz = {
  id: string;
  title: string;
  description: string;
  questions: QuizQuestion[];
  classrooms: ClassroomOption[];
  sourceLessons: { id: string; title: string }[];
  durationMinutes: number | null;
  status: string;
  attemptCount: number;
  updatedAt: string;
};
type QuizForm = { title: string; description: string; classroomIds: string[]; questions: QuizQuestion[] };
type GenerateForm = {
  lessonIds: string[];
  title: string;
  description: string;
  classroomIds: string[];
  questionCount: number;
};

const emptyQuestion = (): QuizQuestion => ({ prompt: "", options: ["", "", "", ""], correctAnswer: 0 });
const emptyGenerateForm: GenerateForm = { lessonIds: [], title: "", description: "", classroomIds: [], questionCount: 5 };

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
  const [lessons, setLessons] = useState<LessonOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<TeacherQuiz | null>(null);
  const [form, setForm] = useState<QuizForm>({ title: "", description: "", classroomIds: [], questions: [emptyQuestion()] });
  const [generateModalOpen, setGenerateModalOpen] = useState(false);
  const [generateForm, setGenerateForm] = useState<GenerateForm>(emptyGenerateForm);

  async function load() {
    try {
      setLoading(true);
      const [quizData, classroomData, lessonData] = await Promise.all([
        requestJson("/api/teacher/quizzes"),
        requestJson("/api/teacher/classrooms"),
        requestJson("/api/teacher/lessons"),
      ]);
      setQuizzes(quizData.quizzes || []);
      setClassrooms((classroomData.classrooms || []).map((item: ClassroomOption) => ({ id: item.id, name: item.name })));
      setLessons((lessonData.lessons || []).map((item: LessonOption & { categoryName?: string }) => ({
        id: item.id,
        title: item.title,
        categoryName: item.categoryName,
      })));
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

  function openGenerate() {
    setGenerateForm(emptyGenerateForm);
    setError("");
    setGenerateModalOpen(true);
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

  function toggleGenerateLesson(id: string) {
    setGenerateForm((current) => ({
      ...current,
      lessonIds: current.lessonIds.includes(id)
        ? current.lessonIds.filter((item) => item !== id)
        : [...current.lessonIds, id],
    }));
  }

  function toggleGenerateClassroom(id: string) {
    setGenerateForm((current) => ({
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

  async function submitGenerate(event: React.FormEvent) {
    event.preventDefault();
    if (generateForm.lessonIds.length === 0) {
      setError("Select at least one lesson to generate a quiz from.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await requestJson("/api/teacher/quizzes/generate", {
        method: "POST",
        body: JSON.stringify(generateForm),
      });
      setGenerateModalOpen(false);
      setNotice("Quiz draft generated from the selected lessons and sent to the admin for review.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not generate the quiz.");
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

      <section className="rounded-2xl border border-violet-200 bg-gradient-to-br from-violet-50 via-white to-teal-50 p-5 dark:border-violet-300/20 dark:from-violet-300/10 dark:via-slate-800 dark:to-teal-300/5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex min-w-0 items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-violet-200 text-violet-800 dark:bg-violet-300/15 dark:text-violet-200"><Sparkles className="h-5 w-5" /></span>
            <div>
              <h2 className="text-base font-black text-navy dark:text-white">Generate quiz from lessons</h2>
              <p className="mt-1 max-w-2xl text-sm text-slate-600 dark:text-slate-300">Select the lessons you are planning to generate a quiz for. The draft is sent to the admin to top up the question bank, set a time limit, and review before students can take it.</p>
            </div>
          </div>
          <button type="button" onClick={openGenerate} className="inline-flex items-center gap-2 rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-bold text-white hover:bg-teal-800">
            <Sparkles className="h-4 w-4" /> Select lessons
          </button>
        </div>
      </section>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-slate-600 dark:text-slate-300">Build quizzes and choose which classes can take them.</p>
        <button type="button" onClick={openCreate} className="inline-flex items-center gap-2 rounded-xl bg-navy px-4 py-2.5 text-sm font-bold text-white hover:bg-navy/90">
          <Plus className="h-4 w-4" /> New quiz
        </button>
      </div>

      {quizzes.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-600 dark:border-white/10 dark:bg-slate-800 dark:text-slate-300">No quizzes yet. Generate a quiz from your lessons or create one manually.</p>
      ) : (
        <div className="grid gap-4">
          {quizzes.map((quiz) => (
            <article key={quiz.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-white/10 dark:bg-slate-800">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-lg font-black text-navy dark:text-white">{quiz.title}</h2>
                    <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${quiz.status === "GENERATED" ? "bg-amber-100 text-amber-800" : "bg-emerald-100 text-emerald-700"}`}>
                      {quiz.status === "GENERATED" ? "Pending admin review" : "Published"}
                    </span>
                  </div>
                  {quiz.description && <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{quiz.description}</p>}
                  <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-semibold text-slate-500 dark:text-slate-400">
                    <span>{quiz.questions.length} {quiz.questions.length === 1 ? "question" : "questions"}</span>
                    <span>{quiz.attemptCount} {quiz.attemptCount === 1 ? "attempt" : "attempts"}</span>
                    <span className="inline-flex items-center gap-1"><Clock className="h-3.5 w-3.5" /> {quiz.durationMinutes ? `${quiz.durationMinutes} min` : quiz.status === "GENERATED" ? "Time limit pending admin" : "No time limit"}</span>
                  </p>
                  {quiz.sourceLessons.length > 0 && (
                    <p className="mt-2 flex flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                      <BookOpen className="h-3.5 w-3.5" /> From lessons: {quiz.sourceLessons.map((lesson) => lesson.title).join(", ")}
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
                <div className="flex flex-wrap items-center gap-2">
                  <button type="button" onClick={() => openEdit(quiz)} disabled={busy} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-sm font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-white/10 dark:text-slate-200 dark:hover:bg-white/5"><Pencil className="h-4 w-4" /> Edit</button>
                  <button type="button" onClick={() => deleteQuiz(quiz)} disabled={busy} className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 px-3 py-2 text-sm font-bold text-red-700 hover:bg-red-50 disabled:opacity-50"><Trash2 className="h-4 w-4" /> Delete</button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {generateModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form onSubmit={submitGenerate} className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-3xl bg-white p-6 shadow-xl dark:bg-slate-800">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-xl font-black text-navy dark:text-white">Generate quiz from lessons</h3>
              <button type="button" onClick={() => setGenerateModalOpen(false)} aria-label="Close"><X className="h-5 w-5" /></button>
            </div>
            <p className="text-sm text-slate-600 dark:text-slate-300">Choose the lessons you are planning to generate a quiz for. The generated quiz is sent to the admin for question top-up, time limit, and review.</p>
            {error && <p className="mt-3 rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-semibold text-red-700">{error}</p>}

            <fieldset className="mt-5">
              <legend className="text-sm font-bold text-slate-700 dark:text-slate-200">Select lessons</legend>
              {lessons.length === 0 ? (
                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">You have no lessons yet. Create a lesson first in the Lessons tab.</p>
              ) : (
                <div className="mt-2 grid gap-2 sm:grid-cols-2">
                  {lessons.map((lesson) => (
                    <label key={lesson.id} className="flex cursor-pointer items-start gap-2 rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700 dark:border-white/10 dark:text-slate-200">
                      <input type="checkbox" checked={generateForm.lessonIds.includes(lesson.id)} onChange={() => toggleGenerateLesson(lesson.id)} className="mt-0.5 h-4 w-4 rounded border-slate-300 text-teal-700" />
                      <span className="min-w-0">
                        <span className="block truncate">{lesson.title}</span>
                        {lesson.categoryName && <span className="block text-xs font-normal text-slate-500 dark:text-slate-400">{lesson.categoryName}</span>}
                      </span>
                    </label>
                  ))}
                </div>
              )}
            </fieldset>

            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <label className="block text-sm font-bold text-slate-700 dark:text-slate-200">Quiz title (optional)
                <input maxLength={200} value={generateForm.title} onChange={(e) => setGenerateForm({ ...generateForm, title: e.target.value })} placeholder="Auto-generated from lesson titles" className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white" />
              </label>
              <label className="block text-sm font-bold text-slate-700 dark:text-slate-200">Questions to generate
                <input type="number" min={1} max={30} value={generateForm.questionCount} onChange={(e) => setGenerateForm({ ...generateForm, questionCount: Math.max(1, Math.min(30, Number(e.target.value) || 1)) })} className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white" />
              </label>
            </div>
            <label className="mt-4 block text-sm font-bold text-slate-700 dark:text-slate-200">Description (optional)
              <textarea rows={2} maxLength={1000} value={generateForm.description} onChange={(e) => setGenerateForm({ ...generateForm, description: e.target.value })} className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white" />
            </label>

            <fieldset className="mt-4">
              <legend className="text-sm font-bold text-slate-700 dark:text-slate-200">Available to classes (optional)</legend>
              {classrooms.length === 0 ? <p className="mt-1 text-sm text-slate-500">Create a classroom first to assign this quiz.</p> : (
                <div className="mt-2 grid gap-2 sm:grid-cols-2">
                  {classrooms.map((classroom) => (
                    <label key={classroom.id} className="flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700 dark:border-white/10 dark:text-slate-200">
                      <input type="checkbox" checked={generateForm.classroomIds.includes(classroom.id)} onChange={() => toggleGenerateClassroom(classroom.id)} className="h-4 w-4 rounded border-slate-300 text-teal-700" />
                      {classroom.name}
                    </label>
                  ))}
                </div>
              )}
            </fieldset>

            <div className="mt-6 flex justify-end gap-3">
              <button type="button" onClick={() => setGenerateModalOpen(false)} className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-bold text-slate-700">Cancel</button>
              <button type="submit" disabled={busy} className="inline-flex items-center gap-2 rounded-xl bg-teal-700 px-5 py-2.5 text-sm font-bold text-white disabled:opacity-50"><Sparkles className="h-4 w-4" /> {busy ? "Generating…" : "Generate quiz"}</button>
            </div>
          </form>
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
