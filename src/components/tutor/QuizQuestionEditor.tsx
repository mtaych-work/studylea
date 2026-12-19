"use client";

import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown, Eye, EyeOff, Plus, Sparkles, Trash2 } from "lucide-react";
import { QUESTION_FORMATS, QUESTION_FORMAT_LABELS, type QuestionFormat, type QuizQuestion } from "@/lib/quiz-types";
import QuestionDiagramBlock from "@/components/QuestionDiagramBlock";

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
  onPreview?: () => void;
  topicSuggestions?: string[];
  titleOverride?: string;
};

function TopicCombobox({
  value,
  suggestions = [],
  onChange,
}: {
  value: string;
  suggestions?: string[];
  onChange: (next: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [filtering, setFiltering] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const optionRefs = useRef<(HTMLButtonElement | null)[]>([]);

  useEffect(() => {
    if (!open) return;
    function handleOutsideClick(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
        setFiltering(false);
      }
    }
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, [open]);

  const query = value.trim().toLowerCase();
  const visibleOptions = filtering && query
    ? suggestions
        .filter((topic) => topic.toLowerCase().includes(query))
        .sort((a, b) => {
          const aStarts = a.toLowerCase().startsWith(query) ? 0 : 1;
          const bStarts = b.toLowerCase().startsWith(query) ? 0 : 1;
          return aStarts - bStarts || a.localeCompare(b);
        })
    : suggestions;
  const exactMatch = suggestions.some((topic) => topic.toLowerCase() === query);
  const canAddNew = value.trim().length > 0 && !exactMatch;
  const totalItems = visibleOptions.length + (canAddNew ? 1 : 0);

  useEffect(() => {
    if (open && highlightedIndex >= 0) {
      optionRefs.current[highlightedIndex]?.scrollIntoView({ block: "nearest" });
    }
  }, [open, highlightedIndex]);

  function selectOption(nextValue: string) {
    onChange(nextValue);
    setOpen(false);
    setFiltering(false);
  }

  return (
    <div ref={containerRef} className="relative mt-1">
      <div className="relative">
        <input
          required
          maxLength={100}
          value={value}
          onFocus={() => {
            setOpen(true);
            setFiltering(false);
            const idx = suggestions.findIndex((topic) => topic.toLowerCase() === query);
            setHighlightedIndex(idx >= 0 ? idx : 0);
          }}
          onChange={(e) => {
            onChange(e.target.value);
            setOpen(true);
            setFiltering(true);
            setHighlightedIndex(0);
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              if (!open) {
                setOpen(true);
                setFiltering(false);
                setHighlightedIndex(0);
              } else if (totalItems > 0) {
                setHighlightedIndex((prev) => (prev + 1) % totalItems);
              }
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              if (!open) {
                setOpen(true);
                setFiltering(false);
                setHighlightedIndex(Math.max(0, totalItems - 1));
              } else if (totalItems > 0) {
                setHighlightedIndex((prev) => (prev - 1 + totalItems) % totalItems);
              }
            } else if (e.key === "Enter") {
              if (open && totalItems > 0) {
                e.preventDefault();
                if (highlightedIndex < visibleOptions.length) {
                  selectOption(visibleOptions[highlightedIndex]);
                } else if (canAddNew) {
                  selectOption(value.trim());
                }
              } else {
                setOpen(false);
                setFiltering(false);
              }
            } else if (e.key === "Escape") {
              setOpen(false);
              setFiltering(false);
            }
          }}
          placeholder="Select or type a topic"
          className="w-full rounded-xl border border-slate-300 bg-white py-2 pl-3 pr-9 text-sm font-normal text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white"
        />
        {suggestions.length > 0 && (
          <button
            type="button"
            tabIndex={-1}
            aria-label="Toggle topic list"
            onClick={() => {
              setOpen((curr) => {
                const next = !curr;
                if (next) {
                  const idx = suggestions.findIndex((topic) => topic.toLowerCase() === query);
                  setHighlightedIndex(idx >= 0 ? idx : 0);
                }
                return next;
              });
              setFiltering(false);
            }}
            className="absolute inset-y-0 right-0 flex items-center px-2.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
          >
            <ChevronDown className={`h-4 w-4 transition-transform ${open ? "rotate-180" : ""}`} />
          </button>
        )}
      </div>

      {open && (visibleOptions.length > 0 || canAddNew) && (
        <div className="absolute z-30 mt-1 max-h-60 w-full overflow-y-auto rounded-xl border border-slate-200 bg-white py-1 shadow-lg dark:border-white/10 dark:bg-slate-900">
          {visibleOptions.map((topicOption, idx) => {
            const isSelected = topicOption.toLowerCase() === query;
            const isHighlighted = idx === highlightedIndex;
            return (
              <button
                key={topicOption}
                ref={(el) => {
                  optionRefs.current[idx] = el;
                }}
                type="button"
                onMouseEnter={() => setHighlightedIndex(idx)}
                onClick={() => selectOption(topicOption)}
                className={`flex w-full items-center justify-between px-3 py-2 text-left text-sm transition ${
                  isSelected
                    ? "bg-teal-50 font-semibold text-teal-800 dark:bg-teal-400/15 dark:text-teal-200"
                    : isHighlighted
                      ? "bg-slate-100 font-normal text-slate-900 dark:bg-white/10 dark:text-white"
                      : "font-normal text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-white/5"
                }`}
              >
                <span className="truncate">{topicOption}</span>
                {isSelected && <Check className="h-3.5 w-3.5 shrink-0" />}
              </button>
            );
          })}
          {canAddNew && (
            <button
              ref={(el) => {
                optionRefs.current[visibleOptions.length] = el;
              }}
              type="button"
              onMouseEnter={() => setHighlightedIndex(visibleOptions.length)}
              onClick={() => selectOption(value.trim())}
              className={`flex w-full items-center gap-1.5 px-3 py-2 text-left text-sm font-semibold text-teal-700 dark:text-teal-300 ${
                highlightedIndex === visibleOptions.length
                  ? "bg-teal-50 dark:bg-teal-400/15"
                  : "hover:bg-teal-50 dark:hover:bg-teal-400/10"
              } ${
                visibleOptions.length > 0 ? "border-t border-slate-200 dark:border-white/10" : ""
              }`}
            >
              <Plus className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">Use new topic &ldquo;{value.trim()}&rdquo;</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}

export default function QuizQuestionEditor({
  question,
  index,
  canDelete,
  onChange,
  onDelete,
  onPreview,
  topicSuggestions,
  titleOverride,
}: Props) {
  const isCodeMcq = question.type === "CODE_REVIEW" && Array.isArray(question.options);
  const [diagramBusy, setDiagramBusy] = useState(false);
  const [diagramError, setDiagramError] = useState("");

  async function handleGenerateDiagram() {
    if (!question.prompt.trim()) {
      setDiagramError("Enter the question text first before generating a diagram.");
      return;
    }
    setDiagramBusy(true);
    setDiagramError("");
    try {
      const response = await fetch("/api/tutor/question-banks/diagram", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: question.prompt,
          topic: question.topic,
          code: question.code,
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(typeof data.error === "string" ? data.error : "Could not generate diagram.");
      }
      onChange({
        ...question,
        diagramSvg: data.diagramSvg,
        diagramCaption: data.diagramCaption,
      });
    } catch (err) {
      setDiagramError(err instanceof Error ? err.message : "Could not generate diagram.");
    } finally {
      setDiagramBusy(false);
    }
  }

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
          <span className="text-sm font-black text-navy dark:text-white">{titleOverride ?? `Question ${index + 1}`}</span>
          <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${
            question.isActive && question.status !== "DRAFT"
              ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-400/20 dark:text-emerald-200"
              : "bg-amber-200 text-amber-900 dark:bg-amber-300/20 dark:text-amber-200"
          }`}>
            {question.isActive && question.status !== "DRAFT" ? "Published" : "Draft"}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {onPreview && (
            <button
              type="button"
              onClick={onPreview}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-white/10 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-white/5"
            >
              <Eye className="h-3.5 w-3.5" /> Preview question
            </button>
          )}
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
        <div className="text-xs font-bold text-slate-600 dark:text-slate-300">
          Topic
          <TopicCombobox
            value={question.topic ?? ""}
            suggestions={topicSuggestions}
            onChange={(nextTopic) => onChange({ ...question, topic: nextTopic })}
          />
        </div>
      </div>

      <label className="block text-xs font-bold text-slate-600 dark:text-slate-300">
        Question {question.type === "FILL_BLANK" && <span className="font-normal text-slate-400">(use ___ for each blank)</span>}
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
        (question.blanks?.length ?? 1) <= 1 ? (
          <div className="grid items-end gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-600 dark:text-slate-300">Expected blank answer</span>
                <button
                  type="button"
                  onClick={() => onChange({ ...question, blanks: [...(question.blanks ?? [""]), ""] })}
                  className="inline-flex items-center gap-1 text-xs font-bold text-teal-700 hover:underline dark:text-teal-300"
                >
                  <Plus className="h-3.5 w-3.5" /> Add blank
                </button>
              </div>
              <input
                required
                value={(question.blanks ?? [""])[0] ?? ""}
                onChange={(e) => onChange({ ...question, blanks: [e.target.value] })}
                placeholder="Blank 1 answer"
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white"
              />
            </div>
            <label className="block text-xs font-bold text-slate-600 dark:text-slate-300">
              Accepted keywords (comma-separated, optional)
              <input
                value={(question.acceptedKeywords ?? []).join(", ")}
                onChange={(e) => onChange({
                  ...question,
                  acceptedKeywords: e.target.value.split(",").map((s) => s.trim()).filter(Boolean),
                })}
                placeholder="e.g. const, var"
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-normal text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white"
              />
            </label>
          </div>
        ) : (
          <div className="space-y-3">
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
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white"
                    />
                    <button
                      type="button"
                      onClick={() => onChange({ ...question, blanks: (question.blanks ?? []).filter((_, i) => i !== bIdx) })}
                      className="rounded-lg p-1.5 text-red-600 hover:bg-red-50 dark:text-red-300"
                      aria-label="Remove blank"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
            <label className="block text-xs font-bold text-slate-600 dark:text-slate-300">
              Accepted keywords (comma-separated, optional)
              <input
                value={(question.acceptedKeywords ?? []).join(", ")}
                onChange={(e) => onChange({
                  ...question,
                  acceptedKeywords: e.target.value.split(",").map((s) => s.trim()).filter(Boolean),
                })}
                placeholder="e.g. const, var"
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-normal text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white"
              />
            </label>
          </div>
        )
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

      {/* Optional Diagram Panel */}
      <div className="space-y-2 border-t border-slate-200/80 pt-3 dark:border-white/10">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-bold text-slate-600 dark:text-slate-300">Diagram (optional)</span>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={diagramBusy}
              onClick={() => void handleGenerateDiagram()}
              className="inline-flex items-center gap-1 rounded-lg border border-teal-300 bg-white px-2.5 py-1 text-xs font-bold text-teal-800 hover:bg-teal-50 disabled:opacity-50 dark:border-teal-400/30 dark:bg-slate-900 dark:text-teal-200 dark:hover:bg-teal-400/10"
            >
              <Sparkles className="h-3.5 w-3.5" />
              {diagramBusy ? "Generating…" : question.diagramSvg ? "Regenerate diagram" : "Generate diagram"}
            </button>
            {question.diagramSvg && (
              <button
                type="button"
                onClick={() => onChange({ ...question, diagramSvg: undefined, diagramCaption: undefined })}
                className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2.5 py-1 text-xs font-bold text-red-700 hover:bg-red-50 dark:border-red-300/30 dark:text-red-300"
              >
                <Trash2 className="h-3.5 w-3.5" /> Remove diagram
              </button>
            )}
          </div>
        </div>
        {diagramError && (
          <p className="rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs font-semibold text-red-700 dark:border-red-300/20 dark:bg-red-950/40 dark:text-red-200">
            {diagramError}
          </p>
        )}
        {question.diagramSvg && (
          <div className="space-y-2">
            <QuestionDiagramBlock svg={question.diagramSvg} caption={question.diagramCaption} />
            <label className="block text-xs font-bold text-slate-600 dark:text-slate-300">
              Diagram caption
              <input
                maxLength={300}
                value={question.diagramCaption ?? ""}
                onChange={(e) => onChange({ ...question, diagramCaption: e.target.value })}
                placeholder="Short description / alt text for the diagram"
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-normal text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white"
              />
            </label>
          </div>
        )}
      </div>
    </div>
  );
}
