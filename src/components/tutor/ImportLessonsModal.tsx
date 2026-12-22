"use client";

import { useRef, useState } from "react";
import { CheckCircle2, FileUp, Loader2, Upload, X } from "lucide-react";

type ClassroomOption = { id: string; name: string; subject?: string };

type ParsedLesson = {
  title?: string;
  categoryName?: string;
  isPublished?: boolean;
  contents?: unknown[];
  classroomNames?: string[];
};

type ImportResult = {
  imported: number;
  skipped: string[];
  errors: string[];
  importedTitles: string[];
  status: "PUBLISHED" | "DRAFT";
  assignedClassrooms: number;
};

type Props = {
  classrooms: ClassroomOption[];
  onClose: () => void;
  onImported: () => void;
};

export default function ImportLessonsModal({ classrooms, onClose, onImported }: Props) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState("");
  const [payload, setPayload] = useState<Record<string, unknown> | null>(null);
  const [lessons, setLessons] = useState<ParsedLesson[]>([]);
  const [selectedIndexes, setSelectedIndexes] = useState<number[]>([]);
  const [classroomIds, setClassroomIds] = useState<string[]>([]);
  const [publish, setPublish] = useState(false);
  const [duplicateMode, setDuplicateMode] = useState<"skip" | "copy">("skip");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<ImportResult | null>(null);

  async function handleFile(file: File | undefined) {
    setError("");
    setResult(null);
    setPayload(null);
    setLessons([]);
    setSelectedIndexes([]);
    setFileName("");
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as { format?: string; lessons?: ParsedLesson[] };
      if (parsed.format !== "studylea-lessons" || !Array.isArray(parsed.lessons) || parsed.lessons.length === 0) {
        throw new Error("This is not a StudyLea lesson export file.");
      }
      setFileName(file.name);
      setPayload(parsed as Record<string, unknown>);
      setLessons(parsed.lessons);
      setSelectedIndexes(parsed.lessons.map((_, idx) => idx));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not read the selected file.");
    }
  }

  function toggleLesson(index: number) {
    setSelectedIndexes((curr) =>
      curr.includes(index) ? curr.filter((i) => i !== index) : [...curr, index].sort((a, b) => a - b),
    );
  }

  function toggleAllLessons() {
    if (selectedIndexes.length === lessons.length) {
      setSelectedIndexes([]);
    } else {
      setSelectedIndexes(lessons.map((_, idx) => idx));
    }
  }

  function toggleClassroom(id: string) {
    setClassroomIds((curr) => (curr.includes(id) ? curr.filter((x) => x !== id) : [...curr, id]));
  }

  async function runImport(mode: "selected" | "all") {
    if (!payload) return;
    const targetLessons =
      mode === "all"
        ? lessons
        : selectedIndexes.map((idx) => lessons[idx]).filter(Boolean);
    if (targetLessons.length === 0) return;

    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/tutor/lessons/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          payload: { ...payload, lessons: targetLessons },
          classroomIds,
          publish,
          duplicateMode,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const detail = Array.isArray(data.errors) && data.errors.length > 1 ? ` (${data.errors.slice(0, 3).join("; ")})` : "";
        throw new Error((data.error || "Could not import lessons.") + detail);
      }
      setResult(data as ImportResult);
      if (data.imported > 0) onImported();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not import lessons.");
    } finally {
      setBusy(false);
    }
  }

  const allSelected = lessons.length > 0 && selectedIndexes.length === lessons.length;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl bg-white shadow-xl dark:bg-slate-800">
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-200 px-6 py-4 dark:border-white/10">
          <h3 className="flex items-center gap-2 text-lg font-black text-navy dark:text-white">
            <Upload className="h-5 w-5 text-teal-700 dark:text-teal-300" /> Import lessons
          </h3>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-white/10">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-5 overflow-y-auto p-6">
          {result ? (
            <div className="space-y-3">
              <div className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm font-semibold text-emerald-900 dark:border-emerald-300/20 dark:bg-emerald-300/10 dark:text-emerald-100">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                <span>
                  Imported {result.imported} lesson{result.imported === 1 ? "" : "s"} as {result.status === "PUBLISHED" ? "Published" : "Draft"}
                  {result.assignedClassrooms > 0 ? ` and assigned to ${result.assignedClassrooms} classroom${result.assignedClassrooms === 1 ? "" : "s"}` : ""}.
                </span>
              </div>
              {result.skipped.length > 0 && (
                <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs font-semibold text-amber-900 dark:border-amber-300/20 dark:bg-amber-300/10 dark:text-amber-100">
                  Skipped {result.skipped.length} existing lesson{result.skipped.length === 1 ? "" : "s"}: {result.skipped.join(", ")}
                </p>
              )}
              {result.errors.length > 0 && (
                <p className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-semibold text-red-700 dark:border-red-300/20 dark:bg-red-950/40 dark:text-red-200">
                  Not imported: {result.errors.join(" ")}
                </p>
              )}
            </div>
          ) : (
            <>
              <div>
                <input
                  ref={fileRef}
                  type="file"
                  accept="application/json,.json"
                  className="hidden"
                  onChange={(e) => void handleFile(e.target.files?.[0])}
                />
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="flex w-full flex-col items-center gap-2 rounded-2xl border-2 border-dashed border-slate-300 p-6 text-sm font-bold text-slate-700 hover:border-teal-500 hover:bg-teal-50/40 dark:border-white/15 dark:text-slate-200 dark:hover:bg-teal-400/5"
                >
                  <FileUp className="h-6 w-6 text-teal-700 dark:text-teal-300" />
                  {fileName ? `Selected: ${fileName}` : "Choose a StudyLea lesson export (.json)"}
                </button>
              </div>

              {lessons.length > 0 && (
                <>
                  <div className="rounded-2xl border border-slate-200 dark:border-white/10">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-2.5 dark:border-white/10">
                      <label className="inline-flex cursor-pointer items-center gap-2 text-sm font-bold text-slate-800 dark:text-white">
                        <input
                          type="checkbox"
                          checked={allSelected}
                          onChange={toggleAllLessons}
                          className="h-4 w-4 rounded accent-teal-700"
                        />
                        Select lessons to import ({selectedIndexes.length} of {lessons.length})
                      </label>
                      {selectedIndexes.length > 0 && !allSelected && (
                        <button
                          type="button"
                          onClick={() => setSelectedIndexes([])}
                          className="text-xs font-bold text-slate-600 hover:underline dark:text-slate-300"
                        >
                          Clear
                        </button>
                      )}
                    </div>
                    <ul className="max-h-48 divide-y divide-slate-100 overflow-y-auto text-xs dark:divide-white/10">
                      {lessons.map((l, i) => {
                        const checked = selectedIndexes.includes(i);
                        return (
                          <li key={`${l.title}-${i}`}>
                            <label className="flex cursor-pointer items-center justify-between gap-3 px-4 py-2.5 hover:bg-slate-50 dark:hover:bg-white/[0.03]">
                              <span className="flex min-w-0 items-center gap-2.5">
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() => toggleLesson(i)}
                                  className="h-4 w-4 shrink-0 rounded accent-teal-700"
                                />
                                <span className="min-w-0 truncate font-semibold text-slate-900 dark:text-slate-100">
                                  {l.title || "Untitled"}
                                </span>
                              </span>
                              <span className="shrink-0 text-slate-500 dark:text-slate-400">
                                {l.categoryName || "—"} · {Array.isArray(l.contents) ? l.contents.length : 0} section{Array.isArray(l.contents) && l.contents.length === 1 ? "" : "s"}
                              </span>
                            </label>
                          </li>
                        );
                      })}
                    </ul>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <label className="block text-sm font-bold text-slate-700 dark:text-slate-200">
                      If a lesson already exists
                      <select
                        value={duplicateMode}
                        onChange={(e) => setDuplicateMode(e.target.value as "skip" | "copy")}
                        className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-normal text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white"
                      >
                        <option value="skip">Skip it</option>
                        <option value="copy">Import as a new copy</option>
                      </select>
                    </label>
                    <label className="flex items-center gap-2 self-end rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-bold text-slate-700 dark:border-white/10 dark:text-slate-200">
                      <input
                        type="checkbox"
                        checked={publish}
                        onChange={(e) => setPublish(e.target.checked)}
                        className="h-4 w-4 rounded accent-teal-700"
                      />
                      Publish imported lessons
                    </label>
                  </div>
                  <p className="-mt-2 text-xs text-slate-500 dark:text-slate-400">
                    Imported lessons are saved as <strong>Draft</strong> unless you tick &quot;Publish imported lessons&quot;.
                  </p>

                  <div>
                    <p className="mb-2 text-sm font-bold text-slate-700 dark:text-slate-200">
                      Import into classroom / class (optional)
                    </p>
                    {classrooms.length === 0 ? (
                      <p className="rounded-xl border border-dashed border-slate-300 p-3 text-xs text-slate-500 dark:border-white/10 dark:text-slate-400">
                        No classrooms available in this environment.
                      </p>
                    ) : (
                      <div className="max-h-36 space-y-1.5 overflow-y-auto rounded-xl border border-slate-200 p-3 dark:border-white/10">
                        {classrooms.map((c) => (
                          <label key={c.id} className="flex cursor-pointer items-center gap-2 text-sm font-semibold text-slate-700 dark:text-slate-200">
                            <input
                              type="checkbox"
                              checked={classroomIds.includes(c.id)}
                              onChange={() => toggleClassroom(c.id)}
                              className="h-4 w-4 rounded accent-teal-700"
                            />
                            <span>
                              {c.subject ? `[${c.subject}] ` : ""}
                              {c.name}
                            </span>
                          </label>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              )}
            </>
          )}

          {error && (
            <p className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-semibold text-red-700 dark:border-red-300/20 dark:bg-red-950/40 dark:text-red-200">
              {error}
            </p>
          )}
        </div>

        <div className="flex shrink-0 flex-wrap justify-end gap-2.5 border-t border-slate-200 px-6 py-4 dark:border-white/10">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-bold text-slate-700 dark:border-white/15 dark:text-slate-200"
          >
            {result ? "Close" : "Cancel"}
          </button>
          {!result && lessons.length > 0 && (
            <>
              <button
                type="button"
                disabled={busy || selectedIndexes.length === 0}
                onClick={() => void runImport("selected")}
                className="inline-flex items-center gap-2 rounded-xl border border-teal-700 bg-white px-4 py-2 text-sm font-bold text-teal-800 hover:bg-teal-50 disabled:opacity-50 dark:border-teal-300/40 dark:bg-slate-900 dark:text-teal-200"
              >
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
                Import selected ({selectedIndexes.length})
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void runImport("all")}
                className="inline-flex items-center gap-2 rounded-xl bg-teal-700 px-5 py-2 text-sm font-bold text-white hover:bg-teal-800 disabled:opacity-50"
              >
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
                Import all ({lessons.length})
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
