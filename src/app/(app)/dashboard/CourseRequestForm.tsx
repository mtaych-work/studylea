"use client";

/*
 * Change history
 * - 2026-12-17: Added optional moduleName and moduleCode props so the course request form can be reused inside a module with context.
 * - 2026-12-12: Removed the Ko-fi image button from the form; the Ko-fi donation button now lives on the Support page.
 * - 2026-12-12: Added an optional "Author(s)" input for Book requests. The author is sent as its
 *   own field; the server normalizes it (A,B) and builds "Title by A,B".
 * - 2026-12-12: Moved the Author(s) input into the title row for Book requests, with a multi-author example.
 * - 2026-12-12: Added the missing React import for useState and useEffect.
 */

import { useEffect, useState } from "react";
import { BookOpen, LoaderCircle, Send } from "lucide-react";

type SubmissionMessage = { text: string; error: boolean };

/**
 * Course request form shared by the dashboard space and module-scoped space.
 * Optional module props only add module context text; the request payload stays unchanged.
 */
export default function CourseRequestForm({ moduleName, moduleCode }: { moduleName?: string; moduleCode?: string } = {}) {
  const [sourceType, setSourceType] = useState<"book" | "idea" | "website">("book");
  const [reference, setReference] = useState("");
  const [author, setAuthor] = useState("");
  const [notes, setNotes] = useState("");
  const [goal, setGoal] = useState("");
  const [lessonCount, setLessonCount] = useState(5);
  const [submitting, setSubmitting] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [message, setMessage] = useState<SubmissionMessage | null>(null);

  useEffect(() => {
    if (!submitting) return;
    const timer = setInterval(() => setElapsed((value) => value + 1), 1000);
    return () => clearInterval(timer);
  }, [submitting]);

  async function submitCourseIdea(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setElapsed(0);
    setMessage(null);
    try {
      const response = await fetch("/api/course-requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sources: [{ type: sourceType, reference, author: sourceType === "book" ? author : "", content: notes }],
          learningGoal: goal,
          lessonCount,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not submit this course idea");
      setMessage({ text: `Your request was sent to the admin. They will generate the course and review it before deciding whether to publish it.`, error: false });
      setReference("");
      setAuthor("");
      setNotes("");
      setGoal("");
    } catch (error) {
      setMessage({ text: error instanceof Error ? error.message : "Could not submit this course idea", error: true });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="rounded-[2rem] border border-violet-100 bg-violet-200 p-6 shadow-sm dark:border-violet-300/15 dark:bg-slate-800 sm:p-8">
      <div className="mb-5 flex items-start gap-4">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-violet-200 text-violet-700 dark:bg-violet-300/15 dark:text-violet-200"><BookOpen className="h-5 w-5" /></span>
        <div><p className="text-sm font-extrabold uppercase tracking-[.15em] text-violet-900 dark:text-violet-300">Share what you want to learn</p><h2 className="mt-1 text-xl font-black text-gray-900 dark:text-white">Suggest a course</h2><p className="mt-1 max-w-2xl text-base leading-6 text-gray-600 dark:text-slate-300">Your request goes to an admin, who will generate and review the course before deciding whether to publish it. You can submit up to two ideas every 24 hours. Track your submissions in <a href="/profile" className="font-semibold text-violet-900 underline dark:text-violet-300">Profile</a>.</p></div>
      </div>
      {moduleName && (
        <p className="mb-5 rounded-xl border border-violet-200 bg-white/60 p-3 text-sm font-semibold text-violet-900 dark:border-violet-300/20 dark:bg-white/5 dark:text-violet-100">
          Suggesting for module: {moduleName}{moduleCode?.trim() ? ` (${moduleCode})` : ""}
        </p>
      )}
      <form onSubmit={submitCourseIdea} className="space-y-4">
        <div className={`grid gap-3 ${sourceType === "book" ? "sm:grid-cols-[minmax(0,0.55fr)_minmax(0,1.2fr)_minmax(0,1.2fr)]" : "sm:grid-cols-[minmax(0,0.55fr)_minmax(0,1.45fr)]"}`}>
          <label className="text-sm font-bold text-gray-700 dark:text-slate-400">Source type<select value={sourceType} onChange={(event) => setSourceType(event.target.value as "book" | "idea" | "website")} className="mt-1.5 w-full rounded-xl border border-gray-200 bg-gray-50 px-3 py-3 text-sm font-medium text-gray-900 outline-none focus:border-violet-500 dark:border-white/10 dark:bg-white/5 dark:text-white"><option value="book">Book</option><option value="idea">Topic or idea</option><option value="website">Website URL</option></select></label>
          <label className="text-sm font-bold text-gray-700 dark:text-slate-400">{sourceType === "book" ? "Book title" : sourceType === "website" ? "Public HTTPS URL" : "Topic or idea"}<input required type={sourceType === "website" ? "url" : "text"} value={reference} onChange={(event) => setReference(event.target.value)} maxLength={500} placeholder={sourceType === "book" ? "e.g. Atomic Habits" : sourceType === "website" ? "https://example.com/article" : "e.g. Understanding compound growth"} className="mt-1.5 w-full rounded-xl border border-gray-200 bg-gray-50 px-3 py-3 text-sm font-medium text-gray-900 outline-none focus:border-violet-500 dark:border-white/10 dark:bg-white/5 dark:text-white" /></label>
          {sourceType === "book" && <label className="text-sm font-bold text-gray-700 dark:text-slate-400">Author(s) <span className="font-normal">(optional)</span><input type="text" value={author} onChange={(event) => setAuthor(event.target.value)} maxLength={300} placeholder="e.g. Stephen Covey, Brené Brown" className="mt-1.5 w-full rounded-xl border border-gray-200 bg-gray-50 px-3 py-3 text-sm font-medium text-gray-900 outline-none focus:border-violet-500 dark:border-white/10 dark:bg-white/5 dark:text-white" /></label>}
        </div>
        {sourceType !== "website" && <label className="block text-sm font-bold text-gray-700 dark:text-slate-400">Extra context <span className="font-normal">(optional)</span><textarea value={notes} onChange={(event) => setNotes(event.target.value)} maxLength={20000} rows={3} placeholder={sourceType === "book" ? "Add notes or key points to guide the course." : "Add the angle, examples, or questions you want covered."} className="mt-1.5 w-full resize-y rounded-xl border border-gray-200 bg-gray-50 px-3 py-3 text-sm font-normal text-gray-900 outline-none focus:border-violet-500 dark:border-white/10 dark:bg-white/5 dark:text-white" /></label>}
        <div className="grid gap-3 sm:grid-cols-[1fr_1fr]">
          <label className="text-sm font-bold text-gray-700 dark:text-slate-400">What would you like to learn?<textarea value={goal} onChange={(event) => setGoal(event.target.value)} maxLength={1000} rows={2} placeholder="Optional learning goal" className="mt-1.5 w-full resize-y rounded-xl border border-gray-200 bg-gray-50 px-3 py-3 text-sm font-normal text-gray-900 outline-none focus:border-violet-500 dark:border-white/10 dark:bg-white/5 dark:text-white" /></label>
          <label className="text-sm font-bold text-gray-700 dark:text-slate-400">Course size<select value={lessonCount} onChange={(event) => setLessonCount(Number(event.target.value))} className="mt-1.5 w-full rounded-xl border border-gray-200 bg-gray-50 px-3 py-3 text-sm font-medium text-gray-900 outline-none focus:border-violet-500 dark:border-white/10 dark:bg-white/5 dark:text-white"><option value={3}>3 lessons · quick overview</option><option value={5}>5 lessons · balanced</option><option value={8}>8 lessons · broader coverage</option></select></label>
        </div>
        <div className="flex flex-col gap-3 border-t border-gray-100 pt-4 dark:border-white/10 sm:flex-row sm:items-center sm:justify-between"><p className={`text-sm ${message?.error ? "text-red-700 dark:text-red-300" : "text-emerald-700 dark:text-emerald-300"}`} role="status" aria-live="polite">{message?.text ?? (submitting ? `Submitting request… ${elapsed}s elapsed. Keep this page open.` : "An admin will generate and review the course before deciding whether to publish it.")}</p><button type="submit" disabled={submitting} className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-violet-700 px-5 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-violet-800 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-violet-300 dark:text-slate-950">{submitting ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}{submitting ? "Submitting request…" : "Submit Request"}</button></div>
      </form>
    </section>
  );
}
