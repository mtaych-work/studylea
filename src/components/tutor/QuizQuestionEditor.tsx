"use client";

import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown, Code2, Eye, EyeOff, ImagePlus, Plus, Trash2 } from "lucide-react";
import { QUESTION_FORMATS, QUESTION_FORMAT_LABELS, type QuestionFormat, type QuizQuestion } from "@/lib/quiz-types";
import QuestionDiagramBlock from "@/components/QuestionDiagramBlock";
import QuestionImageBlock from "@/components/QuestionImageBlock";
import { compressImageFileToDataUrl, isValidImageUrl } from "@/lib/image-utils";

function AutoWrapOptionInput({
  value,
  onChange,
  placeholder,
  required,
  className,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  required?: boolean;
  className?: string;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const resize = () => {
      el.style.height = "auto";
      el.style.height = `${el.scrollHeight}px`;
    };
    resize();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(resize);
    observer.observe(el);
    return () => observer.disconnect();
  }, [value]);

  return (
    <textarea
      ref={ref}
      rows={1}
      required={required}
      value={value}
      onChange={(e) => {
        const target = e.currentTarget;
        target.style.height = "auto";
        target.style.height = `${target.scrollHeight}px`;
        onChange(e.target.value);
      }}
      placeholder={placeholder}
      className={
        className ??
        "w-full min-w-0 resize-none overflow-hidden whitespace-pre-wrap break-words bg-transparent text-sm leading-5 text-slate-900 outline-none dark:text-white"
      }
    />
  );
}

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
  selected?: boolean;
  onToggleSelect?: () => void;
  hideStatusBadge?: boolean;
};

export function TopicCombobox({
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
  selected,
  onToggleSelect,
  hideStatusBadge = false,
}: Props) {
  const isCodeMcq = question.type === "CODE_REVIEW" && Array.isArray(question.options);
  const [imageBusy, setImageBusy] = useState(false);
  const [imageError, setImageError] = useState("");
  const [showOptionalCode, setShowOptionalCode] = useState(Boolean(question.code?.trim()));
  const [showImagePanel, setShowImagePanel] = useState(Boolean(question.imageUrl));
  const [optionImageError, setOptionImageError] = useState("");

  async function handleQuestionImageFile(file: File | undefined) {
    if (!file) return;
    setImageBusy(true);
    setImageError("");
    try {
      const dataUrl = await compressImageFileToDataUrl(file);
      onChange({ ...question, imageUrl: dataUrl });
    } catch (err) {
      setImageError(err instanceof Error ? err.message : "Could not load image.");
    } finally {
      setImageBusy(false);
    }
  }

  async function handleOptionImageFile(oIndex: number, file: File | undefined) {
    if (!file || !question.options) return;
    setOptionImageError("");
    try {
      const dataUrl = await compressImageFileToDataUrl(file, 640);
      const nextImgs = Array.from(
        { length: question.options.length },
        (_, i) => question.optionImages?.[i] ?? null,
      );
      nextImgs[oIndex] = dataUrl;
      onChange({ ...question, optionImages: nextImgs });
    } catch (err) {
      setOptionImageError(err instanceof Error ? err.message : "Could not load option image.");
    }
  }

  function removeOptionImage(oIndex: number) {
    if (!question.options) return;
    const nextImgs = Array.from(
      { length: question.options.length },
      (_, i) => (i === oIndex ? null : question.optionImages?.[i] ?? null),
    );
    onChange({
      ...question,
      optionImages: nextImgs.some(Boolean) ? nextImgs : undefined,
    });
  }

  function addOption() {
    if (!question.options || question.options.length >= 6) return;
    const nextOptions = [...question.options, ""];
    const nextImages = question.optionImages
      ? [...question.optionImages, null]
      : undefined;
    onChange({
      ...question,
      options: nextOptions,
      ...(nextImages ? { optionImages: nextImages } : {}),
    });
  }

  function removeOption(oIndex: number) {
    if (!question.options || question.options.length <= 2) return;
    const nextOptions = question.options.filter((_, i) => i !== oIndex);
    const nextImages = question.optionImages
      ? question.optionImages.filter((_, i) => i !== oIndex)
      : undefined;
    const hasImages = nextImages?.some(Boolean);

    if (question.type === "MCQ_MULTI") {
      const remapped = (question.correctAnswers ?? [])
        .filter((idx) => idx !== oIndex)
        .map((idx) => (idx > oIndex ? idx - 1 : idx));
      onChange({
        ...question,
        options: nextOptions,
        correctAnswers: remapped.length > 0 ? remapped : [0],
        optionImages: hasImages ? nextImages : undefined,
      });
    } else {
      const currentCorrect = question.correctAnswer ?? 0;
      const nextCorrect =
        currentCorrect === oIndex
          ? 0
          : currentCorrect > oIndex
            ? currentCorrect - 1
            : currentCorrect;
      onChange({
        ...question,
        options: nextOptions,
        correctAnswer: Math.max(0, Math.min(nextCorrect, nextOptions.length - 1)),
        optionImages: hasImages ? nextImages : undefined,
      });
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
    <div className={`overflow-hidden rounded-2xl border shadow-sm transition ${
      selected
        ? "border-teal-500 bg-teal-50/40 ring-2 ring-teal-500/40 dark:border-teal-400/60 dark:bg-teal-950/20"
        : question.isActive
          ? "border-slate-300 bg-slate-50/70 dark:border-white/15 dark:bg-white/[0.03]"
          : "border-amber-300/70 bg-amber-50/40 opacity-90 dark:border-amber-300/25 dark:bg-amber-300/5"
    }`}>
      <div className={`flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3 ${
        selected
          ? "border-emerald-700/40 bg-gradient-to-r from-emerald-600 to-teal-600 text-white"
          : question.isActive
            ? "border-teal-800/40 bg-gradient-to-r from-teal-700 to-cyan-700 text-white dark:from-teal-600 dark:to-cyan-700"
            : "border-amber-700/40 bg-gradient-to-r from-amber-600 to-orange-600 text-white"
      }`}>
        <div className="flex flex-wrap items-center gap-2">
          {onToggleSelect && (
            <input
              type="checkbox"
              checked={Boolean(selected)}
              onChange={onToggleSelect}
              aria-label={`Select ${titleOverride ?? `Question ${index + 1}`} to copy or move`}
              title="Select question to copy or move"
              className="h-4 w-4 cursor-pointer rounded border-white/60 accent-white"
            />
          )}
          <span className="inline-flex items-center rounded-lg bg-white px-2.5 py-1 text-xs font-black tracking-wide text-slate-900 shadow-sm">
            {titleOverride ?? `Question ${index + 1}`}
          </span>
          <span className="rounded-full bg-white/20 px-2.5 py-0.5 text-[11px] font-bold text-white ring-1 ring-white/30">
            {QUESTION_FORMAT_LABELS[question.type]}
          </span>
          {question.topic && (
            <span className="rounded-full bg-slate-950/25 px-2.5 py-0.5 text-[11px] font-bold text-white ring-1 ring-white/25">
              {question.topic}
            </span>
          )}
          {!hideStatusBadge && (
            <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
              question.isActive && question.status !== "DRAFT"
                ? "bg-emerald-300 text-emerald-950"
                : "bg-amber-200 text-amber-950"
            }`}>
              {question.isActive && question.status !== "DRAFT" ? "Published" : "Draft"}
            </span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {onPreview && (
            <button
              type="button"
              onClick={onPreview}
              className="inline-flex items-center gap-1 rounded-lg bg-white/95 px-2.5 py-1 text-xs font-bold text-slate-800 shadow-sm hover:bg-white"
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
            className="inline-flex items-center gap-1 rounded-lg bg-white/20 px-2.5 py-1 text-xs font-bold text-white ring-1 ring-white/35 hover:bg-white/30"
          >
            {question.isActive ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
            {question.isActive ? "Disable" : "Publish"}
          </button>
          {canDelete && (
            <button type="button" onClick={onDelete} className="inline-flex items-center gap-1 rounded-lg bg-rose-600/90 px-2.5 py-1 text-xs font-bold text-white ring-1 ring-white/25 hover:bg-rose-600">
              <Trash2 className="h-3.5 w-3.5" /> Delete
            </button>
          )}
        </div>
      </div>

      <div className="space-y-3 p-4">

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
          rows={6}
          maxLength={2000}
          value={question.prompt}
          onChange={(e) => onChange({ ...question, prompt: e.target.value })}
          className="mt-1 min-h-[140px] w-full resize-y rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-normal text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white"
        />
      </label>

      {/* Quick toggles for optional Question Image and optional Code Segment (any format) */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setShowImagePanel((open) => !open)}
          className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-bold transition ${
            question.imageUrl || showImagePanel
              ? "border-teal-500 bg-teal-50 text-teal-800 dark:border-teal-400/40 dark:bg-teal-400/15 dark:text-teal-200"
              : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50 dark:border-white/15 dark:bg-slate-900 dark:text-slate-200"
          }`}
        >
          <ImagePlus className="h-3.5 w-3.5" />
          {question.imageUrl ? "Question image attached" : showImagePanel ? "Hide image panel" : "Add image"}
        </button>

        {question.type !== "CODE_REVIEW" && (
          <button
            type="button"
            onClick={() => {
              if (showOptionalCode && !question.code?.trim()) {
                setShowOptionalCode(false);
              } else {
                setShowOptionalCode(true);
              }
            }}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-bold transition ${
              question.code?.trim() || showOptionalCode
                ? "border-teal-500 bg-teal-50 text-teal-800 dark:border-teal-400/40 dark:bg-teal-400/15 dark:text-teal-200"
                : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50 dark:border-white/15 dark:bg-slate-900 dark:text-slate-200"
            }`}
          >
            <Code2 className="h-3.5 w-3.5" />
            {question.code?.trim() ? "Code snippet attached" : "Add code snippet"}
          </button>
        )}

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

      {question.diagramSvg && (
        <div className="space-y-2 rounded-2xl border border-slate-200 bg-slate-50/70 p-3 dark:border-white/10 dark:bg-white/[0.03]">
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

      {/* Optional Question Image Panel */}
      {(showImagePanel || question.imageUrl) && (
        <div className="space-y-2.5 rounded-2xl border border-slate-200 bg-slate-50/70 p-3 dark:border-white/10 dark:bg-white/[0.03]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold text-slate-700 dark:text-slate-200">Question image</span>
            <div className="flex flex-wrap items-center gap-2">
              <label className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-teal-300 bg-white px-2.5 py-1 text-xs font-bold text-teal-800 hover:bg-teal-50 dark:border-teal-400/30 dark:bg-slate-900 dark:text-teal-200">
                <ImagePlus className="h-3.5 w-3.5" />
                {imageBusy ? "Uploading…" : "Upload image"}
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    void handleQuestionImageFile(e.target.files?.[0]);
                    e.target.value = "";
                  }}
                />
              </label>
              {question.imageUrl && (
                <button
                  type="button"
                  onClick={() => {
                    onChange({ ...question, imageUrl: undefined, imageCaption: undefined });
                    setShowImagePanel(false);
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2.5 py-1 text-xs font-bold text-red-700 hover:bg-red-50 dark:border-red-300/30 dark:text-red-300"
                >
                  <Trash2 className="h-3.5 w-3.5" /> Remove
                </button>
              )}
            </div>
          </div>

          <input
            type="text"
            value={question.imageUrl?.startsWith("data:") ? "" : question.imageUrl ?? ""}
            onChange={(e) => {
              const val = e.target.value.trim();
              if (!val) {
                onChange({ ...question, imageUrl: undefined, imageCaption: undefined });
              } else if (isValidImageUrl(val)) {
                setImageError("");
                onChange({ ...question, imageUrl: val });
              } else {
                onChange({ ...question, imageUrl: val });
                setImageError("Paste a valid http(s):// image URL or use Upload image.");
              }
            }}
            placeholder={question.imageUrl?.startsWith("data:") ? "Uploaded image stored (paste URL to replace)" : "Or paste an image URL (https://...)"}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-normal text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white"
          />

          {imageError && (
            <p className="rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs font-semibold text-red-700 dark:border-red-300/20 dark:bg-red-950/40 dark:text-red-200">
              {imageError}
            </p>
          )}

          {question.imageUrl && isValidImageUrl(question.imageUrl) && (
            <div className="space-y-2">
              <QuestionImageBlock src={question.imageUrl} caption={question.imageCaption} />
              <input
                maxLength={300}
                value={question.imageCaption ?? ""}
                onChange={(e) => onChange({ ...question, imageCaption: e.target.value })}
                placeholder="Optional image caption / alt text"
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-normal text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white"
              />
            </div>
          )}
        </div>
      )}

      {/* Optional Code Segment Panel for non-CODE_REVIEW questions */}
      {question.type !== "CODE_REVIEW" && (showOptionalCode || question.code?.trim()) && (
        <div className="space-y-2 rounded-2xl border border-slate-200 bg-slate-50/70 p-3 dark:border-white/10 dark:bg-white/[0.03]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="text-xs font-bold text-slate-700 dark:text-slate-200">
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
                onChange({ ...question, code: undefined, language: undefined });
                setShowOptionalCode(false);
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2.5 py-1 text-xs font-bold text-red-700 hover:bg-red-50 dark:border-red-300/30 dark:text-red-300"
            >
              <Trash2 className="h-3.5 w-3.5" /> Remove code
            </button>
          </div>
          <textarea
            rows={10}
            value={question.code ?? ""}
            onChange={(e) => onChange({ ...question, code: e.target.value })}
            placeholder="Paste code to show inside a formatted code panel..."
            className="min-h-[220px] w-full resize-y rounded-xl border border-slate-300 bg-slate-900 px-3 py-2 font-mono text-xs text-slate-100 dark:border-white/10"
          />
        </div>
      )}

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
            rows={10}
            value={question.code ?? ""}
            onChange={(e) => onChange({ ...question, code: e.target.value })}
            placeholder="Paste code to review or trace..."
            className="min-h-[220px] w-full resize-y rounded-xl border border-slate-300 bg-slate-900 px-3 py-2 font-mono text-xs text-slate-100 dark:border-white/10"
          />
        </div>
      )}

      {(question.type === "MCQ_SINGLE" || isCodeMcq) && question.options && (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-bold text-slate-600 dark:text-slate-300">
              Options (select the single correct answer; 2–6 options)
            </p>
            {question.options.length < 6 && (
              <button
                type="button"
                onClick={addOption}
                className="inline-flex items-center gap-1 text-xs font-bold text-teal-700 hover:underline dark:text-teal-300"
              >
                <Plus className="h-3.5 w-3.5" /> Add option
              </button>
            )}
          </div>
          {optionImageError && (
            <p className="rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs font-semibold text-red-700 dark:border-red-300/20 dark:bg-red-950/40 dark:text-red-200">
              {optionImageError}
            </p>
          )}
          <div className="grid gap-2 sm:grid-cols-2">
            {question.options.map((option, oIndex) => {
              const optImg = question.optionImages?.[oIndex] ?? null;
              return (
                <div key={oIndex} className="rounded-xl border border-slate-200 bg-white px-2.5 py-2 dark:border-white/10 dark:bg-slate-900">
                  <div className="flex items-start gap-2">
                    <input
                      type="radio"
                      name={`correct-${question.id}`}
                      checked={question.correctAnswer === oIndex}
                      onChange={() => onChange({ ...question, correctAnswer: oIndex })}
                      className="mt-1 shrink-0 accent-teal-700"
                    />
                    <AutoWrapOptionInput
                      required
                      value={option}
                      onChange={(val) => {
                        const next = [...question.options!];
                        next[oIndex] = val;
                        onChange({ ...question, options: next });
                      }}
                      placeholder={`Option ${oIndex + 1}`}
                    />
                    <label
                      title={optImg ? "Replace option image" : "Attach image to option"}
                      className="inline-flex shrink-0 cursor-pointer items-center rounded-lg p-0.5 text-slate-500 hover:bg-slate-100 hover:text-teal-700 dark:text-slate-400 dark:hover:bg-white/10 dark:hover:text-teal-300"
                    >
                      <ImagePlus className="h-4 w-4" />
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          void handleOptionImageFile(oIndex, e.target.files?.[0]);
                          e.target.value = "";
                        }}
                      />
                    </label>
                    {(question.options?.length ?? 0) > 2 && (
                      <button
                        type="button"
                        onClick={() => removeOption(oIndex)}
                        title={`Delete Option ${oIndex + 1}`}
                        aria-label={`Delete Option ${oIndex + 1}`}
                        className="shrink-0 rounded-lg p-1 text-red-600 hover:bg-red-50 dark:text-red-300 dark:hover:bg-red-400/10"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                  {optImg && (
                    <div className="relative mt-1 inline-block max-w-full">
                      <QuestionImageBlock src={optImg} compact caption={option || `Option ${oIndex + 1}`} />
                      <button
                        type="button"
                        onClick={() => removeOptionImage(oIndex)}
                        className="mt-1 text-[11px] font-bold text-red-600 hover:underline dark:text-red-300"
                      >
                        Remove image
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {question.type === "MCQ_MULTI" && question.options && (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-bold text-slate-600 dark:text-slate-300">
              Options (check all correct answers; 2–6 options)
            </p>
            {question.options.length < 6 && (
              <button
                type="button"
                onClick={addOption}
                className="inline-flex items-center gap-1 text-xs font-bold text-teal-700 hover:underline dark:text-teal-300"
              >
                <Plus className="h-3.5 w-3.5" /> Add option
              </button>
            )}
          </div>
          {optionImageError && (
            <p className="rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs font-semibold text-red-700 dark:border-red-300/20 dark:bg-red-950/40 dark:text-red-200">
              {optionImageError}
            </p>
          )}
          <div className="grid gap-2 sm:grid-cols-2">
            {question.options.map((option, oIndex) => {
              const checked = (question.correctAnswers ?? []).includes(oIndex);
              const optImg = question.optionImages?.[oIndex] ?? null;
              return (
                <div key={oIndex} className="rounded-xl border border-slate-200 bg-white px-2.5 py-2 dark:border-white/10 dark:bg-slate-900">
                  <div className="flex items-start gap-2">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => {
                        const current = question.correctAnswers ?? [];
                        const next = checked ? current.filter((i) => i !== oIndex) : [...current, oIndex].sort((a, b) => a - b);
                        onChange({ ...question, correctAnswers: next });
                      }}
                      className="mt-1 shrink-0 rounded accent-teal-700"
                    />
                    <AutoWrapOptionInput
                      required
                      value={option}
                      onChange={(val) => {
                        const next = [...question.options!];
                        next[oIndex] = val;
                        onChange({ ...question, options: next });
                      }}
                      placeholder={`Option ${oIndex + 1}`}
                    />
                    <label
                      title={optImg ? "Replace option image" : "Attach image to option"}
                      className="inline-flex shrink-0 cursor-pointer items-center rounded-lg p-0.5 text-slate-500 hover:bg-slate-100 hover:text-teal-700 dark:text-slate-400 dark:hover:bg-white/10 dark:hover:text-teal-300"
                    >
                      <ImagePlus className="h-4 w-4" />
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          void handleOptionImageFile(oIndex, e.target.files?.[0]);
                          e.target.value = "";
                        }}
                      />
                    </label>
                    {(question.options?.length ?? 0) > 2 && (
                      <button
                        type="button"
                        onClick={() => removeOption(oIndex)}
                        title={`Delete Option ${oIndex + 1}`}
                        aria-label={`Delete Option ${oIndex + 1}`}
                        className="shrink-0 rounded-lg p-1 text-red-600 hover:bg-red-50 dark:text-red-300 dark:hover:bg-red-400/10"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                  {optImg && (
                    <div className="relative mt-1 inline-block max-w-full">
                      <QuestionImageBlock src={optImg} compact caption={option || `Option ${oIndex + 1}`} />
                      <button
                        type="button"
                        onClick={() => removeOptionImage(oIndex)}
                        className="mt-1 text-[11px] font-bold text-red-600 hover:underline dark:text-red-300"
                      >
                        Remove image
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {question.type === "FILL_BLANK" && (() => {
        const blanksList = question.blanks && question.blanks.length > 0 ? question.blanks : [""];
        const altsList = question.acceptedKeywords ?? [];
        const getAltText = (bIdx: number) => {
          if (blanksList.length === 1) return altsList.join(", ");
          return altsList[bIdx] ?? "";
        };
        const setAltText = (bIdx: number, raw: string) => {
          if (blanksList.length === 1) {
            const parsed = raw.split(",").map((s) => s.trim()).filter(Boolean);
            onChange({ ...question, acceptedKeywords: parsed.length > 0 ? parsed : undefined });
            return;
          }
          const nextAlts = Array.from({ length: blanksList.length }, (_, i) =>
            i === bIdx ? raw : altsList[i] ?? "",
          );
          onChange({
            ...question,
            acceptedKeywords: nextAlts.some((s) => s.trim().length > 0) ? nextAlts : undefined,
          });
        };
        const addBlank = () => {
          const nextBlanks = [...blanksList, ""];
          const nextAlts =
            blanksList.length === 1 && altsList.length > 0
              ? [altsList.join(", "), ""]
              : altsList.length > 0
                ? [...Array.from({ length: blanksList.length }, (_, i) => altsList[i] ?? ""), ""]
                : undefined;
          onChange({ ...question, blanks: nextBlanks, ...(nextAlts ? { acceptedKeywords: nextAlts } : {}) });
        };
        const removeBlank = (bIdx: number) => {
          const nextBlanks = blanksList.filter((_, i) => i !== bIdx);
          const nextAlts = altsList.length > 0
            ? Array.from({ length: blanksList.length }, (_, i) => altsList[i] ?? "").filter((_, i) => i !== bIdx)
            : [];
          onChange({
            ...question,
            blanks: nextBlanks,
            acceptedKeywords: nextAlts.some((s) => s.trim().length > 0) ? nextAlts : undefined,
          });
        };

        return (
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-bold text-slate-600 dark:text-slate-300">
                Expected blank answers &amp; accepted alternatives (in order)
              </p>
              <button
                type="button"
                onClick={addBlank}
                className="inline-flex items-center gap-1 text-xs font-bold text-teal-700 hover:underline dark:text-teal-300"
              >
                <Plus className="h-3.5 w-3.5" /> Add blank
              </button>
            </div>
            <div className="space-y-2.5">
              {blanksList.map((blank, bIdx) => (
                <div
                  key={bIdx}
                  className="grid grid-cols-1 items-end gap-2.5 rounded-xl border border-slate-200/80 bg-slate-50/50 p-2.5 dark:border-white/10 dark:bg-white/[0.02] sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] sm:rounded-none sm:border-0 sm:bg-transparent sm:p-0 dark:sm:bg-transparent"
                >
                  <label className="block text-xs font-bold text-slate-600 dark:text-slate-300">
                    {blanksList.length === 1 ? "Expected blank answer" : `Blank ${bIdx + 1} expected answer`}
                    <input
                      required
                      value={blank}
                      onChange={(e) => {
                        const next = [...blanksList];
                        next[bIdx] = e.target.value;
                        onChange({ ...question, blanks: next });
                      }}
                      placeholder={`Blank ${bIdx + 1} answer`}
                      className="mt-1 w-full min-w-0 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-normal text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white"
                    />
                  </label>
                  <label className="block text-xs font-bold text-slate-600 dark:text-slate-300">
                    Accepted alternatives (comma-separated, optional)
                    <input
                      value={getAltText(bIdx)}
                      onChange={(e) => setAltText(bIdx, e.target.value)}
                      placeholder="e.g. const, var"
                      className="mt-1 w-full min-w-0 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-normal text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white"
                    />
                  </label>
                  {blanksList.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeBlank(bIdx)}
                      className="justify-self-end rounded-lg p-2 text-red-600 hover:bg-red-50 dark:text-red-300 sm:mb-0.5"
                      aria-label={`Remove Blank ${bIdx + 1}`}
                      title={`Remove Blank ${bIdx + 1}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        );
      })()}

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
          <div className="space-y-2.5">
            {(question.pairs ?? []).map((pair, pIdx) => (
              <div
                key={pIdx}
                className="grid grid-cols-1 items-stretch gap-2 rounded-xl border border-slate-200/80 bg-slate-50/50 p-2.5 dark:border-white/10 dark:bg-white/[0.02] sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] sm:rounded-none sm:border-0 sm:bg-transparent sm:p-0 dark:sm:bg-transparent"
              >
                <div className="flex min-w-0 items-start rounded-xl border border-slate-300 bg-white px-3 py-1.5 dark:border-white/10 dark:bg-slate-900">
                  <AutoWrapOptionInput
                    required
                    value={pair.left}
                    onChange={(val) => {
                      const next = [...(question.pairs ?? [])];
                      next[pIdx] = { ...next[pIdx], left: val };
                      onChange({ ...question, pairs: next });
                    }}
                    placeholder={`Left ${pIdx + 1}`}
                  />
                </div>
                <div className="flex min-w-0 items-stretch gap-2 sm:contents">
                  <div className="flex min-w-0 flex-1 items-start rounded-xl border border-slate-300 bg-white px-3 py-1.5 dark:border-white/10 dark:bg-slate-900">
                    <AutoWrapOptionInput
                      required
                      value={pair.right}
                      onChange={(val) => {
                        const next = [...(question.pairs ?? [])];
                        next[pIdx] = { ...next[pIdx], right: val };
                        onChange({ ...question, pairs: next });
                      }}
                      placeholder={`Right ${pIdx + 1}`}
                    />
                  </div>
                  {(question.pairs?.length ?? 0) > 2 && (
                    <button
                      type="button"
                      onClick={() => onChange({ ...question, pairs: (question.pairs ?? []).filter((_, i) => i !== pIdx) })}
                      className="shrink-0 self-center rounded-lg p-1.5 text-red-600 hover:bg-red-50 dark:text-red-300"
                      aria-label="Remove pair"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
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
    </div>
  );
}
