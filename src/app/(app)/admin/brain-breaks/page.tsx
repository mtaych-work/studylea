"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { ArrowLeft, Brain, Pencil, Plus, Sparkles, Trash2, Upload } from "lucide-react";
import ThemeToggle from "@/components/ThemeToggle";
import AIGenerationProgress, { useAIGenerationProgress } from "@/components/AIGenerationProgress";
import ActiveModelNote from "@/components/admin/ActiveModelNote";
import { confirmGenerationCredits } from "@/lib/generation-credits";

type Challenge = {
  id: string;
  question: string;
  options: string[];
  correctAnswer: number;
  source: string;
  categoryId: string;
  categoryName: string;
  lessonId: string | null;
  lessonTitle: string | null;
};
type Category = { id: string; name: string };
type Lesson = { id: string; title: string };
type Message = { text: string; error: boolean } | null;

const emptyForm = { id: "", question: "", optionsText: "", correct: 1, categoryId: "" };
const sourceLabels: Record<string, string> = { manual: "Manual", generated: "Generated", lesson: "From lesson quiz" };
const jsonHeaders = { "Content-Type": "application/json" };

export default function BrainBreaksPage() {
  const [challenges, setChallenges] = useState<Challenge[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [lessons, setLessons] = useState<Lesson[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<Message>(null);
  const genProgress = useAIGenerationProgress(busy === "generate");
  const [form, setForm] = useState(emptyForm);
  const [showForm, setShowForm] = useState(false);
  const [generateLessonId, setGenerateLessonId] = useState("");
  const [generateCount, setGenerateCount] = useState(10);
  const [filterCategory, setFilterCategory] = useState("");

  async function load() {
    try {
      const response = await fetch("/api/admin/brain-breaks");
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not load challenges");
      setChallenges(data.challenges ?? []);
      setCategories(data.categories ?? []);
      setLessons(data.lessons ?? []);
    } catch (error) {
      setMessage({ text: error instanceof Error ? error.message : "Could not load challenges", error: true });
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void load(); }, []);

  const visible = useMemo(
    () => (filterCategory ? challenges.filter((item) => item.categoryId === filterCategory) : challenges),
    [challenges, filterCategory],
  );

  function openNew() {
    setForm({ ...emptyForm, categoryId: categories[0]?.id ?? "" });
    setShowForm(true);
    setMessage(null);
  }

  function startEdit(item: Challenge) {
    setForm({ id: item.id, question: item.question, optionsText: item.options.join("\n"), correct: item.correctAnswer + 1, categoryId: item.categoryId });
    setShowForm(true);
    setMessage(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function closeForm() {
    setShowForm(false);
    setForm(emptyForm);
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    setBusy("save");
    setMessage(null);
    const options = form.optionsText.split("\n").map((line) => line.trim()).filter(Boolean);
    try {
      const response = await fetch(form.id ? `/api/admin/brain-breaks/${form.id}` : "/api/admin/brain-breaks", {
        method: form.id ? "PATCH" : "POST",
        headers: jsonHeaders,
        body: JSON.stringify({ question: form.question, options, correctAnswer: form.correct - 1, categoryId: form.categoryId }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not save the challenge");
      setMessage({ text: form.id ? "Challenge updated." : "Challenge added.", error: false });
      closeForm();
      await load();
    } catch (error) {
      setMessage({ text: error instanceof Error ? error.message : "Could not save the challenge", error: true });
    } finally {
      setBusy(null);
    }
  }

  async function remove(item: Challenge) {
    if (!window.confirm("Delete this challenge? This cannot be undone.")) return;
    setBusy(item.id);
    setMessage(null);
    try {
      const response = await fetch(`/api/admin/brain-breaks/${item.id}`, { method: "DELETE" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not delete the challenge");
      setMessage({ text: "Challenge deleted.", error: false });
      await load();
    } catch (error) {
      setMessage({ text: error instanceof Error ? error.message : "Could not delete the challenge", error: true });
    } finally {
      setBusy(null);
    }
  }

  async function generate() {
    if (!generateLessonId) {
      setMessage({ text: "Choose a lesson to generate challenges from.", error: true });
      return;
    }
    if (!(await confirmGenerationCredits(["text"]))) return;
    setBusy("generate");
    setMessage(null);
    try {
      const response = await fetch("/api/admin/brain-breaks/generate", {
        method: "POST",
        headers: jsonHeaders,
        body: JSON.stringify({ lessonId: generateLessonId, count: generateCount }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not generate challenges");
      setMessage({ text: `Generated ${data.challenges.length} challenge${data.challenges.length === 1 ? "" : "s"}.`, error: false });
      await load();
    } catch (error) {
      setMessage({ text: error instanceof Error ? error.message : "Could not generate challenges", error: true });
    } finally {
      setBusy(null);
    }
  }

  async function importQuizzes() {
    if (!window.confirm("Copy the first quiz of each published lesson into brain breaks? Lessons already imported are skipped.")) return;
    setBusy("import");
    setMessage(null);
    try {
      const response = await fetch("/api/admin/brain-breaks/import", { method: "POST" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not import lesson quizzes");
      setMessage({ text: `Imported ${data.imported} challenge${data.imported === 1 ? "" : "s"} from lesson quizzes.`, error: false });
      await load();
    } catch (error) {
      setMessage({ text: error instanceof Error ? error.message : "Could not import lesson quizzes", error: true });
    } finally {
      setBusy(null);
    }
  }

  const inputClass = "mt-1 w-full rounded-xl border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500/30 dark:border-white/10 dark:bg-[#101a1a] dark:text-slate-100";

  return (
    <main className="min-h-screen bg-[#f5f7f2] dark:bg-[#101a1a]">
      <header className="sticky top-0 z-20 border-b border-gray-200 bg-white/85 backdrop-blur-xl dark:border-white/10 dark:bg-[#172625]/90"><div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6"><Link href="/dashboard" className="inline-flex items-center gap-2 text-sm font-semibold text-gray-600 hover:text-teal-700 dark:text-slate-300 dark:hover:text-teal-300"><ArrowLeft className="h-4 w-4" /> Dashboard</Link><span className="font-bold text-gray-900 dark:text-white">Brain Breaks</span><ThemeToggle /></div></header>

      <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6 sm:py-10">
        <div><p className="text-sm font-extrabold uppercase tracking-[.16em] text-teal-700 dark:text-teal-300">Learning engagement</p><h1 className="mt-1 text-3xl font-black tracking-tight text-gray-900 dark:text-white">Brain Breaks</h1><p className="mt-2 text-base text-gray-600 dark:text-slate-300">Quick multiple-choice challenges shown to learners after they complete a lesson. Generate new ones from a lesson, add your own, or edit and delete existing challenges.</p></div>

        {message && <p className={`rounded-xl px-4 py-3 text-sm font-medium ${message.error ? "bg-red-50 text-red-700 dark:bg-red-300/10 dark:text-red-200" : "bg-emerald-200 text-emerald-900 dark:bg-emerald-300/10 dark:text-emerald-200"}`} role="status" aria-live="polite">{message.text}</p>}

        <section className="grid gap-4 rounded-2xl border border-violet-400 bg-violet-200 p-5 shadow-sm md:grid-cols-[1fr_auto] dark:border-white/10 dark:bg-slate-800">
          <div className="space-y-3">
            <p className="flex items-center gap-2 font-black text-gray-900 dark:text-white"><Sparkles className="h-5 w-5 text-violet-700 dark:text-violet-300" /> Generate from a lesson</p>
            <div className="grid gap-3 sm:grid-cols-[1fr_120px]">
              <label className="text-sm font-semibold text-gray-700 dark:text-slate-200">Lesson<select value={generateLessonId} onChange={(event) => setGenerateLessonId(event.target.value)} className={inputClass}><option value="">Choose a published lesson</option>{lessons.map((lesson) => <option key={lesson.id} value={lesson.id}>{lesson.title}</option>)}</select></label>
              <label className="text-sm font-semibold text-gray-700 dark:text-slate-200">Count<input type="number" min={1} max={20} value={generateCount}               onChange={(event) => setGenerateCount(Math.min(Math.max(Number(event.target.value) || 1, 1), 20))} className={inputClass} /></label>
                            <p className="mt-1 text-xs text-gray-600 dark:text-slate-400">1–20 per run.</p>
            </div>
          </div>
          <div className="flex flex-wrap items-end gap-2">
            <ActiveModelNote role="text" />
            <button type="button" onClick={generate} disabled={busy !== null || !generateLessonId} className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-40"><Sparkles className="h-4 w-4" />{busy === "generate" ? "Generating…" : "Generate"}</button>
            <button type="button" onClick={importQuizzes} disabled={busy !== null} className="inline-flex items-center gap-1.5 rounded-xl border border-gray-300 bg-white px-4 py-2.5 text-sm font-bold text-gray-700 transition hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-white/10 dark:bg-white/5 dark:text-slate-200"><Upload className="h-4 w-4" />{busy === "import" ? "Importing…" : "Import lesson quizzes"}</button>
            <button type="button" onClick={openNew} disabled={busy !== null} className="inline-flex items-center gap-1.5 rounded-xl border border-gray-300 bg-white px-4 py-2.5 text-sm font-bold text-gray-700 transition hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-white/10 dark:bg-white/5 dark:text-slate-200"><Plus className="h-4 w-4" />Add challenge</button>
          </div>
          {busy === "generate" && (
            <div className="w-full">
              <AIGenerationProgress
                title="Generating Challenges…"
                progressPercent={genProgress.progressPercent}
                elapsedSeconds={genProgress.elapsedSeconds}
                progressMessage={genProgress.progressMessage}
              />
            </div>
          )}
        </section>

        {showForm && (
          <form onSubmit={save} className="space-y-4 rounded-2xl border border-teal-400 bg-white p-5 shadow-sm dark:border-teal-300/20 dark:bg-slate-800">
            <p className="font-black text-gray-900 dark:text-white">{form.id ? "Edit challenge" : "New challenge"}</p>
            <label className="block text-sm font-semibold text-gray-700 dark:text-slate-200">Question<input required maxLength={300} value={form.question} onChange={(event) => setForm({ ...form, question: event.target.value })} className={inputClass} /></label>
            <div className="grid gap-4 sm:grid-cols-[1fr_160px]">
              <label className="text-sm font-semibold text-gray-700 dark:text-slate-200">Options (one per line, 2–6)<textarea required rows={4} value={form.optionsText} onChange={(event) => setForm({ ...form, optionsText: event.target.value })} className={inputClass} /></label>
              <div className="space-y-4">
                <label className="block text-sm font-semibold text-gray-700 dark:text-slate-200">Correct option number<input type="number" min={1} max={6} required value={form.correct} onChange={(event) => setForm({ ...form, correct: Number(event.target.value) || 1 })} className={inputClass} /></label>
                <label className="block text-sm font-semibold text-gray-700 dark:text-slate-200">Category<select required value={form.categoryId} onChange={(event) => setForm({ ...form, categoryId: event.target.value })} className={inputClass}>{categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select></label>
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={closeForm} className="rounded-xl border border-gray-300 px-4 py-2 text-sm font-bold text-gray-700 hover:bg-gray-50 dark:border-white/10 dark:text-slate-200">Cancel</button>
              <button type="submit" disabled={busy === "save"} className="rounded-xl bg-teal-700 px-4 py-2 text-sm font-bold text-white hover:bg-teal-800 disabled:opacity-40">{busy === "save" ? "Saving…" : "Save challenge"}</button>
            </div>
          </form>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2"><Brain className="h-5 w-5 text-teal-700 dark:text-teal-300" /><h2 className="text-xl font-black text-gray-900 dark:text-white">Challenges</h2><span className="rounded-full bg-gray-200 px-2.5 py-0.5 text-sm font-bold text-gray-700 dark:bg-white/10 dark:text-slate-200">{visible.length}</span></div>
          <label className="text-sm font-semibold text-gray-700 dark:text-slate-200">Category <select value={filterCategory} onChange={(event) => setFilterCategory(event.target.value)} className="ml-2 rounded-xl border border-gray-300 bg-white px-3 py-2 text-sm dark:border-white/10 dark:bg-[#101a1a] dark:text-slate-100"><option value="">All categories</option>{categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select></label>
        </div>

        {loading ? <p className="rounded-2xl bg-sky-200 p-8 text-center text-gray-700 dark:bg-slate-800 dark:text-slate-400">Loading challenges…</p> : visible.length === 0 ? <p className="rounded-2xl bg-sky-200 p-8 text-center text-gray-700 dark:bg-slate-800 dark:text-slate-400">No challenges yet. Generate some, import lesson quizzes, or add one manually.</p> : <div className="space-y-3">{visible.map((item) => (
          <article key={item.id} className="rounded-2xl border border-violet-400 bg-violet-200 p-4 shadow-sm dark:border-white/10 dark:bg-slate-800">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold uppercase tracking-wide text-violet-900 dark:text-violet-200">{item.categoryName} · {sourceLabels[item.source] ?? item.source}{item.lessonTitle ? ` · ${item.lessonTitle}` : ""}</p>
                <p className="mt-1 font-semibold text-gray-900 dark:text-white">{item.question}</p>
                <ol className="mt-2 list-inside list-[upper-alpha] space-y-0.5 text-sm text-slate-700 dark:text-slate-200">{item.options.map((option, index) => <li key={`${index}-${option}`} className={index === item.correctAnswer ? "font-semibold text-emerald-900 dark:text-emerald-300" : ""}>{option}{index === item.correctAnswer ? " · correct" : ""}</li>)}</ol>
              </div>
              <div className="flex shrink-0 gap-2">
                <button type="button" onClick={() => startEdit(item)} disabled={busy !== null} className="inline-flex items-center gap-1.5 rounded-xl border border-gray-300 bg-white px-3 py-2 text-sm font-bold text-gray-700 hover:bg-gray-50 disabled:opacity-40 dark:border-white/10 dark:bg-white/5 dark:text-slate-200"><Pencil className="h-4 w-4" />Edit</button>
                <button type="button" onClick={() => remove(item)} disabled={busy !== null} className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 px-3 py-2 text-sm font-bold text-red-700 hover:bg-red-50 disabled:opacity-40 dark:border-red-300/20 dark:text-red-300 dark:hover:bg-red-300/10"><Trash2 className="h-4 w-4" />{busy === item.id ? "Deleting…" : "Delete"}</button>
              </div>
            </div>
          </article>
        ))}</div>}
      </div>
    </main>
  );
}
