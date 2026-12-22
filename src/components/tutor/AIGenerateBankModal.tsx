"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, Check, Paperclip, Sparkles, X } from "lucide-react";
import QuizQuestionEditor from "@/components/tutor/QuizQuestionEditor";
import AIGenerationProgress, { useAIGenerationProgress } from "@/components/AIGenerationProgress";
import {
  QUESTION_FORMATS,
  QUESTION_FORMAT_LABELS,
  type QuestionFormat,
  type QuizQuestion,
} from "@/lib/quiz-types";

type LessonOption = { id: string; title: string; category?: { name: string } | null };

type ProviderOption = {
  provider: string;
  label: string;
  models: string[];
};

type DuplicateAction = "add" | "overwrite" | "skip";

type ReviewItem = {
  question: QuizQuestion;
  existingId?: string;
  existingPrompt?: string;
  duplicateAction: DuplicateAction;
};

type Props = {
  open: boolean;
  targetBankId: string;
  defaultModuleCode: string;
  moduleCodes: string[];
  lessons: LessonOption[];
  onClose: () => void;
  onApproved: (result: { questionBank: unknown; message: string; appendedToTarget: boolean }) => void;
};

export default function AIGenerateBankModal({
  open,
  targetBankId,
  defaultModuleCode,
  moduleCodes,
  lessons,
  onClose,
  onApproved,
}: Props) {
  const [step, setStep] = useState<"configure" | "review">("configure");
  const [moduleCode, setModuleCode] = useState(defaultModuleCode);
  const [bankName, setBankName] = useState("");
  const [topic, setTopic] = useState("");
  const [prompt, setPrompt] = useState("");
  const [questionCount, setQuestionCount] = useState(5);
  const [formats, setFormats] = useState<QuestionFormat[]>(["MCQ_SINGLE", "MCQ_MULTI", "FILL_BLANK"]);
  const [selectedLessonIds, setSelectedLessonIds] = useState<string[]>([]);
  const [attachedFiles, setAttachedFiles] = useState<File[]>([]);

  // Assigned LLM state & inline switcher
  const [assignedLLM, setAssignedLLM] = useState<{ provider: string; providerLabel: string; model: string } | null>(null);
  const [availableProviders, setAvailableProviders] = useState<ProviderOption[]>([]);
  const [changingModel, setChangingModel] = useState(false);
  const [draftProvider, setDraftProvider] = useState("");
  const [draftModel, setDraftModel] = useState("");
  const [savingModel, setSavingModel] = useState(false);

  // Review state
  const [reviewItems, setReviewItems] = useState<ReviewItem[]>([]);
  const [usedLLM, setUsedLLM] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const genProgress = useAIGenerationProgress(busy && step === "configure");

  useEffect(() => {
    if (!open) return;
    setStep("configure");
    setModuleCode(defaultModuleCode);
    setBankName("");
    setTopic("");
    setPrompt("");
    setQuestionCount(5);
    setFormats(["MCQ_SINGLE", "MCQ_MULTI", "FILL_BLANK"]);
    setSelectedLessonIds([]);
    setAttachedFiles([]);
    setReviewItems([]);
    setError("");
    setChangingModel(false);

    fetch("/api/tutor/llm", { cache: "no-store" })
      .then((res) => res.json())
      .then((data) => {
        if (data.assigned) {
          setAssignedLLM(data.assigned);
          setDraftProvider(data.assigned.provider);
          setDraftModel(data.assigned.model);
        }
        if (Array.isArray(data.availableProviders)) {
          setAvailableProviders(data.availableProviders);
        }
      })
      .catch(() => { /* Keep modal usable if LLM metadata endpoint is temporarily unavailable */ });
  }, [open, defaultModuleCode]);

  if (!open) return null;

  function toggleFormat(fmt: QuestionFormat) {
    setFormats((curr) =>
      curr.includes(fmt) ? (curr.length > 1 ? curr.filter((item) => item !== fmt) : curr) : [...curr, fmt],
    );
  }

  async function saveModelChange() {
    if (!draftProvider || !draftModel.trim()) return;
    setSavingModel(true);
    setError("");
    try {
      const response = await fetch("/api/tutor/llm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ provider: draftProvider, model: draftModel.trim() }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not switch LLM model.");
      setAssignedLLM(data.assigned);
      setChangingModel(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not switch LLM model.");
    } finally {
      setSavingModel(false);
    }
  }

  async function handleGenerate(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const formData = new FormData();
      if (targetBankId) formData.append("questionBankId", targetBankId);
      formData.append("moduleCode", moduleCode);
      formData.append("name", bankName);
      formData.append("topic", topic);
      formData.append("instructions", prompt);
      formData.append("questionCount", String(Math.max(1, Math.min(30, questionCount || 5))));
      formData.append("formats", JSON.stringify(formats));
      formData.append("lessonIds", JSON.stringify(selectedLessonIds));
      formData.append("previewOnly", "true");
      for (const file of attachedFiles) {
        formData.append("files", file);
      }

      const response = await fetch("/api/tutor/question-banks/generate", {
        method: "POST",
        body: formData,
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not generate questions.");

      const dupMap = (data.duplicateMatches || {}) as Record<string, { existingId: string; existingPrompt: string }>;
      const items: ReviewItem[] = (data.generatedQuestions || []).map((q: QuizQuestion) => {
        const dup = dupMap[q.id];
        return {
          question: q,
          existingId: dup?.existingId,
          existingPrompt: dup?.existingPrompt,
          duplicateAction: dup ? "overwrite" : "add",
        };
      });

      setReviewItems(items);
      setUsedLLM(Boolean(data.usedLLM));
      setStep("review");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not generate questions.");
    } finally {
      setBusy(false);
    }
  }

  async function handleApprove() {
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/tutor/question-banks/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "approve",
          ...(targetBankId ? { questionBankId: targetBankId } : {}),
          moduleCode,
          name: bankName,
          items: reviewItems.map((item) => ({
            question: item.question,
            duplicateAction: item.duplicateAction,
            existingId: item.existingId,
          })),
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not save approved questions.");

      const parts = [
        data.added ? `${data.added} added` : "",
        data.overwritten ? `${data.overwritten} overwritten` : "",
        data.skipped ? `${data.skipped} skipped` : "",
      ].filter(Boolean);

      onApproved({
        questionBank: data.questionBank,
        appendedToTarget: Boolean(targetBankId),
        message: `Question bank updated (${parts.join(", ") || "saved"}).`,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save approved questions.");
    } finally {
      setBusy(false);
    }
  }

  const activeProviderModels = availableProviders.find((p) => p.provider === draftProvider)?.models ?? [];
  const duplicateCount = reviewItems.filter((item) => Boolean(item.existingId)).length;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-3xl bg-white p-6 shadow-xl dark:bg-slate-800">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h3 className="text-xl font-black text-navy dark:text-white">
              {step === "review"
                ? "Review & approve generated questions"
                : targetBankId
                  ? "Generate questions into bank"
                  : "Generate question bank with AI"}
            </h3>
            {step === "review" && (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Edit any question before adding to the question bank.
                {duplicateCount > 0 && ` ${duplicateCount} ${duplicateCount === 1 ? "question already exists" : "questions already exist"} in this bank.`}
              </p>
            )}
          </div>
          <button type="button" onClick={onClose} aria-label="Close"><X className="h-5 w-5" /></button>
        </div>

        {error && (
          <div className="mb-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-semibold text-red-700 dark:border-red-300/20 dark:bg-red-950/40 dark:text-red-200">
            {error}
          </div>
        )}

        {step === "configure" ? (
          <form onSubmit={handleGenerate} className="space-y-4">
            {!targetBankId && (
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block text-sm font-bold text-slate-700 dark:text-slate-200">
                  Module Code *
                  <input required maxLength={100} list="ai-module-codes" value={moduleCode} onChange={(e) => setModuleCode(e.target.value)} placeholder="e.g. CS101" className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white" />
                  <datalist id="ai-module-codes">
                    {moduleCodes.map((code) => <option key={code} value={code} />)}
                  </datalist>
                </label>
                <label className="block text-sm font-bold text-slate-700 dark:text-slate-200">
                  Bank name (optional)
                  <input maxLength={200} value={bankName} onChange={(e) => setBankName(e.target.value)} placeholder="Auto-generated if blank" className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white" />
                </label>
              </div>
            )}

            {/* Prompt input + Assigned LLM & toggle link */}
            <div>
              <label className="block text-sm font-bold text-slate-700 dark:text-slate-200">
                Prompt for LLM
                <textarea
                  rows={6}
                  maxLength={2000}
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  placeholder="Describe the concepts, difficulty level, or specific focus areas for the LLM..."
                  className="mt-1 min-h-[150px] w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-normal text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white"
                />
              </label>

              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 px-3 py-2 text-xs dark:bg-white/[0.04]">
                <span className="text-slate-600 dark:text-slate-300">
                  Assigned LLM:{" "}
                  <strong className="text-slate-900 dark:text-white">
                    {assignedLLM ? `${assignedLLM.providerLabel} · ${assignedLLM.model}` : "Default configured model"}
                  </strong>
                </span>
                <button
                  type="button"
                  onClick={() => setChangingModel(!changingModel)}
                  className="font-bold text-teal-700 hover:underline dark:text-teal-300"
                >
                  {changingModel ? "Cancel" : "Change LLM model"}
                </button>
              </div>

              {changingModel && (
                <div className="mt-2 grid gap-2 rounded-xl border border-teal-200 bg-teal-50/50 p-3 sm:grid-cols-[1fr_1fr_auto] dark:border-teal-300/20 dark:bg-teal-300/5">
                  <select
                    value={draftProvider}
                    onChange={(e) => {
                      const nextProvider = e.target.value;
                      setDraftProvider(nextProvider);
                      const firstModel = availableProviders.find((p) => p.provider === nextProvider)?.models[0] ?? "";
                      setDraftModel(firstModel);
                    }}
                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-white/10 dark:bg-slate-900 dark:text-white"
                  >
                    {availableProviders.map((p) => (
                      <option key={p.provider} value={p.provider}>{p.label}</option>
                    ))}
                  </select>
                  <div>
                    <input
                      list="tutor-llm-models"
                      value={draftModel}
                      onChange={(e) => setDraftModel(e.target.value)}
                      placeholder="Model ID"
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-white/10 dark:bg-slate-900 dark:text-white"
                    />
                    <datalist id="tutor-llm-models">
                      {activeProviderModels.map((m) => <option key={m} value={m} />)}
                    </datalist>
                  </div>
                  <button
                    type="button"
                    disabled={savingModel || !draftModel.trim()}
                    onClick={() => void saveModelChange()}
                    className="rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-teal-800 disabled:opacity-50"
                  >
                    {savingModel ? "Saving…" : "Apply"}
                  </button>
                </div>
              )}
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block text-sm font-bold text-slate-700 dark:text-slate-200">
                Topic tag
                <input maxLength={100} value={topic} onChange={(e) => setTopic(e.target.value)} placeholder="e.g. Recursion, SQL Joins" className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white" />
              </label>
              <label className="block text-sm font-bold text-slate-700 dark:text-slate-200">
                Number of questions to generate
                <input
                  type="number"
                  min={1}
                  max={30}
                  value={questionCount === 0 ? "" : questionCount}
                  onChange={(e) => {
                    const raw = e.target.value;
                    if (raw === "") {
                      setQuestionCount(0);
                      return;
                    }
                    const parsed = Number.parseInt(raw, 10);
                    if (Number.isFinite(parsed)) {
                      setQuestionCount(Math.min(30, Math.max(0, parsed)));
                    }
                  }}
                  onBlur={() => {
                    setQuestionCount((curr) => Math.max(1, Math.min(30, curr || 5)));
                  }}
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white"
                />
              </label>
            </div>

            <div>
              <p className="mb-2 text-sm font-bold text-slate-700 dark:text-slate-200">Question formats</p>
              <div className="flex flex-wrap gap-2">
                {QUESTION_FORMATS.map((fmt) => {
                  const selected = formats.includes(fmt);
                  return (
                    <button
                      key={fmt}
                      type="button"
                      onClick={() => toggleFormat(fmt)}
                      className={`rounded-xl border px-3 py-1.5 text-xs font-bold transition ${selected ? "border-teal-600 bg-teal-50 text-teal-800 dark:border-teal-300/50 dark:bg-teal-300/15 dark:text-teal-200" : "border-slate-200 text-slate-600 dark:border-white/10 dark:text-slate-300"}`}
                    >
                      {QUESTION_FORMAT_LABELS[fmt]}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Source section: available lessons + file attachments */}
            <div className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-4 dark:border-white/10 dark:bg-white/[0.03]">
              <p className="text-sm font-bold text-slate-800 dark:text-white">Source Materials</p>

              {lessons.length > 0 && (
                <div>
                  <p className="mb-1.5 text-xs font-bold text-slate-600 dark:text-slate-300">Available lessons</p>
                  <div className="max-h-32 space-y-1.5 overflow-y-auto rounded-xl border border-slate-200 bg-white p-2.5 dark:border-white/10 dark:bg-slate-900">
                    {lessons.map((lesson) => (
                      <label key={lesson.id} className="flex cursor-pointer items-center gap-2 text-sm text-slate-700 dark:text-slate-200">
                        <input
                          type="checkbox"
                          checked={selectedLessonIds.includes(lesson.id)}
                          onChange={() => setSelectedLessonIds((curr) => curr.includes(lesson.id) ? curr.filter((id) => id !== lesson.id) : [...curr, lesson.id])}
                          className="rounded accent-teal-700"
                        />
                        <span>{lesson.title}</span>
                      </label>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <p className="mb-1.5 text-xs font-bold text-slate-600 dark:text-slate-300">
                  Attach materials (PDF, Text, Slides .pptx, Excel .xlsx, Word .docx)
                </p>
                <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-dashed border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:border-teal-500 dark:border-white/15 dark:bg-slate-900 dark:text-slate-200">
                  <Paperclip className="h-3.5 w-3.5" /> Choose files
                  <input
                    type="file"
                    multiple
                    accept=".pdf,.txt,.md,.csv,.tsv,.pptx,.xlsx,.docx"
                    onChange={(e) => {
                      const picked = Array.from(e.target.files ?? []);
                      if (picked.length > 0) setAttachedFiles((curr) => [...curr, ...picked].slice(0, 5));
                      e.target.value = "";
                    }}
                    className="hidden"
                  />
                </label>
                {attachedFiles.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {attachedFiles.map((file, idx) => (
                      <span key={`${file.name}-${idx}`} className="inline-flex items-center gap-1.5 rounded-lg bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 ring-1 ring-slate-200 dark:bg-slate-900 dark:text-slate-200 dark:ring-white/10">
                        {file.name}
                        <button type="button" onClick={() => setAttachedFiles((curr) => curr.filter((_, i) => i !== idx))} aria-label="Remove file">
                          <X className="h-3 w-3 text-slate-400 hover:text-red-500" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {busy && (
              <div className="mt-4">
                <AIGenerationProgress
                  title="Generating Questions…"
                  progressPercent={genProgress.progressPercent}
                  elapsedSeconds={genProgress.elapsedSeconds}
                  progressMessage={genProgress.progressMessage}
                />
              </div>
            )}

            <div className="mt-6 flex justify-end gap-3">
              <button type="button" onClick={onClose} className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-bold text-slate-700 dark:border-white/10 dark:text-slate-200">Cancel</button>
              <button type="submit" disabled={busy} className="inline-flex items-center gap-2 rounded-xl bg-teal-700 px-5 py-2.5 text-sm font-bold text-white hover:bg-teal-800 disabled:opacity-50">
                <Sparkles className="h-4 w-4" /> {busy ? "Generating…" : "Generate Question(s)"}
              </button>
            </div>
          </form>
        ) : (
          <div className="space-y-4">
            {!usedLLM && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs font-semibold text-amber-900 dark:border-amber-300/20 dark:bg-amber-300/10 dark:text-amber-200">
                Generated using lesson text fallback (LLM was unavailable or returned no valid items).
              </div>
            )}

            {reviewItems.map((item, idx) => {
              const isDuplicate = Boolean(item.existingId);
              return (
                <div
                  key={item.question.id}
                  className={`space-y-3 rounded-2xl p-3 ${isDuplicate ? "border-2 border-amber-400 bg-amber-50/70 dark:border-amber-400/50 dark:bg-amber-400/10" : ""}`}
                >
                  {isDuplicate && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-amber-100 px-3 py-2 text-xs text-amber-950 dark:bg-amber-400/20 dark:text-amber-100">
                      <span className="inline-flex items-center gap-1.5 font-bold">
                        <AlertTriangle className="h-4 w-4 text-amber-700 dark:text-amber-300" />
                        Already exists in question bank
                      </span>
                      <div className="flex flex-wrap items-center gap-2">
                        {(["overwrite", "add", "skip"] as DuplicateAction[]).map((action) => (
                          <button
                            key={action}
                            type="button"
                            onClick={() =>
                              setReviewItems((curr) =>
                                curr.map((entry, i) => (i === idx ? { ...entry, duplicateAction: action } : entry)),
                              )
                            }
                            className={`rounded-lg px-2.5 py-1 text-xs font-bold capitalize ${
                              item.duplicateAction === action
                                ? "bg-amber-700 text-white"
                                : "bg-white text-amber-900 dark:bg-slate-900 dark:text-amber-100"
                            }`}
                          >
                            {action === "overwrite" ? "Overwrite existing" : action === "add" ? "Add as new" : "Skip"}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  <QuizQuestionEditor
                    question={item.question}
                    index={idx}
                    canDelete={reviewItems.length > 1}
                    onChange={(updated) =>
                      setReviewItems((curr) =>
                        curr.map((entry, i) => (i === idx ? { ...entry, question: updated } : entry)),
                      )
                    }
                    onDelete={() => setReviewItems((curr) => curr.filter((_, i) => i !== idx))}
                  />
                </div>
              );
            })}

            <div className="mt-6 flex flex-wrap justify-between gap-3">
              <button type="button" onClick={() => setStep("configure")} disabled={busy} className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-bold text-slate-700 dark:border-white/10 dark:text-slate-200">
                Back to prompt
              </button>
              <div className="flex gap-3">
                <button type="button" onClick={onClose} disabled={busy} className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-bold text-slate-700 dark:border-white/10 dark:text-slate-200">
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={busy || reviewItems.length === 0}
                  onClick={() => void handleApprove()}
                  className="inline-flex items-center gap-2 rounded-xl bg-teal-700 px-5 py-2.5 text-sm font-bold text-white hover:bg-teal-800 disabled:opacity-50"
                >
                  <Check className="h-4 w-4" /> {busy ? "Saving…" : "Approve & add to bank"}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
