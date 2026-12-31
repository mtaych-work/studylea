"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Code2,
  Loader2,
  Lock,
  LockOpen,
  Save,
  Upload,
} from "lucide-react";
import ThemeToggle from "@/components/ThemeToggle";

type ClassroomOption = { id: string; name: string; subject: string };
type QuestionSummary = { id: string; orderIndex: number; title: string; functionSignature: string };

type InitialPractical = {
  id: string;
  exerciseNumber: number;
  title: string;
  topicFolder: string;
  summary: string;
  status: "DRAFT" | "PUBLISHED";
  solutionsReleased: boolean;
  hasPdf: boolean;
  classroomIds: string[];
  questions: QuestionSummary[];
};

function fmtNum(n: number) {
  return String(Math.max(1, n)).padStart(2, "0");
}

export default function TutorEditPracticalPage({
  initial,
  classrooms,
}: {
  initial: InitialPractical;
  classrooms: ClassroomOption[];
}) {
  const router = useRouter();
  const [title, setTitle] = useState(initial.title);
  const [exerciseNumber, setExerciseNumber] = useState(initial.exerciseNumber);
  const [topicFolder, setTopicFolder] = useState(initial.topicFolder);
  const [summary, setSummary] = useState(initial.summary);
  const [status, setStatus] = useState<"DRAFT" | "PUBLISHED">(initial.status);
  const [solutionsReleased, setSolutionsReleased] = useState(initial.solutionsReleased);
  const [classroomIds, setClassroomIds] = useState<string[]>(initial.classroomIds);
  const [questions, setQuestions] = useState<QuestionSummary[]>(initial.questions);
  const [hasPdf, setHasPdf] = useState(initial.hasPdf);

  const [saving, setSaving] = useState(false);
  const [uploadingTarget, setUploadingTarget] = useState<"exercises" | "solutions" | "both" | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) {
      setError("Title is required.");
      return;
    }
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const res = await fetch(`/api/tutor/practicals/${initial.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim(),
          exerciseNumber: Math.max(1, Number(exerciseNumber) || 1),
          topicFolder: topicFolder.trim() || title.trim(),
          summary: summary.trim(),
          status,
          solutionsReleased,
          classroomIds,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not save changes.");
      router.push("/tutor/practicals");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save changes.");
      setSaving(false);
    }
  }

  async function handleZipReplace(target: "exercises" | "solutions" | "both", file: File | null) {
    if (!file) return;
    setUploadingTarget(target);
    setError("");
    setNotice("");
    try {
      const fd = new FormData();
      fd.append("target", target);
      fd.append("file", file);
      const res = await fetch(`/api/tutor/practicals/${initial.id}/upload-zip`, {
        method: "POST",
        body: fd,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "ZIP upload failed.");
      setQuestions(data.questions ?? questions);
      if (data.topicFolder) setTopicFolder(data.topicFolder);
      if (typeof data.hasPdf === "boolean") setHasPdf(data.hasPdf);
      const label =
        target === "both" ? "Full Practical.zip" : target === "exercises" ? "Exercises.zip" : "Solutions.zip";
      setNotice(`Updated ${label} (${data.questionCount} question${data.questionCount === 1 ? "" : "s"}).`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "ZIP upload failed.");
    } finally {
      setUploadingTarget(null);
    }
  }

  return (
    <main className="min-h-screen bg-[#f5f7f2] dark:bg-[#101a1a]">
      <header className="sticky top-0 z-20 border-b border-gray-200 bg-white/85 backdrop-blur-xl dark:border-white/10 dark:bg-[#172625]/90">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-3 px-4 sm:px-6">
          <Link
            href="/tutor/practicals"
            className="inline-flex items-center gap-2 text-sm font-semibold text-gray-600 hover:text-teal-700 dark:text-slate-300 dark:hover:text-teal-300"
          >
            <ArrowLeft className="h-4 w-4" /> Coding Practicals
          </Link>
          <span className="truncate font-bold text-gray-900 dark:text-white">
            Edit Practical_{fmtNum(exerciseNumber)}
          </span>
          <ThemeToggle />
        </div>
      </header>

      <div className="mx-auto max-w-5xl space-y-6 px-4 py-8 sm:px-6">
        <section className="rounded-3xl border border-teal-400/50 bg-gradient-to-br from-teal-100 via-white to-cyan-100 p-6 dark:border-teal-300/15 dark:from-[#153d37] dark:via-slate-800 dark:to-[#153444]">
          <p className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-[.16em] text-teal-800 dark:text-teal-300">
            <Code2 className="h-4 w-4" /> Edit Coding Practical
          </p>
          <h1 className="mt-1 text-3xl font-black tracking-tight text-slate-900 dark:text-white">
            {title || `Practical_${fmtNum(exerciseNumber)}`}
          </h1>
          <p className="mt-1.5 text-sm text-slate-700 dark:text-slate-300">
            Update practical details, classroom assignments, visibility, solution release, or re-attach updated ZIP packages.
          </p>
        </section>

        {error && (
          <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-semibold text-red-700 dark:border-red-300/20 dark:bg-red-950/40 dark:text-red-200">
            {error}
          </div>
        )}
        {notice && (
          <div className="rounded-xl border border-teal-200 bg-teal-50 p-3 text-sm font-semibold text-teal-900 dark:border-teal-300/20 dark:bg-teal-300/10 dark:text-teal-100">
            {notice}
          </div>
        )}

        <form
          onSubmit={handleSave}
          className="grid gap-6 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm dark:border-white/10 dark:bg-slate-800 lg:grid-cols-2"
        >
          <div className="space-y-4">
            <h2 className="text-base font-black text-slate-900 dark:text-white">Practical Details</h2>
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-200">Practical Title</label>
              <input
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 dark:border-white/15 dark:bg-slate-900 dark:text-white"
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-200">Exercise Number</label>
                <input
                  type="number"
                  min={1}
                  value={exerciseNumber}
                  onChange={(e) => setExerciseNumber(Number(e.target.value))}
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 dark:border-white/15 dark:bg-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-200">Topic Folder Name</label>
                <input
                  value={topicFolder}
                  onChange={(e) => setTopicFolder(e.target.value)}
                  placeholder="e.g. HashTables"
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 dark:border-white/15 dark:bg-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-200">Summary (optional)</label>
              <textarea
                rows={2}
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                placeholder="Optional short description shown to students"
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 dark:border-white/15 dark:bg-slate-900 dark:text-white"
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-200">Visibility Status</label>
                <div className="mt-1.5 flex rounded-xl border border-slate-300 bg-slate-100 p-1 dark:border-white/15 dark:bg-slate-900">
                  <button
                    type="button"
                    onClick={() => setStatus("DRAFT")}
                    className={`flex-1 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                      status === "DRAFT"
                        ? "bg-amber-500 text-white shadow-sm"
                        : "text-slate-600 dark:text-slate-300"
                    }`}
                  >
                    Draft
                  </button>
                  <button
                    type="button"
                    onClick={() => setStatus("PUBLISHED")}
                    className={`flex-1 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                      status === "PUBLISHED"
                        ? "bg-emerald-600 text-white shadow-sm"
                        : "text-slate-600 dark:text-slate-300"
                    }`}
                  >
                    Published
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-200">Solutions</label>
                <div className="mt-1.5 flex rounded-xl border border-slate-300 bg-slate-100 p-1 dark:border-white/15 dark:bg-slate-900">
                  <button
                    type="button"
                    onClick={() => setSolutionsReleased(false)}
                    className={`inline-flex flex-1 items-center justify-center gap-1 rounded-lg px-2 py-1.5 text-xs font-bold transition ${
                      !solutionsReleased
                        ? "bg-slate-700 text-white shadow-sm"
                        : "text-slate-600 dark:text-slate-300"
                    }`}
                  >
                    <Lock className="h-3 w-3" /> Lock
                  </button>
                  <button
                    type="button"
                    onClick={() => setSolutionsReleased(true)}
                    className={`inline-flex flex-1 items-center justify-center gap-1 rounded-lg px-2 py-1.5 text-xs font-bold transition ${
                      solutionsReleased
                        ? "bg-indigo-600 text-white shadow-sm"
                        : "text-slate-600 dark:text-slate-300"
                    }`}
                  >
                    <LockOpen className="h-3 w-3" /> Release
                  </button>
                </div>
              </div>
            </div>
          </div>

          <div className="flex flex-col justify-between space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-200">
                Assign to classrooms{classroomIds.length > 0 ? ` · ${classroomIds.length} selected` : ""}
              </label>
              {classrooms.length === 0 ? (
                <p className="mt-1.5 rounded-xl border border-dashed border-slate-300 p-4 text-xs text-slate-500">
                  No classrooms available.
                </p>
              ) : (
                <div className="mt-1.5 max-h-56 space-y-1 overflow-y-auto rounded-2xl border border-slate-300 bg-slate-50/70 p-3 dark:border-white/15 dark:bg-slate-900/60">
                  {classrooms.map((c) => {
                    const checked = classroomIds.includes(c.id);
                    return (
                      <label
                        key={c.id}
                        className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-xs font-semibold text-slate-800 transition hover:bg-white dark:text-slate-200 dark:hover:bg-white/5"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setClassroomIds((curr) =>
                              checked ? curr.filter((x) => x !== c.id) : [...curr, c.id],
                            )
                          }
                          className="h-4 w-4 shrink-0 rounded accent-teal-700"
                        />
                        <span className="min-w-0 flex-1">{c.name}</span>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Link
                href="/tutor/practicals"
                className="rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-bold text-slate-700 hover:bg-slate-50 dark:border-white/15 dark:text-slate-200 dark:hover:bg-white/5"
              >
                Cancel
              </Link>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 rounded-xl bg-teal-700 px-5 py-2.5 text-sm font-bold text-white hover:bg-teal-800 disabled:opacity-50"
              >
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                {saving ? "Saving…" : "Save Changes"}
              </button>
            </div>
          </div>
        </form>

        {/* Re-attach ZIP Packages */}
        <section className="space-y-4 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm dark:border-white/10 dark:bg-slate-800">
          <div>
            <h2 className="text-base font-black text-slate-900 dark:text-white">Re-attach ZIP Packages</h2>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
              Currently contains <strong>{questions.length}</strong> question{questions.length === 1 ? "" : "s"} ({fmtNum(exerciseNumber)}{topicFolder}/)
              {hasPdf ? " · README.pdf attached" : ""}. Upload a replacement ZIP below (up to 100 MB).
            </p>
          </div>

          <div className="grid gap-4 md:grid-cols-3">
            {(
              [
                {
                  target: "exercises" as const,
                  title: "Replace Exercises.zip",
                  desc: "Updates starter code.js & testcases.js (keeps existing solutions).",
                },
                {
                  target: "solutions" as const,
                  title: "Replace Solutions.zip",
                  desc: "Updates solution code.js (keeps existing exercises & tests).",
                },
                {
                  target: "both" as const,
                  title: "Replace Full Practical.zip",
                  desc: "Replaces both Exercises/ and Solutions/ together.",
                },
              ]
            ).map((slot) => {
              const busy = uploadingTarget === slot.target;
              return (
                <div
                  key={slot.target}
                  className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-slate-50/70 p-4 dark:border-white/10 dark:bg-slate-900/50"
                >
                  <div>
                    <h3 className="text-sm font-black text-slate-900 dark:text-white">{slot.title}</h3>
                    <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">{slot.desc}</p>
                  </div>
                  <label className="mt-4 inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-teal-600 bg-white px-3 py-2 text-xs font-bold text-teal-800 hover:bg-teal-50 dark:border-teal-400/40 dark:bg-slate-800 dark:text-teal-200">
                    {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
                    {busy ? "Uploading…" : "Choose .zip"}
                    <input
                      type="file"
                      accept=".zip"
                      disabled={uploadingTarget !== null}
                      className="sr-only"
                      onChange={(e) => {
                        const f = e.target.files?.[0] ?? null;
                        e.target.value = "";
                        void handleZipReplace(slot.target, f);
                      }}
                    />
                  </label>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </main>
  );
}
