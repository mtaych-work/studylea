"use client";

import { useState } from "react";
import { AlertTriangle, CheckCircle2, FileUp, RefreshCw, Upload, X } from "lucide-react";
import { QUESTION_FORMAT_LABELS, type QuizQuestion } from "@/lib/quiz-types";

type DuplicateItem = {
  key: string;
  existing: QuizQuestion;
  incoming: QuizQuestion;
  matchReason: "id" | "prompt";
};

type PreviewData = {
  bankExists: boolean;
  existingBank: {
    id: string;
    name: string;
    moduleCode: string;
    questionCount: number;
  } | null;
  incomingBank: {
    name: string;
    moduleCode: string;
    description: string;
  };
  incomingCount: number;
  newQuestions: QuizQuestion[];
  duplicates: DuplicateItem[];
};

function summarizeAnswer(q: QuizQuestion): string {
  if (q.type === "MCQ_SINGLE" && q.options && typeof q.correctAnswer === "number") {
    return q.options[q.correctAnswer] ?? `Option ${q.correctAnswer + 1}`;
  }
  if (q.type === "MCQ_MULTI" && q.options && Array.isArray(q.correctAnswers)) {
    return q.correctAnswers.map((i) => q.options?.[i] ?? `Option ${i + 1}`).join(", ");
  }
  if (q.type === "FILL_BLANK" && Array.isArray(q.blanks)) {
    return q.blanks.join(" | ");
  }
  if (q.type === "MATCHING" && Array.isArray(q.pairs)) {
    return q.pairs.map((p) => `${p.left} → ${p.right}`).join("; ");
  }
  if (q.expectedAnswer) return q.expectedAnswer;
  if (q.options && typeof q.correctAnswer === "number") {
    return q.options[q.correctAnswer] ?? "";
  }
  return "—";
}

function QuestionSnapshotCard({
  label,
  tone,
  question,
}: {
  label: string;
  tone: "existing" | "incoming";
  question: QuizQuestion;
}) {
  return (
    <div
      className={`rounded-xl border p-3 text-xs ${
        tone === "existing"
          ? "border-slate-200 bg-slate-50 dark:border-white/10 dark:bg-slate-900/70"
          : "border-teal-300 bg-teal-50/50 dark:border-teal-400/30 dark:bg-teal-950/30"
      }`}
    >
      <div className="mb-1.5 flex flex-wrap items-center justify-between gap-1">
        <span
          className={`font-extrabold uppercase tracking-wider ${
            tone === "existing"
              ? "text-slate-600 dark:text-slate-300"
              : "text-teal-800 dark:text-teal-300"
          }`}
        >
          {label}
        </span>
        <span className="rounded bg-white/80 px-1.5 py-0.5 text-[10px] font-bold text-slate-600 dark:bg-white/10 dark:text-slate-300">
          {question.topic} · {QUESTION_FORMAT_LABELS[question.type]}
        </span>
      </div>
      <p className="break-words font-semibold text-slate-900 dark:text-white">
        {question.prompt}
      </p>
      <p className="mt-1.5 break-words text-slate-600 dark:text-slate-300">
        <span className="font-bold">Answer:</span> {summarizeAnswer(question)}
      </p>
      <div className="mt-1.5 flex flex-wrap gap-1.5 text-[10px] font-bold">
        {question.code && (
          <span className="rounded bg-slate-200 px-1.5 py-0.5 text-slate-700 dark:bg-white/10 dark:text-slate-200">
            Code
          </span>
        )}
        {question.diagramSvg && (
          <span className="rounded bg-indigo-100 px-1.5 py-0.5 text-indigo-800 dark:bg-indigo-400/20 dark:text-indigo-200">
            Diagram
          </span>
        )}
        {question.imageUrl && (
          <span className="rounded bg-amber-100 px-1.5 py-0.5 text-amber-800 dark:bg-amber-400/20 dark:text-amber-200">
            Image
          </span>
        )}
        {question.optionImages?.some(Boolean) && (
          <span className="rounded bg-amber-100 px-1.5 py-0.5 text-amber-800 dark:bg-amber-400/20 dark:text-amber-200">
            Option Images
          </span>
        )}
      </div>
    </div>
  );
}

export default function ImportQuestionBankModal({
  onClose,
  onImported,
}: {
  onClose: () => void;
  onImported: (message: string) => Promise<void>;
}) {
  const [preview, setPreview] = useState<PreviewData | null>(null);
  const [targetMode, setTargetMode] = useState<"merge" | "create_new">("merge");
  const [newName, setNewName] = useState("");
  const [newModuleCode, setNewModuleCode] = useState("");
  const [decisions, setDecisions] = useState<Record<string, "replace" | "keep">>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function handleFileSelected(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    setError("");
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const res = await fetch("/api/tutor/question-banks/import/preview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not read import file.");

      const previewData = data as PreviewData;
      setPreview(previewData);
      setTargetMode(previewData.bankExists ? "merge" : "create_new");
      setNewName(
        previewData.bankExists
          ? `${previewData.incomingBank.name} (Imported)`
          : previewData.incomingBank.name,
      );
      setNewModuleCode(previewData.incomingBank.moduleCode);

      const defaultDecisions: Record<string, "replace" | "keep"> = {};
      for (const dup of previewData.duplicates) {
        defaultDecisions[dup.key] = "keep";
      }
      setDecisions(defaultDecisions);
    } catch (err) {
      setError(
        err instanceof SyntaxError
          ? "Selected file is not valid JSON."
          : err instanceof Error
            ? err.message
            : "Could not preview import file.",
      );
      setPreview(null);
    } finally {
      setBusy(false);
    }
  }

  function setAllDecisions(value: "replace" | "keep") {
    if (!preview) return;
    const next: Record<string, "replace" | "keep"> = {};
    for (const dup of preview.duplicates) next[dup.key] = value;
    setDecisions(next);
  }

  async function handleConfirmImport() {
    if (!preview) return;
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/tutor/question-banks/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          targetMode,
          existingBankId: preview.existingBank?.id,
          name: newName.trim() || preview.incomingBank.name,
          moduleCode: newModuleCode.trim() || preview.incomingBank.moduleCode,
          description: preview.incomingBank.description,
          newQuestions: preview.newQuestions,
          duplicates: preview.duplicates.map((d) => ({
            key: d.key,
            existingId: d.existing.id,
            incoming: d.incoming,
          })),
          decisions,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Import failed.");

      const summary = data.createdNewBank
        ? `Imported new bank "[${data.moduleCode}] ${data.bankName}" with ${data.addedCount} question${data.addedCount === 1 ? "" : "s"}.`
        : `Merged into "[${data.moduleCode}] ${data.bankName}": ${data.addedCount} added, ${data.replacedCount} replaced, ${data.keptCount} kept.`;
      await onImported(summary);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Import failed.");
    } finally {
      setBusy(false);
    }
  }

  const replaceCount = Object.values(decisions).filter((v) => v === "replace").length;
  const keepCount = (preview?.duplicates.length ?? 0) - replaceCount;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3 sm:p-4">
      <div className="max-h-[92vh] w-full max-w-4xl overflow-y-auto rounded-3xl bg-white p-5 shadow-xl dark:bg-slate-800 sm:p-6">
        <div className="mb-4 flex items-center justify-between gap-2">
          <h3 className="flex items-center gap-2 text-lg font-black text-navy dark:text-white sm:text-xl">
            <Upload className="h-5 w-5 text-teal-700 dark:text-teal-300" /> Import Question Bank
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close import modal"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-white/10"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {error && (
          <div className="mb-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-semibold text-red-700 dark:border-red-300/20 dark:bg-red-950/40 dark:text-red-200">
            {error}
          </div>
        )}

        {!preview ? (
          <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50 p-10 text-center transition hover:border-teal-500 hover:bg-teal-50/40 dark:border-white/15 dark:bg-slate-900/50 dark:hover:border-teal-400/50">
            <FileUp className="h-9 w-9 text-teal-700 dark:text-teal-300" />
            <span className="text-sm font-bold text-slate-900 dark:text-white">
              {busy ? "Analyzing file…" : "Click to select an exported Studylea Question Bank (.json)"}
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Duplicates will be flagged for your review before anything is changed.
            </span>
            <input
              type="file"
              accept=".json,application/json"
              className="hidden"
              disabled={busy}
              onChange={(e) => {
                void handleFileSelected(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
          </label>
        ) : (
          <div className="space-y-5">
            {/* Import Summary Banner */}
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-white/10 dark:bg-slate-900/60">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="text-sm font-black text-navy dark:text-white">
                    [{preview.incomingBank.moduleCode}] {preview.incomingBank.name}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
                    {preview.incomingCount} total question{preview.incomingCount === 1 ? "" : "s"} in file ·{" "}
                    <span className="font-bold text-emerald-700 dark:text-emerald-300">
                      {preview.newQuestions.length} new
                    </span>{" "}
                    ·{" "}
                    <span className="font-bold text-amber-700 dark:text-amber-300">
                      {preview.duplicates.length} duplicate{preview.duplicates.length === 1 ? "" : "s"} flagged
                    </span>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setPreview(null)}
                  className="inline-flex items-center gap-1 text-xs font-bold text-teal-700 hover:underline dark:text-teal-300"
                >
                  <RefreshCw className="h-3 w-3" /> Choose different file
                </button>
              </div>
            </div>

            {/* Target mode chooser when bank already exists */}
            {preview.bankExists && preview.existingBank && (
              <div className="grid gap-2.5 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => setTargetMode("merge")}
                  className={`rounded-2xl border p-3.5 text-left transition ${
                    targetMode === "merge"
                      ? "border-teal-600 bg-teal-50 dark:border-teal-400/50 dark:bg-teal-400/10"
                      : "border-slate-200 dark:border-white/10"
                  }`}
                >
                  <p className="text-sm font-black text-navy dark:text-white">
                    Merge into existing bank
                  </p>
                  <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
                    Add new questions and review {preview.duplicates.length} duplicate{preview.duplicates.length === 1 ? "" : "s"} below.
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => setTargetMode("create_new")}
                  className={`rounded-2xl border p-3.5 text-left transition ${
                    targetMode === "create_new"
                      ? "border-teal-600 bg-teal-50 dark:border-teal-400/50 dark:bg-teal-400/10"
                      : "border-slate-200 dark:border-white/10"
                  }`}
                >
                  <p className="text-sm font-black text-navy dark:text-white">
                    Import as a brand-new bank
                  </p>
                  <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
                    Keep the existing bank untouched and create a separate copy.
                  </p>
                </button>
              </div>
            )}

            {/* Name & Module Code when creating a new bank */}
            {targetMode === "create_new" && (
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-200">
                  New Bank Name *
                  <input
                    required
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-normal text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white"
                  />
                </label>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-200">
                  Module Code *
                  <input
                    required
                    value={newModuleCode}
                    onChange={(e) => setNewModuleCode(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-normal text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white"
                  />
                </label>
              </div>
            )}

            {/* Duplicate Review Section */}
            {targetMode === "merge" && preview.duplicates.length > 0 && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900 dark:border-amber-400/30 dark:bg-amber-400/10 dark:text-amber-100">
                  <span className="flex items-center gap-1.5 font-bold">
                    <AlertTriangle className="h-4 w-4 shrink-0" />
                    {preview.duplicates.length} duplicate{preview.duplicates.length === 1 ? "" : "s"} found — choose whether to keep existing or replace with new:
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => setAllDecisions("keep")}
                      className="rounded-lg border border-amber-400 bg-white px-2.5 py-1 text-[11px] font-bold text-amber-900 hover:bg-amber-100 dark:bg-slate-900 dark:text-amber-200"
                    >
                      Keep all existing
                    </button>
                    <button
                      type="button"
                      onClick={() => setAllDecisions("replace")}
                      className="rounded-lg bg-amber-500 px-2.5 py-1 text-[11px] font-bold text-amber-950 hover:bg-amber-400"
                    >
                      Replace all with new
                    </button>
                  </div>
                </div>

                <div className="space-y-3">
                  {preview.duplicates.map((dup, idx) => {
                    const choice = decisions[dup.key] ?? "keep";
                    return (
                      <div
                        key={dup.key}
                        className="space-y-2.5 rounded-2xl border border-slate-200 p-3.5 dark:border-white/10"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-black text-slate-700 dark:text-slate-200">
                            Duplicate #{idx + 1}{" "}
                            <span className="font-normal text-slate-500">
                              (matched by {dup.matchReason === "id" ? "ID" : "question prompt"})
                            </span>
                          </span>
                          <div className="flex flex-wrap gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                setDecisions((curr) => ({ ...curr, [dup.key]: "keep" }))
                              }
                              className={`rounded-lg px-3 py-1 text-xs font-bold transition ${
                                choice === "keep"
                                  ? "bg-slate-800 text-white dark:bg-white dark:text-slate-900"
                                  : "border border-slate-300 bg-white text-slate-700 dark:border-white/15 dark:bg-slate-900 dark:text-slate-300"
                              }`}
                            >
                              Keep existing
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setDecisions((curr) => ({ ...curr, [dup.key]: "replace" }))
                              }
                              className={`rounded-lg px-3 py-1 text-xs font-bold transition ${
                                choice === "replace"
                                  ? "bg-teal-700 text-white dark:bg-teal-300 dark:text-slate-950"
                                  : "border border-teal-300 bg-white text-teal-800 dark:border-teal-400/30 dark:bg-slate-900 dark:text-teal-200"
                              }`}
                            >
                              Replace with new
                            </button>
                          </div>
                        </div>

                        <div className="grid gap-2.5 sm:grid-cols-2">
                          <QuestionSnapshotCard
                            label="Existing in this database"
                            tone="existing"
                            question={dup.existing}
                          />
                          <QuestionSnapshotCard
                            label="Incoming from file"
                            tone="incoming"
                            question={dup.incoming}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Confirmation Footer */}
            <div className="flex flex-col gap-3 border-t border-slate-200 pt-4 dark:border-white/10 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                {targetMode === "create_new"
                  ? `Will create a new bank with ${preview.incomingCount} question${preview.incomingCount === 1 ? "" : "s"}.`
                  : `Will add ${preview.newQuestions.length} new, replace ${replaceCount}, and keep ${keepCount} existing.`}
              </p>
              <div className="flex flex-wrap justify-end gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-bold text-slate-700 dark:border-white/15 dark:text-slate-200"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleConfirmImport()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-5 py-2 text-xs font-bold text-white hover:bg-teal-800 disabled:opacity-50"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  {busy ? "Importing…" : "Confirm Import"}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
