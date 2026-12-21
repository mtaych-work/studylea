"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertTriangle, ArrowLeft, Check, CheckCircle2, Loader2, Paperclip, Pencil, Play, Sparkles, Trash2, X, XCircle } from "lucide-react";
import ThemeToggle from "@/components/ThemeToggle";
import QuizQuestionEditor, { TopicCombobox } from "@/components/tutor/QuizQuestionEditor";
import DuplicateQuestionModal from "@/components/tutor/DuplicateQuestionModal";
import QuestionPromptText from "@/components/QuestionPromptText";
import { findSimilarQuestion } from "@/lib/question-similarity";
import {
  QUESTION_FORMATS,
  QUESTION_FORMAT_LABELS,
  type QuestionFormat,
  type QuizQuestion,
} from "@/lib/quiz-types";

type LessonOption = { id: string; title: string; category?: { name: string } | null };
type BankOption = { id: string; name: string; moduleCode: string; topics?: string[] };

type ProviderOption = {
  source?: "private" | "system";
  provider: string;
  label: string;
  models: string[];
};

type DuplicateAction = "add" | "overwrite" | "skip";

type ProgressStep = {
  title: string;
  detail: string;
  percent: number;
};

type InterruptedDraftInfo = {
  id: string;
  generatedCount: number;
  targetCount: number;
  lastError?: string | null;
  moduleCode?: string;
  bankName?: string;
  topic?: string;
};
type ReviewItem = {
  question: QuizQuestion;
  existingId?: string;
  existingPrompt?: string;
  duplicateAction: DuplicateAction;
  decision: "pending" | "saved" | "rejected";
  isEditing: boolean;
  saving?: boolean;
};

type Props = {
  initialBankId?: string;
  banks: BankOption[];
  moduleCodes: string[];
  lessons: LessonOption[];
};

export default function AIGenerateBankPage({
  initialBankId = "",
  banks,
  moduleCodes,
  lessons,
}: Props) {
  const router = useRouter();
  // Review & live progress state
  const [reviewItems, setReviewItems] = useState<ReviewItem[]>([]);
  const [savedTotal, setSavedTotal] = useState(0);
  const [activeDraftId, setActiveDraftId] = useState<string | null>(null);
  const [interruptedInfo, setInterruptedInfo] = useState<InterruptedDraftInfo | null>(null);
  const [moduleCode, setModuleCode] = useState(() => {
    const matched = banks.find((b) => b.id === initialBankId);
    return matched?.moduleCode || moduleCodes[0] || "";
  });
  const [bankName, setBankName] = useState("");
  const [topic, setTopic] = useState("General");
  const [prompt, setPrompt] = useState("");
  const [questionCount, setQuestionCount] = useState(5);
  const [allFormats, setAllFormats] = useState(true);
  const [formats, setFormats] = useState<QuestionFormat[]>([]);
  const [includeDiagrams, setIncludeDiagrams] = useState(false);
  const [selectedLessonIds, setSelectedLessonIds] = useState<string[]>([]);
  const [attachedFiles, setAttachedFiles] = useState<File[]>([]);

  // Assigned LLM state & inline switcher
  const [assignedLLM, setAssignedLLM] = useState<{
    source?: "private" | "system";
    provider: string;
    providerLabel: string;
    model: string;
  } | null>(null);
  const [canGenerate, setCanGenerate] = useState(true);
  const [privateProviders, setPrivateProviders] = useState<ProviderOption[]>([]);
  const [systemProviders, setSystemProviders] = useState<ProviderOption[]>([]);
  const [availableProviders, setAvailableProviders] = useState<ProviderOption[]>([]);
  const [changingModel, setChangingModel] = useState(false);
  const [draftSource, setDraftSource] = useState<"private" | "system">("private");
  const [draftProvider, setDraftProvider] = useState("");
  const [draftModel, setDraftModel] = useState("");
  const [savingModel, setSavingModel] = useState(false);

  const [targetBankId, setTargetBankId] = useState(initialBankId);
  const [bankOptions, setBankOptions] = useState<BankOption[]>(banks);
  const [usedLLM, setUsedLLM] = useState(true);
  const [busy, setBusy] = useState(false);
  const [progressPercent, setProgressPercent] = useState(0);
  const [progressTitle, setProgressTitle] = useState("");
  const [progressSteps, setProgressSteps] = useState<ProgressStep[]>([]);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [duplicateConflict, setDuplicateConflict] = useState<{
    itemId: string;
    newQuestion: QuizQuestion;
    existingQuestion: QuizQuestion;
    matchType: "exact" | "similar";
    score: number;
    pendingQueue?: {
      itemId: string;
      newQuestion: QuizQuestion;
      existingQuestion: QuizQuestion;
      matchType: "exact" | "similar";
      score: number;
    }[];
  } | null>(null);
  const [conflictBusy, setConflictBusy] = useState(false);

  useEffect(() => {
    fetch("/api/tutor/llm", { cache: "no-store" })
      .then((res) => res.json())
      .then((data) => {
        if (typeof data.canGenerate === "boolean") {
          setCanGenerate(data.canGenerate);
        }
        if (Array.isArray(data.privateProviders)) {
          setPrivateProviders(data.privateProviders);
        }
        if (Array.isArray(data.systemProviders)) {
          setSystemProviders(data.systemProviders);
        }
        if (data.assigned) {
          setAssignedLLM(data.assigned);
          setDraftSource(data.assigned.source === "system" ? "system" : "private");
          setDraftProvider(data.assigned.provider);
          setDraftModel(data.assigned.model);
        }
        if (Array.isArray(data.availableProviders)) {
          setAvailableProviders(data.availableProviders);
        }
      })
      .catch(() => { /* Keep page usable if LLM metadata endpoint is temporarily unavailable */ });

    fetch("/api/tutor/question-banks/drafts", { cache: "no-store" })
      .then((res) => res.json())
      .then((data) => {
        if (!Array.isArray(data.drafts) || data.drafts.length === 0) return;
        const d = data.drafts[0] as {
          id: string;
          questionBankId?: string | null;
          moduleCode?: string;
          bankName?: string;
          topic?: string;
          prompt?: string;
          formats?: QuestionFormat[];
          targetCount?: number;
          generatedCount?: number;
          status?: string;
          lastError?: string | null;
          reviewQuestions?: QuizQuestion[];
          duplicateMatches?: Record<string, { existingId: string; existingPrompt: string }>;
        };
        setActiveDraftId(d.id);
        if (d.questionBankId) setTargetBankId(d.questionBankId);
        if (d.moduleCode) setModuleCode(d.moduleCode);
        if (d.bankName) setBankName(d.bankName);
        if (d.topic) setTopic(d.topic);
        if (d.prompt) setPrompt(d.prompt);
        if (typeof d.targetCount === "number" && d.targetCount > 0) setQuestionCount(d.targetCount);
        if (Array.isArray(d.formats) && d.formats.length > 0) {
          if (d.formats.length >= QUESTION_FORMATS.length) {
            setAllFormats(true);
            setFormats([]);
          } else {
            setAllFormats(false);
            setFormats(d.formats);
          }
        }

        const dupMap = d.duplicateMatches || {};
        const restored: ReviewItem[] = (d.reviewQuestions || []).map((q) => {
          const dup = dupMap[q.id];
          return {
            question: q,
            existingId: dup?.existingId,
            existingPrompt: dup?.existingPrompt,
            duplicateAction: dup ? "overwrite" : "add",
            decision: "pending",
            isEditing: false,
          };
        });
        if (restored.length > 0) {
          setReviewItems(restored);
        }
        if (d.status === "IN_PROGRESS" && (d.generatedCount ?? 0) < (d.targetCount ?? 0)) {
          setInterruptedInfo({
            id: d.id,
            generatedCount: d.generatedCount ?? 0,
            targetCount: d.targetCount ?? 0,
            lastError: d.lastError,
            moduleCode: d.moduleCode,
            bankName: d.bankName,
            topic: d.topic,
          });
        }
      })
      .catch(() => { /* Keep page usable if drafts endpoint is temporarily unavailable */ });
  }, []);

  useEffect(() => {
    if (!busy) return;
    setElapsedSeconds(0);
    const timer = setInterval(() => {
      setElapsedSeconds((s) => s + 1);
      // Smoothly advance bar during the LLM wait (45% -> 82%) so movement stays visible
      setProgressPercent((p) => (p >= 45 && p < 82 ? p + 1 : p));
    }, 1000);
    return () => clearInterval(timer);
  }, [busy]);

  function handleSelectTargetBank(nextId: string) {
    setTargetBankId(nextId);
    const matched = banks.find((b) => b.id === nextId);
    if (matched) setModuleCode(matched.moduleCode);
  }

  function selectAllFormats() {
    setAllFormats(true);
    setFormats([]);
  }

  function toggleFormat(fmt: QuestionFormat) {
    if (allFormats) {
      setAllFormats(false);
      setFormats([fmt]);
      return;
    }
    setFormats((curr) => {
      const next = curr.includes(fmt) ? curr.filter((item) => item !== fmt) : [...curr, fmt];
      if (next.length === 0 || next.length === QUESTION_FORMATS.length) {
        setAllFormats(true);
        return [];
      }
      return next;
    });
  }

  async function handleProviderChange(compositeKey: string) {
    const [nextSourceRaw, nextProvider] = compositeKey.includes(":")
      ? compositeKey.split(":")
      : ["private", compositeKey];
    const nextSource: "private" | "system" = nextSourceRaw === "system" ? "system" : "private";
    setDraftSource(nextSource);
    setDraftProvider(nextProvider);

    const list = nextSource === "system" ? systemProviders : privateProviders;
    const existingModels =
      list.find((p) => p.provider === nextProvider)?.models ??
      availableProviders.find((p) => p.provider === nextProvider)?.models ??
      [];
    setDraftModel(existingModels[0] ?? "");
    try {
      const res = await fetch(
        `/api/tutor/llm?source=${encodeURIComponent(nextSource)}&provider=${encodeURIComponent(nextProvider)}`,
        { cache: "no-store" },
      );
      const data = await res.json();
      if (res.ok && Array.isArray(data.models) && data.models.length > 0) {
        const updateList = (curr: ProviderOption[]) =>
          curr.map((p) => (p.provider === nextProvider ? { ...p, models: data.models } : p));
        if (nextSource === "system") setSystemProviders(updateList);
        else setPrivateProviders(updateList);
        setAvailableProviders((curr) =>
          curr.map((p) =>
            p.provider === nextProvider && (!p.source || p.source === nextSource)
              ? { ...p, models: data.models }
              : p,
          ),
        );
        setDraftModel((curr) => (data.models.includes(curr) ? curr : data.models[0]));
      }
    } catch { /* keep fallback models */ }
  }

  async function saveModelChange() {
    if (!draftProvider || !draftModel.trim()) return;
    setSavingModel(true);
    setError("");
    try {
      const response = await fetch("/api/tutor/llm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          source: draftSource,
          provider: draftProvider,
          model: draftModel.trim(),
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not switch LLM model.");
      setAssignedLLM(data.assigned);
      setCanGenerate(true);
      setChangingModel(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not switch LLM model.");
    } finally {
      setSavingModel(false);
    }
  }

  function mapQuestionsToReviewItems(
    questions: QuizQuestion[],
    dupMap: Record<string, { existingId: string; existingPrompt: string }>,
  ): ReviewItem[] {
    return questions.map((q) => {
      const dup = dupMap[q.id];
      return {
        question: q,
        existingId: dup?.existingId,
        existingPrompt: dup?.existingPrompt,
        duplicateAction: dup ? "overwrite" : "add",
        decision: "pending",
        isEditing: false,
      };
    });
  }

  async function syncDraftQueue(nextItems: ReviewItem[], overrideBankId?: string) {
    if (!activeDraftId) return;
    try {
      await fetch(`/api/tutor/question-banks/drafts/${activeDraftId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          reviewItems: nextItems.map((entry) => entry.question),
          ...(overrideBankId ?? targetBankId ? { questionBankId: overrideBankId ?? targetBankId } : {}),
        }),
      });
      if (nextItems.length === 0 && !interruptedInfo) {
        setActiveDraftId(null);
      }
    } catch {
      // Keep UI responsive even if background sync fails
    }
  }

  async function discardActiveDraft() {
    if (activeDraftId) {
      fetch(`/api/tutor/question-banks/drafts/${activeDraftId}`, { method: "DELETE" }).catch(() => {});
    }
    setActiveDraftId(null);
    setInterruptedInfo(null);
    setReviewItems([]);
    setNotice("Cleared review queue and discarded saved draft.");
  }

  async function runStreamGeneration(fetchInit: RequestInit, { append }: { append: boolean }) {
    const response = await fetch("/api/tutor/question-banks/generate", fetchInit);

    if (!response.body) {
      const data = await response.json();
      throw new Error(data.error || "Could not generate questions.");
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    type StreamResult = {
      draftId?: string;
      generatedQuestions?: QuizQuestion[];
      duplicateMatches?: Record<string, { existingId: string; existingPrompt: string }>;
      usedLLM?: boolean;
    };
    let finalData: StreamResult | null = null;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";

      for (const line of lines) {
        if (!line.trim()) continue;
        const evt = JSON.parse(line) as {
          type: "draft" | "batch" | "progress" | "result" | "error";
          draftId?: string;
          questions?: QuizQuestion[];
          duplicateMatches?: Record<string, { existingId: string; existingPrompt: string }>;
          percent?: number;
          title?: string;
          detail?: string;
          data?: StreamResult;
          error?: string;
          generatedCount?: number;
          targetCount?: number;
        };

        if (evt.type === "draft" && evt.draftId) {
          setActiveDraftId(evt.draftId);
        } else if (evt.type === "batch" && Array.isArray(evt.questions)) {
          const batchItems = mapQuestionsToReviewItems(evt.questions, evt.duplicateMatches || {});
          setReviewItems((curr) => {
            const existingIds = new Set(curr.map((c) => c.question.id));
            return [...curr, ...batchItems.filter((b) => !existingIds.has(b.question.id))];
          });
        } else if (evt.type === "progress") {
          const pct = evt.percent ?? 0;
          setProgressPercent((curr) => Math.max(curr, pct));
          if (evt.title) setProgressTitle(evt.title);
          if (evt.title && evt.detail) {
            setProgressSteps((curr) => [
              ...curr,
              { title: evt.title!, detail: evt.detail!, percent: pct },
            ]);
          }
        } else if (evt.type === "error") {
          if (evt.draftId) {
            setActiveDraftId(evt.draftId);
            if ((evt.generatedCount ?? 0) < (evt.targetCount ?? questionCount)) {
              setInterruptedInfo({
                id: evt.draftId,
                generatedCount: evt.generatedCount ?? 0,
                targetCount: evt.targetCount ?? questionCount,
                lastError: evt.error,
              });
            }
          }
          throw new Error(evt.error || "Could not generate questions.");
        } else if (evt.type === "result") {
          finalData = evt.data ?? null;
        }
      }
    }

    const result = finalData as StreamResult | null;
    if (!result || !result.generatedQuestions) {
      throw new Error("Could not generate questions.");
    }

    if (result.draftId) setActiveDraftId(result.draftId);
    setInterruptedInfo(null);
    const dupMap = (result.duplicateMatches || {}) as Record<string, { existingId: string; existingPrompt: string }>;
    setReviewItems(mapQuestionsToReviewItems(result.generatedQuestions, dupMap));
    if (!append) setSavedTotal(0);
    setUsedLLM(Boolean(result.usedLLM));
  }

  async function handleGenerate(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    setInterruptedInfo(null);
    setReviewItems([]);
    setProgressPercent(5);
    setProgressTitle("Starting generation…");
    setProgressSteps([{ title: "Preparing request", detail: "Sending prompt and source materials…", percent: 5 }]);

    try {
      const formData = new FormData();
      if (targetBankId) formData.append("questionBankId", targetBankId);
      formData.append("moduleCode", moduleCode);
      formData.append("name", bankName);
      formData.append("topic", topic);
      formData.append("instructions", prompt);
      formData.append("questionCount", String(Math.max(1, Math.min(30, questionCount || 5))));
      const effectiveFormats = allFormats || formats.length === 0 ? QUESTION_FORMATS : formats;
      formData.append("formats", JSON.stringify(effectiveFormats));
      formData.append("includeDiagrams", String(includeDiagrams));
      formData.append("lessonIds", JSON.stringify(selectedLessonIds));
      formData.append("previewOnly", "true");
      formData.append("stream", "true");
      for (const file of attachedFiles) {
        formData.append("files", file);
      }

      await runStreamGeneration({ method: "POST", body: formData }, { append: false });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not generate questions.");
    } finally {
      setBusy(false);
    }
  }

  async function handleResume(draftId: string) {
    setBusy(true);
    setError("");
    setNotice("");
    setProgressPercent(5);
    setProgressTitle("Resuming generation…");
    setProgressSteps([{ title: "Resuming draft", detail: "Continuing from saved progress…", percent: 5 }]);

    try {
      await runStreamGeneration(
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            resumeDraftId: draftId,
            previewOnly: true,
            stream: true,
          }),
        },
        { append: true },
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not resume generation.");
    } finally {
      setBusy(false);
    }
  }

  async function fetchTargetBankQuestions(bankId: string): Promise<QuizQuestion[]> {
    if (!bankId) return [];
    try {
      const res = await fetch(`/api/tutor/question-banks/${bankId}`, { cache: "no-store" });
      if (!res.ok) return [];
      const data = await res.json();
      return Array.isArray(data.questionBank?.questions) ? data.questionBank.questions : [];
    } catch {
      return [];
    }
  }

  async function commitApproveOne(item: ReviewItem, duplicateAction: DuplicateAction, existingId?: string) {
    const itemId = item.question.id;
    setReviewItems((curr) =>
      curr.map((entry) => (entry.question.id === itemId ? { ...entry, saving: true } : entry)),
    );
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
          items: [
            {
              question: item.question,
              duplicateAction: existingId ? duplicateAction : "add",
              existingId,
            },
          ],
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not add question to bank.");

      if (data.questionBank && !targetBankId) {
        setTargetBankId(data.questionBank.id);
        setBankOptions((curr) =>
          curr.some((b) => b.id === data.questionBank.id)
            ? curr
            : [...curr, { id: data.questionBank.id, name: data.questionBank.name, moduleCode: data.questionBank.moduleCode }],
        );
      }

      setReviewItems((curr) => {
        const remaining = curr.filter((entry) => entry.question.id !== itemId);
        void syncDraftQueue(remaining, data.questionBank?.id);
        return remaining;
      });
      setSavedTotal((c) => c + 1);
      setNotice(
        data.overwritten
          ? "Replaced existing question in question bank and removed from review queue."
          : "Question added to question bank and removed from review queue.",
      );
    } catch (err) {
      setReviewItems((curr) =>
        curr.map((entry) => (entry.question.id === itemId ? { ...entry, saving: false } : entry)),
      );
      setError(err instanceof Error ? err.message : "Could not add question to bank.");
    }
  }

  async function approveOne(itemId: string) {
    const item = reviewItems.find((entry) => entry.question.id === itemId);
    if (!item || item.saving) return;

    if (targetBankId) {
      const bankQuestions = await fetchTargetBankQuestions(targetBankId);
      const match = findSimilarQuestion(item.question, bankQuestions);
      if (match) {
        setDuplicateConflict({
          itemId,
          newQuestion: item.question,
          existingQuestion: match.question,
          matchType: match.matchType,
          score: match.score,
        });
        return;
      }
    }

    await commitApproveOne(item, item.existingId ? item.duplicateAction : "add", item.existingId);
  }

  async function approveAllPending() {
    const pendingItems = reviewItems.filter((item) => item.decision === "pending");
    if (pendingItems.length === 0) return;

    setBusy(true);
    setError("");
    try {
      const bankQuestions = targetBankId ? await fetchTargetBankQuestions(targetBankId) : [];
      const nonConflicts: ReviewItem[] = [];
      const conflicts: {
        itemId: string;
        newQuestion: QuizQuestion;
        existingQuestion: QuizQuestion;
        matchType: "exact" | "similar";
        score: number;
      }[] = [];

      for (const item of pendingItems) {
        const match = bankQuestions.length > 0 ? findSimilarQuestion(item.question, bankQuestions) : null;
        if (match) {
          conflicts.push({
            itemId: item.question.id,
            newQuestion: item.question,
            existingQuestion: match.question,
            matchType: match.matchType,
            score: match.score,
          });
        } else {
          nonConflicts.push(item);
        }
      }

      if (nonConflicts.length > 0) {
        const response = await fetch("/api/tutor/question-banks/generate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "approve",
            ...(targetBankId ? { questionBankId: targetBankId } : {}),
            moduleCode,
            name: bankName,
            items: nonConflicts.map((item) => ({
              question: item.question,
              duplicateAction: item.existingId ? item.duplicateAction : "add",
              existingId: item.existingId,
            })),
          }),
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Could not save approved questions.");

        if (data.questionBank && !targetBankId) {
          setTargetBankId(data.questionBank.id);
          setBankOptions((curr) =>
            curr.some((b) => b.id === data.questionBank.id)
              ? curr
              : [...curr, { id: data.questionBank.id, name: data.questionBank.name, moduleCode: data.questionBank.moduleCode }],
          );
        }

        const savedIds = new Set(nonConflicts.map((i) => i.question.id));
        setReviewItems((curr) => {
          const remaining = curr.filter((entry) => !savedIds.has(entry.question.id));
          void syncDraftQueue(remaining, data.questionBank?.id);
          return remaining;
        });
        setSavedTotal((c) => c + nonConflicts.length);
        const parts = [
          data.added ? `${data.added} added` : "",
          data.overwritten ? `${data.overwritten} overwritten` : "",
        ].filter(Boolean);
        setNotice(
          conflicts.length > 0
            ? `Saved ${parts.join(", ") || "updated"}. Please review ${conflicts.length} existing/similar question(s).`
            : `Saved to question bank (${parts.join(", ") || "updated"}).`,
        );
      }

      if (conflicts.length > 0) {
        const [first, ...rest] = conflicts;
        setDuplicateConflict({
          ...first,
          pendingQueue: rest,
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save approved questions.");
    } finally {
      setBusy(false);
    }
  }

  const activeProviderModels =
    (draftSource === "system" ? systemProviders : privateProviders).find((p) => p.provider === draftProvider)?.models ??
    availableProviders.find((p) => p.provider === draftProvider)?.models ??
    [];
  const duplicateCount = reviewItems.filter((item) => Boolean(item.existingId)).length;
  const savedCount = savedTotal;
  const pendingCount = reviewItems.length;

  return (
    <main className="min-h-screen bg-[#f5f7f2] dark:bg-[#101a1a]">
      <header className="sticky top-0 z-20 border-b border-gray-200 bg-white/85 backdrop-blur-xl dark:border-white/10 dark:bg-[#172625]/90">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-3 px-4 sm:px-6">
          <Link href="/tutor/quizzes?section=banks" className="inline-flex items-center gap-2 text-sm font-semibold text-gray-600 hover:text-teal-700 dark:text-slate-300 dark:hover:text-teal-300">
            <ArrowLeft className="h-4 w-4" /> Question Banks
          </Link>
          <span className="font-bold text-gray-900 dark:text-white">Question Generation with AI</span>
          <ThemeToggle />
        </div>
      </header>

      <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
        <section className="mb-6 rounded-3xl border border-teal-400 bg-gradient-to-br from-teal-100 via-white to-cyan-100 p-6 dark:border-teal-300/15 dark:from-[#153d37] dark:via-slate-800 dark:to-[#153444]">
          <p className="text-sm font-extrabold uppercase tracking-[.16em] text-teal-900 dark:text-teal-300">Tutor space</p>
          <h1 className="mt-1 text-3xl font-black tracking-tight text-gray-900 dark:text-white">
            Question Generation with AI
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-gray-700 dark:text-slate-300">
            Enter a prompt, select source lessons or upload materials, generate multi-format questions, and review &amp; approve them below before adding to a question bank.
          </p>
        </section>

        {error && (
          <div className="mb-5 rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-semibold text-red-700 dark:border-red-300/20 dark:bg-red-950/40 dark:text-red-200">
            {error}
          </div>
        )}
        {notice && (
          <div className="mb-5 rounded-xl border border-teal-200 bg-teal-50 p-3 text-sm font-semibold text-teal-900 dark:border-teal-300/20 dark:bg-teal-300/10 dark:text-teal-100">
            {notice}
          </div>
        )}
        {interruptedInfo && !busy && (
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950 dark:border-amber-400/40 dark:bg-amber-400/10 dark:text-amber-100">
            <div>
              <p className="font-bold">
                Generation paused at {interruptedInfo.generatedCount} of {interruptedInfo.targetCount} questions.
              </p>
              <p className="mt-0.5 text-xs text-amber-800 dark:text-amber-200">
                {interruptedInfo.lastError ? `${interruptedInfo.lastError} · ` : ""}
                You can resume from where it stopped without losing generated questions.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void handleResume(interruptedInfo.id)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-3.5 py-2 text-xs font-bold text-white hover:bg-teal-800"
              >
                <Play className="h-3.5 w-3.5" /> Resume generation
              </button>
              <button
                type="button"
                onClick={() => void discardActiveDraft()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-white px-3 py-2 text-xs font-bold text-amber-900 hover:bg-amber-100 dark:border-amber-400/40 dark:bg-slate-900 dark:text-amber-100"
              >
                <Trash2 className="h-3.5 w-3.5" /> Discard
              </button>
            </div>
          </div>
        )}

          <form onSubmit={handleGenerate} className="space-y-6 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm dark:border-white/10 dark:bg-slate-800 sm:p-8">
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block text-sm font-bold text-slate-700 dark:text-slate-200">
                Target Question Bank
                <select
                  value={targetBankId}
                  onChange={(e) => handleSelectTargetBank(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white"
                >
                  <option value="">Create a new Question Bank</option>
                  {bankOptions.map((b) => (
                    <option key={b.id} value={b.id}>[{b.moduleCode}] {b.name}</option>
                  ))}
                </select>
              </label>

              {!targetBankId ? (
                <label className="block text-sm font-bold text-slate-700 dark:text-slate-200">
                  Module Code *
                  <input required maxLength={100} list="ai-module-codes" value={moduleCode} onChange={(e) => setModuleCode(e.target.value)} placeholder="e.g. CS101" className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white" />
                  <datalist id="ai-module-codes">
                    {moduleCodes.map((code) => <option key={code} value={code} />)}
                  </datalist>
                </label>
              ) : (
                <div className="flex items-end">
                  <p className="rounded-xl bg-sky-50 px-3 py-2.5 text-xs font-bold text-sky-900 dark:bg-sky-300/10 dark:text-sky-200">
                    Module Code: {moduleCode}
                  </p>
                </div>
              )}
            </div>

            {!targetBankId && (
              <label className="block text-sm font-bold text-slate-700 dark:text-slate-200">
                New Bank Name (optional)
                <input maxLength={200} value={bankName} onChange={(e) => setBankName(e.target.value)} placeholder="Auto-generated if blank" className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white" />
              </label>
            )}

            {/* Prompt input + Assigned LLM & toggle link */}
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label htmlFor="ai-prompt-input" className="block text-sm font-bold text-slate-700 dark:text-slate-200">
                  Prompt for LLM
                </label>
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs text-slate-600 dark:bg-white/10 dark:text-slate-300">
                    LLM:{" "}
                    <strong className="text-slate-900 dark:text-white">
                      {assignedLLM
                        ? `${assignedLLM.providerLabel} · ${assignedLLM.model} (${assignedLLM.source === "system" ? "System" : "My Model"})`
                        : "None configured"}
                    </strong>
                  </span>
                  <button
                    type="button"
                    disabled={privateProviders.length === 0 && systemProviders.length === 0}
                    onClick={() => setChangingModel(!changingModel)}
                    className="text-xs font-bold text-teal-700 hover:underline disabled:opacity-40 dark:text-teal-300"
                  >
                    {changingModel ? "Cancel" : "Change LLM model"}
                  </button>
                  {prompt.length > 0 && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => setPrompt("")}
                      className="text-xs font-bold text-slate-500 hover:text-red-600 disabled:opacity-50 dark:text-slate-400 dark:hover:text-red-300"
                    >
                      Clear prompt
                    </button>
                  )}
                </div>
              </div>

              {!canGenerate && (
                <div className="mt-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs font-semibold text-amber-900 dark:border-amber-400/30 dark:bg-amber-400/10 dark:text-amber-100">
                  No LLM is configured for your account.{" "}
                  <Link href="/tutor/llm-config" className="underline">
                    Configure your private LLM
                  </Link>{" "}
                  or ask an administrator to share a System LLM with you before generating.
                </div>
              )}

              {changingModel && (
                <div className="mt-2 grid gap-2 rounded-xl border border-teal-200 bg-teal-50/50 p-3 sm:grid-cols-[1fr_1fr_auto] dark:border-teal-300/20 dark:bg-teal-300/5">
                  <select
                    value={`${draftSource}:${draftProvider}`}
                    onChange={(e) => void handleProviderChange(e.target.value)}
                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-white/10 dark:bg-slate-900 dark:text-white"
                  >
                    {privateProviders.length > 0 && (
                      <optgroup label="My Models">
                        {privateProviders.map((p) => (
                          <option key={`private:${p.provider}`} value={`private:${p.provider}`}>
                            {p.label}
                          </option>
                        ))}
                      </optgroup>
                    )}
                    {systemProviders.length > 0 && (
                      <optgroup label="System Models">
                        {systemProviders.map((p) => (
                          <option key={`system:${p.provider}`} value={`system:${p.provider}`}>
                            {p.label}
                          </option>
                        ))}
                      </optgroup>
                    )}
                  </select>
                  {activeProviderModels.length > 0 ? (
                    <select
                      value={draftModel}
                      onChange={(e) => setDraftModel(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-white/10 dark:bg-slate-900 dark:text-white"
                    >
                      {activeProviderModels.map((m) => (
                        <option key={m} value={m}>{m}</option>
                      ))}
                    </select>
                  ) : (
                    <input
                      value={draftModel}
                      onChange={(e) => setDraftModel(e.target.value)}
                      placeholder="Model ID"
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-white/10 dark:bg-slate-900 dark:text-white"
                    />
                  )}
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

              <textarea
                id="ai-prompt-input"
                rows={6}
                maxLength={2000}
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder="Describe the concepts, difficulty level, or specific focus areas for the LLM..."
                className="mt-1.5 min-h-[150px] w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-normal text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white"
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="text-sm font-bold text-slate-700 dark:text-slate-200">
                Topic
                <TopicCombobox
                  value={topic}
                  suggestions={Array.from(
                    new Set([
                      "General",
                      ...banks.flatMap((b) => b.topics ?? []),
                      ...lessons.map((l) => l.category?.name?.trim()).filter((n): n is string => Boolean(n)),
                    ]),
                  ).sort((a, b) => {
                    if (a === "General") return -1;
                    if (b === "General") return 1;
                    return a.localeCompare(b);
                  })}
                  onChange={setTopic}
                />
              </div>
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
                <button
                  type="button"
                  onClick={selectAllFormats}
                  className={`rounded-xl border px-3 py-1.5 text-xs font-bold transition ${allFormats ? "border-teal-600 bg-teal-50 text-teal-800 dark:border-teal-300/50 dark:bg-teal-300/15 dark:text-teal-200" : "border-slate-200 text-slate-600 dark:border-white/10 dark:text-slate-300"}`}
                >
                  All
                </button>
                {QUESTION_FORMATS.map((fmt) => {
                  const selected = !allFormats && formats.includes(fmt);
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
              <label className="mt-3 flex cursor-pointer items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2.5 text-xs text-slate-700 dark:border-white/10 dark:bg-white/[0.03] dark:text-slate-200">
                <input
                  type="checkbox"
                  checked={includeDiagrams}
                  onChange={(e) => setIncludeDiagrams(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded accent-teal-700"
                />
                <span>
                  <span className="font-bold">Generate diagrams when helpful</span>
                  <span className="block text-[11px] font-normal text-slate-500 dark:text-slate-400">
                    Selectively creates SVG diagrams only for visual questions (trees, graphs, linked lists, flowcharts, sorting passes) — skipped for text-only and code-tracing questions.
                  </span>
                </span>
              </label>
            </div>

            {/* Source section: available lessons + file attachments */}
            <div className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-4 dark:border-white/10 dark:bg-white/[0.03]">
              <p className="text-sm font-bold text-slate-800 dark:text-white">Source Materials</p>

              {lessons.length > 0 && (
                <div>
                  <p className="mb-1.5 text-xs font-bold text-slate-600 dark:text-slate-300">Available lessons</p>
                  <div className="max-h-40 space-y-1.5 overflow-y-auto rounded-xl border border-slate-200 bg-white p-2.5 dark:border-white/10 dark:bg-slate-900">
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
              <div className="space-y-3 rounded-2xl border border-teal-300 bg-teal-50/70 p-5 dark:border-teal-300/25 dark:bg-teal-950/30">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-sm font-black text-teal-900 dark:text-teal-200">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>{progressTitle || "Generating questions…"}</span>
                  </div>
                  <span className="font-mono text-xs font-bold text-teal-800 dark:text-teal-300">
                    {progressPercent}% · {elapsedSeconds}s
                  </span>
                </div>

                <div className="relative h-3 w-full overflow-hidden rounded-full bg-teal-200/70 dark:bg-white/10">
                  <div
                    className="relative h-full overflow-hidden rounded-full bg-gradient-to-r from-teal-600 via-emerald-500 to-cyan-500 transition-all duration-500 ease-out"
                    style={{ width: `${Math.max(8, progressPercent)}%` }}
                  >
                    <div className="absolute inset-0 animate-pulse bg-gradient-to-r from-transparent via-white/35 to-transparent" />
                  </div>
                </div>

                {progressSteps.length > 0 && (() => {
                  const latest = progressSteps[progressSteps.length - 1];
                  return (
                    <p className="flex items-center gap-2 truncate text-xs text-slate-700 dark:text-slate-200">
                      <span className="truncate">
                        <span className="font-bold text-slate-900 dark:text-white">{latest.title}:</span>{" "}
                        <span className="text-slate-600 dark:text-slate-300">{latest.detail}</span>
                      </span>
                    </p>
                  );
                })()}
              </div>
            )}

            <div className="flex justify-end gap-3">
              <Link href="/tutor/quizzes?section=banks" className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-bold text-slate-700 dark:border-white/10 dark:text-slate-200">
                Cancel
              </Link>
              <button type="submit" disabled={busy || !canGenerate} className="inline-flex items-center gap-2 rounded-xl bg-teal-700 px-5 py-2.5 text-sm font-bold text-white hover:bg-teal-800 disabled:opacity-50">
                <Sparkles className="h-4 w-4" /> {busy ? "Generating…" : "Generate Question(s)"}
              </button>
            </div>
          </form>

        {reviewItems.length > 0 && (
          <section className="mt-6 space-y-4 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm dark:border-white/10 dark:bg-slate-800 sm:p-8">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-4 dark:border-white/10">
              <div>
                <h2 className="text-xl font-black text-navy dark:text-white">
                  Review Queue ({reviewItems.length} remaining{savedCount > 0 ? ` · ${savedCount} added` : ""})
                </h2>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Click <strong>Approve</strong> to add a question to the bank, or <strong>Reject</strong> to remove it from the queue.
                  {duplicateCount > 0 && ` ${duplicateCount} ${duplicateCount === 1 ? "question already exists" : "questions already exist"} in the target bank.`}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {pendingCount > 0 && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void approveAllPending()}
                    className="rounded-xl bg-emerald-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-800 disabled:opacity-50"
                  >
                    Approve all ({pendingCount})
                  </button>
                )}
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    void discardActiveDraft();
                  }}
                  className="rounded-xl border border-red-200 px-3 py-1.5 text-xs font-bold text-red-700 hover:bg-red-50 dark:border-red-300/30 dark:text-red-300"
                >
                  Reject all
                </button>
              </div>
            </div>
            {!usedLLM && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs font-semibold text-amber-900 dark:border-amber-300/20 dark:bg-amber-300/10 dark:text-amber-200">
                Generated using lesson text fallback (LLM was unavailable or returned no valid items).
              </div>
            )}

            {reviewItems.map((item, idx) => {
              const isDuplicate = Boolean(item.existingId);
              const isSaved = item.decision === "saved";
              const isRejected = item.decision === "rejected";
              const q = item.question;
              return (
                <div
                  key={q.id}
                  className={`space-y-3 rounded-2xl border p-4 transition ${
                    isRejected
                      ? "border-red-200 bg-red-50/40 opacity-65 dark:border-red-400/30 dark:bg-red-950/20"
                      : isSaved
                        ? "border-emerald-400 bg-emerald-50/50 dark:border-emerald-400/40 dark:bg-emerald-950/20"
                        : isDuplicate
                          ? "border-2 border-amber-400 bg-amber-50/60 dark:border-amber-400/50 dark:bg-amber-400/10"
                          : "border-slate-200 bg-slate-50/70 dark:border-white/10 dark:bg-white/[0.03]"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-black text-navy dark:text-white">Question {idx + 1}</span>
                      <span className="rounded-full bg-teal-100 px-2.5 py-0.5 text-[11px] font-bold text-teal-800 dark:bg-teal-300/15 dark:text-teal-200">
                        {q.topic} · {QUESTION_FORMAT_LABELS[q.type]}
                      </span>
                      {isSaved && (
                        <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-extrabold text-emerald-800 dark:bg-emerald-400/20 dark:text-emerald-200">
                          Added to bank
                        </span>
                      )}
                      {isRejected && (
                        <span className="rounded-full bg-red-100 px-2.5 py-0.5 text-[11px] font-extrabold text-red-800 dark:bg-red-400/20 dark:text-red-200">
                          Rejected
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {!isSaved && (
                        <button
                          type="button"
                          onClick={() =>
                            setReviewItems((curr) =>
                              curr.map((entry, i) => (i === idx ? { ...entry, isEditing: !entry.isEditing } : entry)),
                            )
                          }
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-white/10 dark:bg-slate-900 dark:text-slate-200"
                        >
                          <Pencil className="h-3.5 w-3.5" /> {item.isEditing ? "Done editing" : "Edit"}
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={isSaved || Boolean(item.saving) || busy}
                        onClick={() => void approveOne(q.id)}
                        className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-bold disabled:opacity-60 ${
                          isSaved
                            ? "bg-emerald-700 text-white"
                            : "bg-emerald-700 text-white hover:bg-emerald-800"
                        }`}
                      >
                        <Check className="h-3.5 w-3.5" /> {item.saving ? "Adding…" : isSaved ? "Added" : "Approve"}
                      </button>
                      {!isSaved && (
                        <button
                          type="button"
                          disabled={Boolean(item.saving) || busy}
                          onClick={() => {
                            const remaining = reviewItems.filter((entry) => entry.question.id !== q.id);
                            setReviewItems(remaining);
                            setNotice("Question rejected and removed from review queue.");
                            void syncDraftQueue(remaining);
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-white px-2.5 py-1 text-xs font-bold text-red-700 hover:bg-red-50 dark:border-red-300/30 dark:bg-slate-900 dark:text-red-300"
                        >
                          <XCircle className="h-3.5 w-3.5" /> Reject
                        </button>
                      )}
                    </div>
                  </div>

                  {isDuplicate && !isSaved && !isRejected && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-amber-100 px-3 py-2 text-xs text-amber-950 dark:bg-amber-400/20 dark:text-amber-100">
                      <span className="inline-flex items-center gap-1.5 font-bold">
                        <AlertTriangle className="h-4 w-4 text-amber-700 dark:text-amber-300" />
                        Already exists in question bank
                      </span>
                      <div className="flex flex-wrap items-center gap-2">
                        {(["overwrite", "add"] as DuplicateAction[]).map((action) => (
                          <button
                            key={action}
                            type="button"
                            onClick={() =>
                              setReviewItems((curr) =>
                                curr.map((entry, i) => (i === idx ? { ...entry, duplicateAction: action } : entry)),
                              )
                            }
                            className={`rounded-lg px-2.5 py-1 text-xs font-bold ${
                              item.duplicateAction === action
                                ? "bg-amber-700 text-white"
                                : "bg-white text-amber-900 dark:bg-slate-900 dark:text-amber-100"
                            }`}
                          >
                            {action === "overwrite" ? "Overwrite existing" : "Add as new"}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {item.isEditing ? (
                    <QuizQuestionEditor
                      question={q}
                      index={idx}
                      canDelete={reviewItems.length > 1}
                      onChange={(updated) => {
                        const next = reviewItems.map((entry, i) => (i === idx ? { ...entry, question: updated } : entry));
                        setReviewItems(next);
                        void syncDraftQueue(next);
                      }}
                      onDelete={() => {
                        const next = reviewItems.filter((_, i) => i !== idx);
                        setReviewItems(next);
                        void syncDraftQueue(next);
                      }}
                    />
                  ) : (
                    <div className="space-y-2 rounded-xl bg-white p-3.5 text-sm dark:bg-slate-900">
                      <QuestionPromptText text={q.prompt} className="font-bold text-slate-900 dark:text-white" />
                      {q.code && (
                        <pre className="overflow-x-auto rounded-lg bg-slate-950 p-3 text-xs text-slate-100">
                          <code>{q.code}</code>
                        </pre>
                      )}
                      {q.options && (
                        <ul className="space-y-1 text-xs">
                          {q.options.map((opt, oIdx) => {
                            const isCorrect =
                              q.type === "MCQ_MULTI"
                                ? (q.correctAnswers ?? []).includes(oIdx)
                                : q.correctAnswer === oIdx;
                            return (
                              <li
                                key={oIdx}
                                className={`rounded-lg px-2.5 py-1.5 ${
                                  isCorrect
                                    ? "bg-emerald-50 font-bold text-emerald-900 dark:bg-emerald-400/15 dark:text-emerald-200"
                                    : "text-slate-600 dark:text-slate-300"
                                }`}
                              >
                                {isCorrect ? "✓ " : "• "}
                                {opt}
                              </li>
                            );
                          })}
                        </ul>
                      )}
                      {q.blanks && (
                        <p className="text-xs text-emerald-800 dark:text-emerald-200">
                          <strong>Blanks:</strong> {q.blanks.join(" | ")}
                        </p>
                      )}
                      {q.pairs && (
                        <ul className="space-y-1 text-xs text-slate-700 dark:text-slate-300">
                          {q.pairs.map((p, pIdx) => (
                            <li key={pIdx}>{p.left} → <strong>{p.right}</strong></li>
                          ))}
                        </ul>
                      )}
                      {q.expectedAnswer && (
                        <p className="text-xs text-emerald-800 dark:text-emerald-200">
                          <strong>Expected answer:</strong> {q.expectedAnswer}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              );
            })}

            <div className="mt-6 flex flex-wrap justify-end gap-3 border-t border-slate-200 pt-4 dark:border-white/10">
              {targetBankId && (
                <Link
                  href={`/tutor/question-banks/${targetBankId}`}
                  className="inline-flex items-center gap-2 rounded-xl border border-teal-200 px-4 py-2.5 text-sm font-bold text-teal-800 hover:bg-teal-50 dark:border-teal-300/30 dark:text-teal-200"
                >
                  Open Question Bank
                </Link>
              )}
              {pendingCount > 0 && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void approveAllPending()}
                  className="inline-flex items-center gap-2 rounded-xl bg-teal-700 px-5 py-2.5 text-sm font-bold text-white hover:bg-teal-800 disabled:opacity-50"
                >
                  <Check className="h-4 w-4" /> {busy ? "Saving…" : `Approve all remaining (${pendingCount})`}
                </button>
              )}
            </div>
          </section>
        )}
      </div>
      {duplicateConflict && (
        <DuplicateQuestionModal
          existingQuestion={duplicateConflict.existingQuestion}
          newQuestion={duplicateConflict.newQuestion}
          matchType={duplicateConflict.matchType}
          score={duplicateConflict.score}
          busy={conflictBusy}
          onReplace={async () => {
            const current = duplicateConflict;
            const targetItem = reviewItems.find((entry) => entry.question.id === current.itemId);
            setConflictBusy(true);
            try {
              if (targetItem) {
                await commitApproveOne(targetItem, "overwrite", current.existingQuestion.id);
              }
              if (current.pendingQueue && current.pendingQueue.length > 0) {
                const [next, ...rest] = current.pendingQueue;
                setDuplicateConflict({ ...next, pendingQueue: rest });
              } else {
                setDuplicateConflict(null);
              }
            } finally {
              setConflictBusy(false);
            }
          }}
          onKeepExisting={() => {
            const current = duplicateConflict;
            setReviewItems((curr) => {
              const remaining = curr.filter((entry) => entry.question.id !== current.itemId);
              void syncDraftQueue(remaining);
              return remaining;
            });
            setNotice("Kept existing question and removed duplicate from review queue.");
            if (current.pendingQueue && current.pendingQueue.length > 0) {
              const [next, ...rest] = current.pendingQueue;
              setDuplicateConflict({ ...next, pendingQueue: rest });
            } else {
              setDuplicateConflict(null);
            }
          }}
        />
      )}
    </main>
  );
}
