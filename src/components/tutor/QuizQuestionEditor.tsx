"use client";

import { Eye, EyeOff, Plus, Trash2 } from "lucide-react";
import { QUESTION_FORMATS, QUESTION_FORMAT_LABELS, type QuestionFormat, type QuizQuestion } from "@/lib/quiz-types";

export function createEmptyQuestion(type: QuestionFormat = "MCQ_SINGLE", topic = "General"): QuizQuestion {
  const id = `q_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  if (type === "MCQ_MULTI") {
    return { id, type, topic, isActive: true, prompt: "", options: ["", "", "", ""], correctAnswers: [0, 1] };
  }
  if (type === "FILL_BLANK") {
    return { id, type, topic, isActive: true, prompt: "In JavaScript, ___ declares a block-scoped variable.", blanks: ["let"] };
  }
  if (type === "MATCHING") {
    return {
      id,
      type,
      topic,
      isActive: true,
      prompt: "Match each item on the left with its pair on the right.",
      pairs: [
        { left: "", right: "" },
        { left: "", right: "" },
      ],
    };
  }
  if (type === "SHORT_ANSWER") {
    return { id, type, topic, isActive: true, prompt: "", expectedAnswer: "", acceptedKeywords: [] };
  }
  if (type === "CODE_REVIEW") {
    return {
      id,
      type,
      topic,
      isActive: true,
      prompt: "What does the following code output?",
      code: "",
      language: "typescript",
      options: ["", "", "", ""],
      correctAnswer: 0,
    };
  }
  return { id, type: "MCQ_SINGLE", topic, isActive: true, prompt: "", options: ["", "", "", ""], correctAnswer: 0 };
}

type Props = {
  question: QuizQuestion;
  index: number;
  canDelete: boolean;
  onChange: (updated: QuizQuestion) => void;
  onDelete: () => void;
};

export default function QuizQuestionEditor({ question, index, canDelete, onChange, onDelete }: Props) {
  const isCodeMcq = question.type === "CODE_REVIEW" && Array.isArray(question.options);

  function switchFormat(nextType: QuestionFormat) {
    const template = createEmptyQuestion(nextType, question.topic || "General");
    onChange({
      ...template,
      id: question.id,
      isActive: question.isActive,
      prompt: question.prompt || template.prompt,
    });
  }

  return (
    <div className={`space-y-3 rounded-2xl border p-4 ${question.isActive ? "border-slate-200 bg-slate-50/70 dark:border-white/10 dark:bg-white/[0.03]" : "border-amber-300/60 bg-amber-50/40 opacity-80 dark:border-amber-300/20 dark:bg-amber-300/5"}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-black text-navy dark:text-white">Question {index + 1}</span>
          <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${
            question.isActive && question.status !== "DRAFT"
              ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-400/20 dark:text-emerald-200"
              : "bg-amber-200 text-amber-900 dark:bg-amber-300/20 dark:text-amber-200"
          }`}>
            {question.isActive && question.status !== "DRAFT" ? "Published" : "Draft"}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              const nextActive = !question.isActive;
              onChange({ ...question, isActive: nextActive, status: nextActive ? "PUBLISHED" : "DRAFT" });
            }}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-white/10 dark:bg-slate-900 dark:text-slate-200"
          >
            {question.isActive ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
            {question.isActive ? "Disable" : "Publish"}
          </button>
          {canDelete && (
            <button type="button" onClick={onDelete} className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2.5 py-1 text-xs font-bold text-red-700 hover:bg-red-50 dark:border-red-300/30 dark:text-red-300">
              <Trash2 className="h-3.5 w-3.5" /> Delete
            </button>
          )}
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-xs font-bold text-slate-600 dark:text-slate-300">
          Format
          <select
            value={question.type}
            onChange={(e) => switchFormat(e.target.value as QuestionFormat)}
            className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-normal text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white"
          >
            {QUESTION_FORMATS.map((fmt) => (
              <option key={fmt} value={fmt}>{QUESTION_FORMAT_LABELS[fmt]}</option>
            ))}
          </select>
        </label>
        <label className="text-xs font-bold text-slate-600 dark:text-slate-300">
          Topic
          <input
            required
            maxLength={100}
            value={question.topic}
            onChange={(e) => onChange({ ...question, topic: e.target.value })}
            placeholder="e.g. Functions, Loops, SQL"
            className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-normal text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white"
          />
        </label>
      </div>

      <label className="block text-xs font-bold text-slate-600 dark:text-slate-300">
        Prompt {question.type === "FILL_BLANK" && <span className="font-normal text-slate-400">(use ___ for each blank)</span>}
        <textarea
          required
          rows={2}
          maxLength={2000}
          value={question.prompt}
          onChange={(e) => onChange({ ...question, prompt: e.target.value })}
          className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-normal text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white"
        />
      </label>

      {question.type === "CODE_REVIEW" && (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="text-xs font-bold text-slate-600 dark:text-slate-300">
              Code snippet (language:
              <input
                value={question.language ?? "typescript"}
                onChange={(e) => onChange({ ...question, language: e.target.value })}
                className="ml-2 w-28 rounded-lg border border-slate-300 bg-white px-2 py-0.5 text-xs font-normal dark:border-white/10 dark:bg-slate-900 dark:text-white"
              />
              )
            </label>
            <button
              type="button"
              onClick={() => {
                if (isCodeMcq) {
                  onChange({ ...question, options: undefined, correctAnswer: undefined, expectedAnswer: question.expectedAnswer || "" });
                } else {
                  onChange({ ...question, options: ["", "", "", ""], correctAnswer: 0, expectedAnswer: undefined });
                }
              }}
              className="text-xs font-bold text-teal-700 hover:underline dark:text-teal-300"
            >
              Switch to {isCodeMcq ? "short tracing answer" : "MCQ choices"}
            </button>
          </div>
          <textarea
            rows={4}
            value={question.code ?? ""}
            onChange={(e) => onChange({ ...question, code: e.target.value })}
            placeholder="Paste code to review or trace..."
            className="w-full rounded-xl border border-slate-300 bg-slate-900 px-3 py-2 font-mono text-xs text-slate-100 dark:border-white/10"
          />
        </div>
      )}

      {(question.type === "MCQ_SINGLE" || isCodeMcq) && question.options && (
        <div className="space-y-2">
          <p className="text-xs font-bold text-slate-600 dark:text-slate-300">Options (select the single correct answer)</p>
          <div className="grid gap-2 sm:grid-cols-2">
            {question.options.map((option, oIndex) => (
              <label key={oIndex} className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 dark:border-white/10 dark:bg-slate-900">
                <input
                  type="radio"
                  name={`correct-${question.id}`}
                  checked={question.correctAnswer === oIndex}
                  onChange={() => onChange({ ...question, correctAnswer: oIndex })}
                  className="accent-teal-700"
                />
                <input
                  required
                  value={option}
                  onChange={(e) => {
                    const next = [...question.options!];
                    next[oIndex] = e.target.value;
                    onChange({ ...question, options: next });
                  }}
                  placeholder={`Option ${oIndex + 1}`}
                  className="w-full bg-transparent text-sm text-slate-900 outline-none dark:text-white"
                />
              </label>
            ))}
          </div>
        </div>
      )}

      {question.type === "MCQ_MULTI" && question.options && (
        <div className="space-y-2">
          <p className="text-xs font-bold text-slate-600 dark:text-slate-300">Options (check all correct answers)</p>
          <div className="grid gap-2 sm:grid-cols-2">
            {question.options.map((option, oIndex) => {
              const checked = (question.correctAnswers ?? []).includes(oIndex);
              return (
                <label key={oIndex} className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 dark:border-white/10 dark:bg-slate-900">
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => {
                      const current = question.correctAnswers ?? [];
                      const next = checked ? current.filter((i) => i !== oIndex) : [...current, oIndex].sort((a, b) => a - b);
                      onChange({ ...question, correctAnswers: next });
                    }}
                    className="rounded accent-teal-700"
                  />
                  <input
                    required
                    value={option}
                    onChange={(e) => {
                      const next = [...question.options!];
                      next[oIndex] = e.target.value;
                      onChange({ ...question, options: next });
                    }}
                    placeholder={`Option ${oIndex + 1}`}
                    className="w-full bg-transparent text-sm text-slate-900 outline-none dark:text-white"
                  />
                </label>
              );
            })}
          </div>
        </div>
      )}

      {question.type === "FILL_BLANK" && (
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold text-slate-600 dark:text-slate-300">Expected blank answers (in order)</p>
            <button
              type="button"
              onClick={() => onChange({ ...question, blanks: [...(question.blanks ?? []), ""] })}
              className="inline-flex items-center gap-1 text-xs font-bold text-teal-700 hover:underline dark:text-teal-300"
            >
              <Plus className="h-3.5 w-3.5" /> Add blank
            </button>
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            {(question.blanks ?? [""]).map((blank, bIdx) => (
              <div key={bIdx} className="flex items-center gap-1.5">
                <input
                  required
                  value={blank}
                  onChange={(e) => {
                    const next = [...(question.blanks ?? [])];
                    next[bIdx] = e.target.value;
                    onChange({ ...question, blanks: next });
                  }}
                  placeholder={`Blank ${bIdx + 1} answer`}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white"
                />
                {(question.blanks?.length ?? 0) > 1 && (
                  <button
                    type="button"
                    onClick={() => onChange({ ...question, blanks: (question.blanks ?? []).filter((_, i) => i !== bIdx) })}
                    className="rounded-lg p-1.5 text-red-600 hover:bg-red-50 dark:text-red-300"
                    aria-label="Remove blank"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {question.type === "MATCHING" && (
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold text-slate-600 dark:text-slate-300">Left ↔ Right pairs</p>
            <button
              type="button"
              onClick={() => onChange({ ...question, pairs: [...(question.pairs ?? []), { left: "", right: "" }] })}
              className="inline-flex items-center gap-1 text-xs font-bold text-teal-700 hover:underline dark:text-teal-300"
            >
              <Plus className="h-3.5 w-3.5" /> Add pair
            </button>
          </div>
          <div className="space-y-2">
            {(question.pairs ?? []).map((pair, pIdx) => (
              <div key={pIdx} className="grid grid-cols-[1fr_1fr_auto] items-center gap-2">
                <input
                  required
                  value={pair.left}
                  onChange={(e) => {
                    const next = [...(question.pairs ?? [])];
                    next[pIdx] = { ...next[pIdx], left: e.target.value };
                    onChange({ ...question, pairs: next });
                  }}
                  placeholder={`Left ${pIdx + 1}`}
                  className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white"
                />
                <input
                  required
                  value={pair.right}
                  onChange={(e) => {
                    const next = [...(question.pairs ?? [])];
                    next[pIdx] = { ...next[pIdx], right: e.target.value };
                    onChange({ ...question, pairs: next });
                  }}
                  placeholder={`Right ${pIdx + 1}`}
                  className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white"
                />
                {(question.pairs?.length ?? 0) > 2 && (
                  <button
                    type="button"
                    onClick={() => onChange({ ...question, pairs: (question.pairs ?? []).filter((_, i) => i !== pIdx) })}
                    className="rounded-lg p-1.5 text-red-600 hover:bg-red-50 dark:text-red-300"
                    aria-label="Remove pair"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {(question.type === "SHORT_ANSWER" || (question.type === "CODE_REVIEW" && !isCodeMcq)) && (
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-xs font-bold text-slate-600 dark:text-slate-300">
            Expected answer
            <input
              required
              value={question.expectedAnswer ?? ""}
              onChange={(e) => onChange({ ...question, expectedAnswer: e.target.value })}
              placeholder="Exact or sample expected answer"
              className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-normal text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white"
            />
          </label>
          <label className="text-xs font-bold text-slate-600 dark:text-slate-300">
            Accepted keywords (comma-separated, optional)
            <input
              value={(question.acceptedKeywords ?? []).join(", ")}
              onChange={(e) => onChange({
                ...question,
                acceptedKeywords: e.target.value.split(",").map((s) => s.trim()).filter(Boolean),
              })}
              placeholder="e.g. recursion, base case"
              className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-normal text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white"
            />
          </label>
        </div>
      )}
    </div>
  );
}
