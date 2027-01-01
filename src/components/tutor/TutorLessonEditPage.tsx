"use client";

/*
 * Change history
 * - 2026-12-28: Added per-attachment "Allow download" toggle so tutors can control whether attachment/PowerPoint panels are downloadable.
 * - 2026-12-23: Added per-panel Insert Before/Insert After controls and allowed newly created empty panels to switch panel type.
 */

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Bold,
  Check,
  Code2,
  CornerDownLeft,
  Download,
  Eraser,
  Eye,
  FileText,
  Globe,
  Heading2,
  Italic,
  Layers,
  Link2,
  List,
  ListChecks,
  ListOrdered,
  Loader2,
  MoveHorizontal,
  Paperclip,
  Play,
  Plus,
  Save,
  Sparkles,
  Table2,
  Trash2,
  Underline,
  Upload,
  X,
} from "lucide-react";
import ThemeToggle from "@/components/ThemeToggle";
import LessonCoverHeader from "@/components/LessonCoverHeader";
import TutorLessonPreviewShell from "@/components/tutor/TutorLessonPreviewShell";
import TutorLLMSelector from "@/components/tutor/TutorLLMSelector";
import AIGenerationProgress, { useAIGenerationProgress } from "@/components/AIGenerationProgress";
import { LessonPanelContent } from "@/components/LessonPanelView";
import LessonSlideDeck from "@/components/LessonSlideDeck";
import { compressImageFileToDataUrl } from "@/lib/image-utils";
import {
  COVER_COLORS,
  COVER_PATTERNS,
  formatCoverPreset,
  parseCoverPreset,
  type CoverColorKey,
  type CoverPatternKey,
} from "@/lib/lesson-cover";
import { downloadLessonSlidesPptx, type LessonSlideItem } from "@/lib/pptx-export";
import {
  applyMarkdownPanelTemplate,
  buildLessonPanelsFromGenerated,
  serializeLessonPanel,
  type LessonMarkdownTemplateId,
  type LessonPanel,
  type LessonPanelType,
} from "@/lib/lesson-panels";
import type {
  GeneratedCodeExample,
  GeneratedShortLesson,
  GeneratedSlide,
} from "@/app/api/tutor/lessons/generate/route";

type ClassroomOption = { id: string; name: string; subject: string };
type CategoryOption = { id: string; name: string };

type InitialLesson = {
  id: string;
  urlKey: string;
  title: string;
  subject: string;
  summary: string;
  content: string;
  difficulty: string;
  isPublished: boolean;
  coverImageUrl?: string | null;
  classroomIds: string[];
  slides: LessonSlideItem[];
  panels: LessonPanel[];
};

type Props = {
  initialLesson: InitialLesson;
  classrooms: ClassroomOption[];
  categories: CategoryOption[];
  mode?: "edit" | "create";
};

const STARTER_HTML = `<div style="font-family: system-ui, sans-serif; padding: 16px;">
  <h2 style="color: #0f766e; margin-top: 0;">Interactive Example</h2>
  <p>Edit this HTML, CSS, and JavaScript, then click <strong>Run &amp; View</strong>.</p>
  <button id="demo-btn" style="padding: 8px 14px; border-radius: 8px; border: none; background: #0f766e; color: white; cursor: pointer;">
    Click me
  </button>
  <p id="demo-out" style="margin-top: 10px; font-weight: bold;"></p>
  <script>
    document.getElementById("demo-btn").addEventListener("click", function () {
      document.getElementById("demo-out").textContent = "Interactive HTML panel is running!";
    });
  </script>
</div>`;

const PANEL_TYPE_OPTIONS: { value: LessonPanelType; label: string }[] = [
  { value: "markdown", label: "Mark Down" },
  { value: "richtext", label: "Rich Text" },
  { value: "html", label: "HTML" },
  { value: "attachment", label: "Attachment" },
  { value: "url", label: "URL" },
];

function panelTypeLabel(panelType: LessonPanelType): string {
  return PANEL_TYPE_OPTIONS.find((option) => option.value === panelType)?.label ?? "Rich Text";
}

function defaultPanelContent(panelType: LessonPanelType): string {
  return panelType === "html" ? STARTER_HTML : "";
}

function panelHasContent(panel: LessonPanel): boolean {
  if (panel.attachment) return true;
  // The untouched starter HTML is a placeholder, not tutor-authored content,
  // so a newly inserted HTML panel can still switch to another type.
  if (panel.panelType === "html" && panel.content === STARTER_HTML) return false;
  return panel.content.trim().length > 0;
}

function RichTextWysiwygEditor({
  value,
  onChange,
}: {
  value: string;
  onChange: (html: string) => void;
}) {
  const editorRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = editorRef.current;
    if (!el) return;
    if (el.innerHTML !== value && (el.innerHTML === "" || value === "")) {
      el.innerHTML = value;
    }
  }, [value]);

  function exec(command: string, arg?: string) {
    editorRef.current?.focus();
    document.execCommand(command, false, arg);
    if (editorRef.current) {
      onChange(editorRef.current.innerHTML);
    }
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 p-1.5 dark:border-white/10 dark:bg-slate-800">
        <button type="button" onClick={() => exec("bold")} className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-bold text-slate-700 hover:bg-white dark:text-slate-200 dark:hover:bg-slate-700">
          <Bold className="h-3.5 w-3.5" /> Bold
        </button>
        <button type="button" onClick={() => exec("italic")} className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-bold text-slate-700 hover:bg-white dark:text-slate-200 dark:hover:bg-slate-700">
          <Italic className="h-3.5 w-3.5" /> Italic
        </button>
        <button type="button" onClick={() => exec("underline")} className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-bold text-slate-700 hover:bg-white dark:text-slate-200 dark:hover:bg-slate-700">
          <Underline className="h-3.5 w-3.5" /> Underline
        </button>
        <button type="button" onClick={() => exec("formatBlock", "H2")} className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-bold text-slate-700 hover:bg-white dark:text-slate-200 dark:hover:bg-slate-700">
          <Heading2 className="h-3.5 w-3.5" /> Heading
        </button>
        <button type="button" onClick={() => exec("insertUnorderedList")} className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-bold text-slate-700 hover:bg-white dark:text-slate-200 dark:hover:bg-slate-700">
          <List className="h-3.5 w-3.5" /> Bullets
        </button>
        <button type="button" onClick={() => exec("insertOrderedList")} className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-bold text-slate-700 hover:bg-white dark:text-slate-200 dark:hover:bg-slate-700">
          <ListOrdered className="h-3.5 w-3.5" /> Numbered
        </button>
        <button
          type="button"
          onClick={() => {
            const url = window.prompt("Enter link URL (https://...)");
            if (url) exec("createLink", url);
          }}
          className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-bold text-slate-700 hover:bg-white dark:text-slate-200 dark:hover:bg-slate-700"
        >
          <Link2 className="h-3.5 w-3.5" /> Link
        </button>
      </div>
      <div
        ref={editorRef}
        contentEditable
        suppressContentEditableWarning
        onInput={(e) => onChange(e.currentTarget.innerHTML)}
        className="prose prose-slate min-h-[160px] max-w-none rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm leading-relaxed text-slate-900 outline-none focus:border-teal-600 dark:prose-invert dark:border-white/10 dark:bg-slate-800 dark:text-white"
      />
    </div>
  );
}

export default function TutorLessonEditPage({ initialLesson, classrooms, categories, mode = "edit" }: Props) {
  const router = useRouter();
  const isCreateMode = mode === "create";
  const [title, setTitle] = useState(initialLesson.title);
  const [subject, setSubject] = useState(initialLesson.subject);
  const [summary, setSummary] = useState(initialLesson.summary);
  const [difficulty, setDifficulty] = useState(initialLesson.difficulty || "beginner");
  const [isPublished, setIsPublished] = useState(initialLesson.isPublished);
  const [coverImageUrl, setCoverImageUrl] = useState<string | null>(initialLesson.coverImageUrl ?? null);
  const [coverUploading, setCoverUploading] = useState(false);
  const [coverError, setCoverError] = useState("");
  const [classroomIds, setClassroomIds] = useState<string[]>(initialLesson.classroomIds);
  const [slides, setSlides] = useState<LessonSlideItem[]>(initialLesson.slides);
  const [editorInitial] = useState(() => {
    const initialPanels: LessonPanel[] =
      initialLesson.panels.length > 0
        ? initialLesson.panels
        : [
            {
              id: `panel-${Date.now()}`,
              panelType: "richtext",
              caption: "",
              content: initialLesson.content || "",
            },
          ];
    const existingIds = new Set<string>();
    if (!isCreateMode) {
      initialLesson.panels.forEach((panel) => existingIds.add(panel.id));
      // A legacy lesson content fallback represents an existing panel when editing.
      if (initialLesson.panels.length === 0 && initialPanels[0]) {
        existingIds.add(initialPanels[0].id);
      }
    }
    return { initialPanels, existingIds };
  });
  const [panels, setPanels] = useState<LessonPanel[]>(editorInitial.initialPanels);
  const existingPanelIds = editorInitial.existingIds;
  const [previewPanelIds, setPreviewPanelIds] = useState<Record<string, boolean>>({});
  const [uploadingPanelId, setUploadingPanelId] = useState<string | null>(null);
  const [panelUploadErrors, setPanelUploadErrors] = useState<Record<string, string>>({});
  const [wideWidth, setWideWidth] = useState(false);
  const [studentPreviewOpen, setStudentPreviewOpen] = useState(false);
  const markdownTextareaRefs = useRef<Record<string, HTMLTextAreaElement | null>>({});

  // Additional AI resource generation state
  const [showGenPanel, setShowGenPanel] = useState(false);
  const ALL_GEN_FORMATS = ["SHORT_LESSON", "SLIDES", "CODE_EXAMPLES", "FLASH_CARDS", "QUIZ"];
  const [genAllFormats, setGenAllFormats] = useState(true);
  const [genFormats, setGenFormats] = useState<string[]>([]);
  const [genPrompt, setGenPrompt] = useState("");
  const [genSupplied, setGenSupplied] = useState("");
  const [genFiles, setGenFiles] = useState<File[]>([]);

  const [genDraftLesson, setGenDraftLesson] = useState<GeneratedShortLesson | null>(null);
  const [genDraftSlides, setGenDraftSlides] = useState<GeneratedSlide[]>([]);
  const [genDraftCode, setGenDraftCode] = useState<GeneratedCodeExample[]>([]);
  const [genDraftFlashCards, setGenDraftFlashCards] = useState<Array<{ id: string; front: string; back: string }>>([]);
  const [genDraftQuiz, setGenDraftQuiz] = useState<Array<{ id: string; prompt: string; options: string[]; correctAnswer: number; explanation: string }>>([]);
  const [hasGenDraft, setHasGenDraft] = useState(false);

  const [saving, setSaving] = useState(false);
  const [generating, setGenerating] = useState(false);
  const genProgress = useAIGenerationProgress(generating);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  function selectAllGenFormats() {
    setGenAllFormats(true);
    setGenFormats([]);
  }

  function toggleGenFormat(fmt: string) {
    setGenAllFormats(false);
    setGenFormats((curr) => {
      const next = curr.includes(fmt) ? curr.filter((f) => f !== fmt) : [...curr, fmt];
      if (next.length === 0) {
        setGenAllFormats(true);
        return [];
      }
      return next;
    });
  }

  function createPanel(panelType: LessonPanelType): LessonPanel {
    return {
      id: `panel-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      panelType,
      caption: "",
      content: defaultPanelContent(panelType),
    };
  }

  function addPanel(panelType: LessonPanelType) {
    const panel = createPanel(panelType);
    setPanels((curr) => [...curr, panel]);
  }

  function insertPanel(anchorId: string, position: "before" | "after", panelType: LessonPanelType) {
    const panel = createPanel(panelType);
    setPanels((curr) => {
      const anchorIndex = curr.findIndex((item) => item.id === anchorId);
      if (anchorIndex === -1) return curr;
      const next = [...curr];
      next.splice(position === "before" ? anchorIndex : anchorIndex + 1, 0, panel);
      return next;
    });
  }

  function switchPanelType(id: string, nextType: LessonPanelType) {
    setPanels((curr) =>
      curr.map((panel) => {
        if (panel.id !== id) return panel;
        // Only newly created panels with no content/attachment can change type.
        if (existingPanelIds.has(panel.id) || panelHasContent(panel)) return panel;
        if (panel.panelType === nextType) return panel;
        return {
          ...panel,
          panelType: nextType,
          content: defaultPanelContent(nextType),
          attachment: undefined,
        };
      }),
    );
    setPreviewPanelIds((curr) => ({ ...curr, [id]: false }));
    setPanelUploadErrors((curr) => ({ ...curr, [id]: "" }));
  }

  function updatePanel(id: string, patch: Partial<LessonPanel>) {
    setPanels((curr) => curr.map((p) => (p.id === id ? { ...p, ...patch } : p)));
  }

  function movePanel(index: number, direction: -1 | 1) {
    const target = index + direction;
    if (target < 0 || target >= panels.length) return;
    setPanels((curr) => {
      const next = [...curr];
      const [moved] = next.splice(index, 1);
      next.splice(target, 0, moved);
      return next;
    });
  }

  function deletePanel(id: string) {
    setPanels((curr) => curr.filter((p) => p.id !== id));
  }

  function clearPanel(id: string) {
    setPanels((curr) =>
      curr.map((p) => (p.id === id ? { ...p, content: "", attachment: undefined } : p)),
    );
    setPanelUploadErrors((curr) => ({ ...curr, [id]: "" }));
  }

  function applyMarkdownFormat(
    panelId: string,
    kind: "bold" | "italic" | "heading" | "list" | "code" | "linebreak",
  ) {
    const textarea = markdownTextareaRefs.current[panelId];
    const panel = panels.find((p) => p.id === panelId);
    if (!panel) return;

    const text = panel.content;
    const start = textarea ? textarea.selectionStart : text.length;
    const end = textarea ? textarea.selectionEnd : text.length;
    const selected = text.slice(start, end);
    const before = text.slice(0, start);
    const after = text.slice(end);

    let replacement = "";
    let nextSelStart = start;
    let nextSelEnd = start;

    if (kind === "bold") {
      const inner = selected || "bold text";
      replacement = `**${inner}**`;
      nextSelStart = start + 2;
      nextSelEnd = nextSelStart + inner.length;
    } else if (kind === "italic") {
      const inner = selected || "italic text";
      replacement = `*${inner}*`;
      nextSelStart = start + 1;
      nextSelEnd = nextSelStart + inner.length;
    } else if (kind === "heading") {
      const needsLeadingNewline = before.length > 0 && !before.endsWith("\n");
      const prefix = needsLeadingNewline ? "\n" : "";
      if (selected) {
        const formatted = selected
          .split("\n")
          .map((line) => (line.trim() ? `## ${line.replace(/^#{1,4}\s+/, "")}` : line))
          .join("\n");
        replacement = `${prefix}${formatted}`;
        nextSelStart = start + prefix.length;
        nextSelEnd = nextSelStart + formatted.length;
      } else {
        const inner = "Section Heading";
        replacement = `${prefix}## ${inner}\n`;
        nextSelStart = start + prefix.length + 3;
        nextSelEnd = nextSelStart + inner.length;
      }
    } else if (kind === "list") {
      const needsLeadingNewline = before.length > 0 && !before.endsWith("\n");
      const prefix = needsLeadingNewline ? "\n" : "";
      if (selected) {
        const formatted = selected
          .split("\n")
          .map((line) => (line.trim() ? `- ${line.replace(/^[-*]\s+/, "")}` : line))
          .join("\n");
        replacement = `${prefix}${formatted}`;
        nextSelStart = start + prefix.length;
        nextSelEnd = nextSelStart + formatted.length;
      } else {
        const inner = "List item";
        replacement = `${prefix}- ${inner}\n`;
        nextSelStart = start + prefix.length + 2;
        nextSelEnd = nextSelStart + inner.length;
      }
    } else if (kind === "linebreak") {
      const needsLeadingNewline = before.length > 0 && !before.endsWith("\n");
      const prefix = needsLeadingNewline ? "\n" : "";
      const marker = `${prefix}<br>\n`;
      replacement = marker;
      nextSelStart = start + marker.length;
      nextSelEnd = start + marker.length;
    } else {
      // code
      if (selected && !selected.includes("\n")) {
        replacement = `\`${selected}\``;
        nextSelStart = start + 1;
        nextSelEnd = nextSelStart + selected.length;
      } else {
        const needsLeadingNewline = before.length > 0 && !before.endsWith("\n");
        const prefix = needsLeadingNewline ? "\n" : "";
        const inner = selected || "// code here";
        const openFence = "```javascript title=\"Code caption\"\n";
        replacement = `${prefix}${openFence}${inner}\n\`\`\`\n`;
        nextSelStart = start + prefix.length + openFence.length;
        nextSelEnd = nextSelStart + inner.length;
      }
    }

    const nextContent = `${before}${replacement}${after}`;
    updatePanel(panelId, { content: nextContent });

    requestAnimationFrame(() => {
      const el = markdownTextareaRefs.current[panelId];
      if (!el) return;
      el.focus();
      el.setSelectionRange(nextSelStart, nextSelEnd);
    });
  }

  function applyTemplate(panelId: string, templateId: LessonMarkdownTemplateId) {
    setPanels((curr) =>
      curr.map((p) => {
        if (p.id !== panelId) return p;
        const result = applyMarkdownPanelTemplate(p, templateId);
        return { ...p, caption: result.caption, content: result.content };
      }),
    );
  }

  async function handleAttachmentUpload(panelId: string, file: File | undefined) {
    if (!file) return;
    setUploadingPanelId(panelId);
    setPanelUploadErrors((curr) => ({ ...curr, [panelId]: "" }));
    setError("");
    try {
      const formData = new FormData();
      formData.append("file", file);
      const response = await fetch("/api/tutor/lessons/attachment-preview", {
        method: "POST",
        body: formData,
      });
      const rawText = await response.text();
      let data: { error?: string; attachment?: LessonPanel["attachment"] } = {};
      try {
        data = rawText ? (JSON.parse(rawText) as typeof data) : {};
      } catch {
        // Non-JSON response (e.g. 413 Payload Too Large)
      }
      if (!response.ok || !data.attachment) {
        throw new Error(data.error || `Upload failed (${response.status}).`);
      }

      setPanels((curr) =>
        curr.map((p) =>
          p.id === panelId
            ? {
                ...p,
                attachment: data.attachment,
                caption: p.caption || file.name.replace(/\.[^.]+$/, ""),
              }
            : p,
        ),
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Could not upload attachment.";
      setPanelUploadErrors((curr) => ({ ...curr, [panelId]: msg }));
      setError(msg);
    } finally {
      setUploadingPanelId(null);
    }
  }

  async function handleSave(event: React.FormEvent) {
    event.preventDefault();
    if (panels.length === 0) {
      setError("Please add at least one panel before saving.");
      return;
    }

    setSaving(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch(
        isCreateMode ? "/api/tutor/lessons" : `/api/tutor/lessons/${initialLesson.id}`,
        {
          method: isCreateMode ? "POST" : "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: title.trim(),
            subject: subject.trim(),
            summary: summary.trim(),
            difficulty,
            isPublished: isCreateMode ? classroomIds.length > 0 : isPublished,
            coverImageUrl,
            classroomIds,
            slides,
            panels,
          }),
        },
      );
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not save lesson.");
      router.push("/tutor/lessons/management");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save lesson.");
    } finally {
      setSaving(false);
    }
  }

  async function handleGenerateAdditional(event: React.FormEvent) {
    event.preventDefault();
    setGenerating(true);
    setError("");
    setNotice("");
    try {
      const existingText = panels
        .filter((p) => p.panelType === "richtext" || p.panelType === "markdown" || p.panelType === "html")
        .map((p) => (p.caption?.trim() ? `[${p.caption.trim()}]\n${p.content}` : p.content))
        .filter((t) => t.trim().length > 0)
        .join("\n\n")
        .slice(0, 8000);

      const formData = new FormData();
      formData.append("topic", title.trim() || subject.trim() || "Lesson");
      formData.append("subject", subject.trim() || title.trim());
      formData.append("difficulty", difficulty);
      formData.append("instructions", genPrompt || `Generate additional resources expanding on "${title.trim()}".`);
      formData.append("suppliedMaterials", [existingText, genSupplied].filter(Boolean).join("\n\n"));
      const effectiveFormats = genAllFormats || genFormats.length === 0 ? ALL_GEN_FORMATS : genFormats;
      formData.append("formats", JSON.stringify(effectiveFormats));
      for (const f of genFiles) {
        formData.append("files", f);
      }

      const response = await fetch("/api/tutor/lessons/generate", {
        method: "POST",
        body: formData,
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not generate additional resources.");

      if (!data.usedLLM) {
        setError(
          data.warning ||
            "AI generation did not return valid content and fell back to a placeholder template. Please check your LLM model or try again.",
        );
      }

      const gen = data.generated;
      setGenDraftLesson(gen.shortLesson ?? null);
      setGenDraftSlides(Array.isArray(gen.slides) ? gen.slides : []);
      setGenDraftCode(Array.isArray(gen.codeExamples) ? gen.codeExamples : []);
      setGenDraftFlashCards(Array.isArray(gen.flashCards) ? gen.flashCards : []);
      setGenDraftQuiz(Array.isArray(gen.quizQuestions) ? gen.quizQuestions : []);
      setHasGenDraft(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not generate additional resources.");
    } finally {
      setGenerating(false);
    }
  }

  function appendGeneratedToLesson() {
    const newPanels = buildLessonPanelsFromGenerated({
      topic: title.trim() || "this lesson",
      shortLesson: genDraftLesson,
      codeExamples: genDraftCode,
      flashCards: genDraftFlashCards,
      quizQuestions: genDraftQuiz,
      hasSlides: genDraftSlides.length > 0,
    });

    if (newPanels.length > 0) {
      setPanels((curr) => [...curr, ...newPanels]);
    }

    if (genDraftSlides.length > 0) {
      setSlides((curr) => [
        ...curr,
        ...genDraftSlides.map((s) => ({
          id: s.id,
          title: s.title,
          bulletPoints: s.bulletPoints,
          speakerNotes: s.speakerNotes,
        })),
      ]);
    }

    setHasGenDraft(false);
    setGenDraftLesson(null);
    setGenDraftSlides([]);
    setGenDraftCode([]);
    setGenDraftFlashCards([]);
    setGenDraftQuiz([]);
    setShowGenPanel(false);
    setNotice("Generated resources appended as panels/slides below. Click Save changes to persist.");
  }

  function handleTogglePreview() {
    window.scrollTo({ top: 0, behavior: "smooth" });
    setStudentPreviewOpen((v) => !v);
  }

  if (studentPreviewOpen) {
    return (
      <TutorLessonPreviewShell
        lesson={{
          id: initialLesson.id || "preview",
          title: title || "Untitled Lesson",
          description: summary || null,
          category: { name: subject || "General", color: null },
          coverImageUrl,
          contents: [
            ...panels.map((panel, index) => ({
              id: panel.id || `panel-${index}`,
              type: "panel",
              content: serializeLessonPanel(panel),
              order: index,
            })),
            ...(slides.length > 0
              ? [
                  {
                    id: "preview-slides",
                    type: "slides",
                    content: JSON.stringify(slides),
                    order: panels.length,
                  },
                ]
              : []),
          ],
        }}
        backLabel="Back to Edit Lesson"
        onBack={() => setStudentPreviewOpen(false)}
      />
    );
  }

  return (
    <main className="min-h-screen bg-[#f5f7f2] dark:bg-[#101a1a]">
      <header className="sticky top-0 z-20 border-b border-gray-200 bg-white/85 backdrop-blur-xl dark:border-white/10 dark:bg-[#172625]/90">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
          <Link href="/tutor/lessons/management" className="inline-flex items-center gap-2 text-sm font-semibold text-gray-600 hover:text-teal-700 dark:text-slate-300 dark:hover:text-teal-300">
            <ArrowLeft className="h-4 w-4" /> Lesson Management
          </Link>
          <span className="font-bold text-gray-900 dark:text-white">Edit Lesson</span>
          <ThemeToggle />
        </div>
      </header>

      <div className={`mx-auto space-y-6 px-4 py-8 sm:px-6 transition-all ${wideWidth ? "w-full max-w-none lg:px-10" : "max-w-6xl"}`}>
        <section className="rounded-3xl border border-emerald-400 bg-gradient-to-br from-emerald-100 via-white to-teal-100 p-6 dark:border-emerald-300/15 dark:from-[#153d37] dark:via-slate-800 dark:to-[#153444]">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-sm font-extrabold uppercase tracking-[.16em] text-emerald-900 dark:text-emerald-300">Lesson editor</p>
              <h1 className="mt-1 text-2xl font-black tracking-tight text-gray-900 dark:text-white sm:text-3xl">{title || "Untitled Lesson"}</h1>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setWideWidth((v) => !v)}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-4 py-2 text-xs font-bold transition ${
                  wideWidth
                    ? "border-teal-700 bg-teal-700 text-white"
                    : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50 dark:border-white/15 dark:bg-slate-800 dark:text-slate-200"
                }`}
              >
                <MoveHorizontal className="h-4 w-4" />
                {wideWidth ? "Standard Width" : "Fit Screen Width"}
              </button>
              <button
                type="button"
                onClick={handleTogglePreview}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-white/15 dark:bg-slate-800 dark:text-slate-200"
              >
                <Eye className="h-4 w-4" /> Student View
              </button>
              <button
                type="button"
                onClick={() => setShowGenPanel((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-teal-700 bg-white px-4 py-2 text-xs font-bold text-teal-800 hover:bg-teal-50 dark:border-teal-300/40 dark:bg-slate-800 dark:text-teal-200"
              >
                <Sparkles className="h-4 w-4" />
                {showGenPanel ? "Hide AI Resource Generator" : "Generate Additional Resources"}
              </button>
            </div>
          </div>
        </section>

        {error && <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-semibold text-red-700 dark:border-red-300/20 dark:bg-red-950/40 dark:text-red-200">{error}</div>}
        {notice && <div className="rounded-xl border border-teal-200 bg-teal-50 p-3 text-sm font-semibold text-teal-900 dark:border-teal-300/20 dark:bg-teal-300/10 dark:text-teal-100">{notice}</div>}

        {/* Additional AI Resource Generator */}
        {showGenPanel && (
          <section className="space-y-5 rounded-3xl border border-teal-300 bg-white p-6 shadow-sm dark:border-teal-300/20 dark:bg-slate-800 sm:p-8">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-lg font-black text-navy dark:text-white">Generate Additional Resources with AI</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Generate extra sections, slides, code examples, flash cards, or quiz questions to append as panels to this lesson.
                </p>
              </div>
              <button type="button" onClick={() => setShowGenPanel(false)} aria-label="Close generator"><X className="h-5 w-5" /></button>
            </div>

            <form onSubmit={handleGenerateAdditional} className="space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={selectAllGenFormats}
                  className={`rounded-full border px-3 py-1 text-xs font-bold transition ${
                    genAllFormats
                      ? "border-teal-700 bg-teal-700 text-white"
                      : "border-slate-300 bg-white text-slate-700 dark:border-white/15 dark:bg-slate-900 dark:text-slate-200"
                  }`}
                >
                  All
                </button>
                {[
                  { key: "SHORT_LESSON", label: "Lesson Sections" },
                  { key: "SLIDES", label: "Slides" },
                  { key: "CODE_EXAMPLES", label: "Code Examples" },
                  { key: "FLASH_CARDS", label: "Flash Cards" },
                  { key: "QUIZ", label: "Quiz" },
                ].map((item) => {
                  const active = !genAllFormats && genFormats.includes(item.key);
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => toggleGenFormat(item.key)}
                      className={`rounded-full border px-3 py-1 text-xs font-bold transition ${
                        active
                          ? "border-teal-700 bg-teal-700 text-white"
                          : "border-slate-300 bg-white text-slate-700 dark:border-white/15 dark:bg-slate-900 dark:text-slate-200"
                      }`}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>

              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label htmlFor="edit-lesson-ai-prompt" className="text-xs font-bold text-slate-700 dark:text-slate-200">
                    Prompt for LLM
                  </label>
                </div>

                <TutorLLMSelector onError={setError} />

                <textarea
                  id="edit-lesson-ai-prompt"
                  rows={6}
                  value={genPrompt}
                  onChange={(e) => setGenPrompt(e.target.value)}
                  placeholder="What additional examples, slides, or explanations should AI generate for this lesson?"
                  className="min-h-[150px] w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white"
                />
              </div>

              <textarea
                rows={2}
                value={genSupplied}
                onChange={(e) => setGenSupplied(e.target.value)}
                placeholder="Optional: paste additional reference notes…"
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white"
              />

              {generating && (
                <AIGenerationProgress
                  title="Generating Additional Resources…"
                  progressPercent={genProgress.progressPercent}
                  elapsedSeconds={genProgress.elapsedSeconds}
                  progressMessage={genProgress.progressMessage}
                />
              )}

              <div className="flex flex-wrap items-center justify-between gap-3">
                <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-white/15 dark:bg-slate-900 dark:text-slate-200">
                  <Paperclip className="h-3.5 w-3.5" /> Attach files ({genFiles.length})
                  <input
                    type="file"
                    multiple
                    accept=".pdf,.txt,.md,.csv,.json,.pptx,.xlsx,.xls,.docx"
                    onChange={(e) => {
                      const files = Array.from(e.target.files ?? []);
                      if (files.length > 0) setGenFiles((curr) => [...curr, ...files]);
                    }}
                    className="hidden"
                  />
                </label>

                <button
                  type="submit"
                  disabled={generating}
                  className="inline-flex items-center gap-2 rounded-xl bg-teal-700 px-4 py-2 text-xs font-bold text-white hover:bg-teal-800 disabled:opacity-50"
                >
                  {generating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                  {generating ? "Generating…" : "Generate Resources"}
                </button>
              </div>
            </form>

            {hasGenDraft && (
              <div className="space-y-4 border-t border-slate-200 pt-4 dark:border-white/10">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-black text-navy dark:text-white">Preview &amp; Append Generated Resources</h3>
                  <button
                    type="button"
                    onClick={appendGeneratedToLesson}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-800"
                  >
                    <Check className="h-4 w-4" /> Append to Lesson
                  </button>
                </div>

                {genDraftLesson && genDraftLesson.sections.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-xs font-bold text-slate-600 dark:text-slate-300">Sections ({genDraftLesson.sections.length})</p>
                    {genDraftLesson.sections.map((sec) => (
                      <div key={sec.id} className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs dark:border-white/10 dark:bg-slate-900">
                        <p className="font-bold text-navy dark:text-white">{sec.heading}</p>
                        <p className="mt-1 text-slate-600 dark:text-slate-300">{sec.body}</p>
                      </div>
                    ))}
                  </div>
                )}

                {genDraftSlides.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-xs font-bold text-slate-600 dark:text-slate-300">Slides ({genDraftSlides.length})</p>
                    {genDraftSlides.map((s) => (
                      <div key={s.id} className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs dark:border-white/10 dark:bg-slate-900">
                        <p className="font-bold text-navy dark:text-white">{s.title}</p>
                        <ul className="mt-1 list-disc pl-4 text-slate-600 dark:text-slate-300">
                          {s.bulletPoints.map((b, i) => <li key={i}>{b}</li>)}
                        </ul>
                      </div>
                    ))}
                  </div>
                )}

                {genDraftCode.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-xs font-bold text-slate-600 dark:text-slate-300">Code Examples ({genDraftCode.length})</p>
                    {genDraftCode.map((c) => (
                      <div key={c.id} className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs dark:border-white/10 dark:bg-slate-900">
                        <p className="font-bold text-navy dark:text-white">{c.title} ({c.language})</p>
                        <pre className="mt-1 overflow-x-auto rounded-lg bg-slate-950 p-2 text-slate-100"><code>{c.code}</code></pre>
                      </div>
                    ))}
                  </div>
                )}

                {genDraftFlashCards.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-xs font-bold text-slate-600 dark:text-slate-300">Flash Cards ({genDraftFlashCards.length})</p>
                    <div className="grid gap-2 sm:grid-cols-2">
                      {genDraftFlashCards.map((fc) => (
                        <div key={fc.id} className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs dark:border-white/10 dark:bg-slate-900">
                          <p className="font-bold text-navy dark:text-white">Q: {fc.front}</p>
                          <p className="mt-1 text-slate-600 dark:text-slate-300">A: {fc.back}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {genDraftQuiz.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-xs font-bold text-slate-600 dark:text-slate-300">Quiz Questions ({genDraftQuiz.length})</p>
                    {genDraftQuiz.map((q, idx) => (
                      <div key={q.id} className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs dark:border-white/10 dark:bg-slate-900">
                        <p className="font-bold text-navy dark:text-white">{idx + 1}. {q.prompt}</p>
                        <ul className="mt-1 list-disc pl-4 text-slate-600 dark:text-slate-300">
                          {q.options.map((opt, i) => (
                            <li key={i} className={i === q.correctAnswer ? "font-bold text-emerald-700 dark:text-emerald-300" : ""}>
                              {opt}{i === q.correctAnswer ? " (Correct)" : ""}
                            </li>
                          ))}
                        </ul>
                        {q.explanation && <p className="mt-1 italic text-slate-500 dark:text-slate-400">{q.explanation}</p>}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </section>
        )}

        {/* Main Lesson Edit Form */}
        <form onSubmit={handleSave} className="space-y-6 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm dark:border-white/10 dark:bg-slate-800 sm:p-8">
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-sm font-bold text-slate-700 dark:text-slate-200">
              Lesson title *
              <input required maxLength={200} value={title} onChange={(e) => setTitle(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-normal text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white" />
            </label>
            <label className="block text-sm font-bold text-slate-700 dark:text-slate-200">
              Category / Subject *
              <input required maxLength={100} list="edit-lesson-categories" value={subject} onChange={(e) => setSubject(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-normal text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white" />
              <datalist id="edit-lesson-categories">
                {categories.map((c) => <option key={c.id} value={c.name} />)}
              </datalist>
            </label>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-sm font-bold text-slate-700 dark:text-slate-200">
              Difficulty
              <select value={difficulty} onChange={(e) => setDifficulty(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-normal text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white">
                <option value="beginner">Beginner</option>
                <option value="intermediate">Intermediate</option>
                <option value="advanced">Advanced</option>
              </select>
            </label>
            <label className="block text-sm font-bold text-slate-700 dark:text-slate-200">
              Status
              <select value={isPublished ? "PUBLISHED" : "DRAFT"} onChange={(e) => setIsPublished(e.target.value === "PUBLISHED")} className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-normal text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white">
                <option value="PUBLISHED">Published</option>
                <option value="DRAFT">Draft</option>
              </select>
            </label>
          </div>

          <label className="block text-sm font-bold text-slate-700 dark:text-slate-200">
            Summary
            <input maxLength={500} value={summary} onChange={(e) => setSummary(e.target.value)} className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-normal text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white" />
          </label>

          <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 dark:border-white/10 dark:bg-slate-900/50">
            {(() => {
              const activePreset = parseCoverPreset(coverImageUrl);
              const isUploadedImage = Boolean(coverImageUrl && !activePreset);
              const selectedColor: CoverColorKey | "auto" = activePreset?.color ?? "auto";
              const selectedPattern: CoverPatternKey | "auto" = activePreset?.pattern ?? "auto";
              return (
                <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
                  <div className="relative aspect-[16/9] w-full shrink-0 overflow-hidden rounded-xl border border-slate-200 dark:border-white/10 sm:w-56">
                    <LessonCoverHeader
                      title={title || "Lesson Title"}
                      categoryName={subject || "General"}
                      categoryColor={null}
                      coverImageUrl={coverImageUrl}
                    />
                  </div>
                  <div className="min-w-0 flex-1 space-y-3">
                    <div>
                      <p className="text-sm font-bold text-slate-800 dark:text-slate-100">Card Cover Style</p>
                      <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                        Pick a color theme and pattern, leave on Auto, or upload your own PNG, JPG, or WebP cover image.
                      </p>
                    </div>

                    <div className="space-y-1.5">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">Color</p>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setCoverError("");
                            setCoverImageUrl(formatCoverPreset("auto", selectedPattern));
                          }}
                          className={`rounded-full border px-2.5 py-1 text-[11px] font-bold transition ${
                            !isUploadedImage && selectedColor === "auto"
                              ? "border-teal-600 bg-teal-50 text-teal-800 dark:border-teal-400 dark:bg-teal-400/20 dark:text-teal-200"
                              : "border-slate-300 bg-white text-slate-600 hover:bg-slate-50 dark:border-white/15 dark:bg-slate-800 dark:text-slate-300"
                          }`}
                        >
                          Auto
                        </button>
                        {COVER_COLORS.map((c) => {
                          const active = !isUploadedImage && selectedColor === c.key;
                          return (
                            <button
                              key={c.key}
                              type="button"
                              title={c.label}
                              aria-label={`${c.label} color`}
                              onClick={() => {
                                setCoverError("");
                                setCoverImageUrl(formatCoverPreset(c.key, selectedPattern));
                              }}
                              className={`h-6 w-6 rounded-full border-2 transition ${
                                active
                                  ? "scale-110 border-slate-900 ring-2 ring-teal-500/50 dark:border-white"
                                  : "border-white/70 hover:scale-105 dark:border-slate-900"
                              }`}
                              style={{ backgroundColor: c.hex }}
                            />
                          );
                        })}
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">Pattern</p>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setCoverError("");
                            setCoverImageUrl(formatCoverPreset(selectedColor, "auto"));
                          }}
                          className={`rounded-full border px-2.5 py-1 text-[11px] font-bold transition ${
                            !isUploadedImage && selectedPattern === "auto"
                              ? "border-teal-600 bg-teal-50 text-teal-800 dark:border-teal-400 dark:bg-teal-400/20 dark:text-teal-200"
                              : "border-slate-300 bg-white text-slate-600 hover:bg-slate-50 dark:border-white/15 dark:bg-slate-800 dark:text-slate-300"
                          }`}
                        >
                          Auto
                        </button>
                        {COVER_PATTERNS.map((p) => {
                          const active = !isUploadedImage && selectedPattern === p.key;
                          return (
                            <button
                              key={p.key}
                              type="button"
                              onClick={() => {
                                setCoverError("");
                                setCoverImageUrl(formatCoverPreset(selectedColor, p.key));
                              }}
                              className={`rounded-full border px-2.5 py-1 text-[11px] font-bold transition ${
                                active
                                  ? "border-teal-600 bg-teal-50 text-teal-800 dark:border-teal-400 dark:bg-teal-400/20 dark:text-teal-200"
                                  : "border-slate-300 bg-white text-slate-600 hover:bg-slate-50 dark:border-white/15 dark:bg-slate-800 dark:text-slate-300"
                              }`}
                            >
                              {p.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-teal-600 bg-teal-50 px-3 py-1.5 text-xs font-bold text-teal-800 transition hover:bg-teal-100 dark:border-teal-400/30 dark:bg-teal-400/10 dark:text-teal-200">
                        {coverUploading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
                        {coverUploading ? "Uploading..." : isUploadedImage ? "Replace image" : "Upload cover"}
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp,image/gif"
                          className="hidden"
                          disabled={coverUploading}
                          onChange={async (e) => {
                            const file = e.target.files?.[0];
                            e.target.value = "";
                            if (!file) return;
                            setCoverError("");
                            setCoverUploading(true);
                            try {
                              const dataUrl = await compressImageFileToDataUrl(file, 1200);
                              setCoverImageUrl(dataUrl);
                            } catch (err) {
                              setCoverError(err instanceof Error ? err.message : "Could not load image.");
                            } finally {
                              setCoverUploading(false);
                            }
                          }}
                        />
                      </label>
                      {coverImageUrl && (
                        <button
                          type="button"
                          onClick={() => {
                            setCoverImageUrl(null);
                            setCoverError("");
                          }}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-white/15 dark:bg-slate-800 dark:text-slate-200"
                        >
                          <Trash2 className="h-3.5 w-3.5 text-red-500" /> Reset to Auto
                        </button>
                      )}
                    </div>
                    {coverError && <p className="text-xs font-semibold text-red-600 dark:text-red-300">{coverError}</p>}
                  </div>
                </div>
              );
            })()}
          </div>

          <div>
            <p className="text-sm font-bold text-slate-700 dark:text-slate-200">Assign to Classroom(s)</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {classrooms.map((c) => {
                const checked = classroomIds.includes(c.id);
                return (
                  <label key={c.id} className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold dark:border-white/10 dark:bg-slate-900">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        setClassroomIds((curr) =>
                          checked ? curr.filter((x) => x !== c.id) : [...curr, c.id],
                        )
                      }
                    />
                    <span>{c.name} ({c.subject})</span>
                  </label>
                );
              })}
            </div>
          </div>

          {/* Presentation Slides Preview (read-only deck viewer; no individual slide editor) */}
          {slides.length > 0 && (
            <div className="space-y-3 rounded-2xl border border-teal-200 bg-teal-50/40 p-4 dark:border-teal-500/30 dark:bg-teal-950/20 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-black text-slate-900 dark:text-white">
                    Presentation Slides ({slides.length})
                  </h2>
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    Shown above lesson panels in Student View and Print/PDF.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSlides([])}
                  className="inline-flex items-center gap-1 rounded-xl border border-rose-200 bg-white px-3 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-50 dark:border-rose-500/30 dark:bg-slate-900 dark:text-rose-300 dark:hover:bg-rose-950/40"
                >
                  <Trash2 className="h-3.5 w-3.5" /> Remove Slides
                </button>
              </div>
              <LessonSlideDeck lessonTitle={title || "Presentation Slides"} slides={slides} />
            </div>
          )}

          {/* Lesson Panels Editor */}
          <div className="space-y-4 rounded-2xl border border-slate-200 bg-slate-50/70 p-4 dark:border-white/10 dark:bg-white/[0.03] sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-black text-slate-900 dark:text-white">Lesson Panels ({panels.length})</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Add, insert before or after, edit, reorder, clear, or delete panels. Newly added panels can switch
                  type until content is added; existing panels keep their type.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 rounded-xl bg-teal-700 px-3 py-1.5 text-xs font-black text-white">
                  <Plus className="h-3.5 w-3.5" /> Panel
                </span>
                <button
                  type="button"
                  onClick={() => addPanel("markdown")}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-white/15 dark:bg-slate-900 dark:text-slate-200"
                >
                  Mark Down
                </button>
                <button
                  type="button"
                  onClick={() => addPanel("richtext")}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-white/15 dark:bg-slate-900 dark:text-slate-200"
                >
                  Rich Text
                </button>
                <button
                  type="button"
                  onClick={() => addPanel("html")}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-300 bg-white px-3 py-1.5 text-xs font-bold text-indigo-700 hover:bg-indigo-50 dark:border-indigo-400/30 dark:bg-slate-900 dark:text-indigo-300"
                >
                  <Code2 className="h-3.5 w-3.5" /> HTML
                </button>
                <button
                  type="button"
                  onClick={() => addPanel("attachment")}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-teal-600 bg-white px-3 py-1.5 text-xs font-bold text-teal-800 hover:bg-teal-50 dark:border-teal-400/30 dark:bg-slate-900 dark:text-teal-200"
                >
                  <Paperclip className="h-3.5 w-3.5" /> Attachment
                </button>
                <button
                  type="button"
                  onClick={() => addPanel("url")}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-sky-500 bg-white px-3 py-1.5 text-xs font-bold text-sky-700 hover:bg-sky-50 dark:border-sky-400/30 dark:bg-slate-900 dark:text-sky-300"
                >
                  <Globe className="h-3.5 w-3.5" /> URL
                </button>
              </div>
            </div>

            {panels.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500 dark:border-white/15 dark:bg-slate-900 dark:text-slate-400">
                No panels yet. Use the + Panel buttons above to add Mark Down, Rich Text, HTML, Attachment, or URL panels.
              </div>
            ) : (
              <div className="space-y-4">
                {panels.map((panel, index) => {
                  const isPreview = Boolean(previewPanelIds[panel.id]);
                  const isNewPanel = !existingPanelIds.has(panel.id);
                  const hasContent = panelHasContent(panel);
                  const canSwitchType = isNewPanel && !hasContent;
                  const typeLabel = panelTypeLabel(panel.panelType);
                  const typeSwitchTitle = !isNewPanel
                    ? "Panel type cannot be changed for existing panels."
                    : hasContent
                      ? "Clear this panel's content to switch its type."
                      : "Switch panel type before adding content.";

                  return (
                    <div
                      key={panel.id}
                      className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-white/10 dark:bg-slate-900"
                    >
                      {/* Panel Header & Reorder/Delete Controls */}
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3 dark:border-white/10">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-black text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                            Panel {index + 1}
                          </span>
                          {isNewPanel && (
                            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-800 dark:bg-amber-400/15 dark:text-amber-300">
                              New
                            </span>
                          )}
                          {isNewPanel ? (
                            <select
                              aria-label={`Panel ${index + 1} type`}
                              value={panel.panelType}
                              disabled={!canSwitchType}
                              title={typeSwitchTitle}
                              onChange={(e) =>
                                switchPanelType(panel.id, e.target.value as LessonPanelType)
                              }
                              className={`rounded-full border px-2.5 py-1 text-xs font-bold outline-none transition ${
                                canSwitchType
                                  ? "cursor-pointer border-teal-300 bg-teal-50 text-teal-800 hover:border-teal-400 dark:border-teal-400/30 dark:bg-teal-400/10 dark:text-teal-200"
                                  : "cursor-not-allowed border-slate-200 bg-slate-100 text-slate-500 dark:border-white/10 dark:bg-slate-800 dark:text-slate-400"
                              }`}
                            >
                              {PANEL_TYPE_OPTIONS.map((option) => (
                                <option key={option.value} value={option.value}>
                                  {option.label}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <span className="rounded-full bg-teal-100 px-2.5 py-0.5 text-xs font-bold text-teal-800 dark:bg-teal-400/15 dark:text-teal-300">
                              {typeLabel}
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          {(panel.panelType === "markdown" || panel.panelType === "richtext" || panel.panelType === "html") && (
                            <button
                              type="button"
                              onClick={() =>
                                setPreviewPanelIds((curr) => ({ ...curr, [panel.id]: !curr[panel.id] }))
                              }
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-white/15 dark:text-slate-200"
                            >
                              {panel.panelType === "html" ? (
                                isPreview ? <Code2 className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />
                              ) : (
                                <Eye className="h-3.5 w-3.5" />
                              )}
                              {panel.panelType === "html"
                                ? isPreview
                                  ? "Edit HTML"
                                  : "Run & View"
                                : isPreview
                                  ? "Edit"
                                  : "Preview"}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => insertPanel(panel.id, "before", panel.panelType)}
                            title="Insert a new panel before this panel"
                            className="inline-flex items-center gap-1 rounded-lg border border-teal-200 px-2.5 py-1 text-xs font-bold text-teal-800 hover:bg-teal-50 dark:border-teal-400/30 dark:text-teal-200 dark:hover:bg-teal-400/10"
                          >
                            <Plus className="h-3.5 w-3.5" /> Insert Before
                          </button>
                          <button
                            type="button"
                            onClick={() => insertPanel(panel.id, "after", panel.panelType)}
                            title="Insert a new panel after this panel"
                            className="inline-flex items-center gap-1 rounded-lg border border-teal-200 px-2.5 py-1 text-xs font-bold text-teal-800 hover:bg-teal-50 dark:border-teal-400/30 dark:text-teal-200 dark:hover:bg-teal-400/10"
                          >
                            <Plus className="h-3.5 w-3.5" /> Insert After
                          </button>
                          <button
                            type="button"
                            disabled={!panel.content && !panel.attachment}
                            onClick={() => clearPanel(panel.id)}
                            title="Clear panel content"
                            className="inline-flex items-center gap-1 rounded-lg border border-amber-200 px-2.5 py-1 text-xs font-bold text-amber-800 hover:bg-amber-50 disabled:opacity-35 dark:border-amber-300/30 dark:text-amber-200 dark:hover:bg-amber-300/10"
                          >
                            <Eraser className="h-3.5 w-3.5" /> Clear
                          </button>
                          <button
                            type="button"
                            disabled={index === 0}
                            onClick={() => movePanel(index, -1)}
                            title="Move panel up"
                            className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50 disabled:opacity-35 dark:border-white/15 dark:text-slate-300"
                          >
                            <ArrowUp className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={index === panels.length - 1}
                            onClick={() => movePanel(index, 1)}
                            title="Move panel down"
                            className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50 disabled:opacity-35 dark:border-white/15 dark:text-slate-300"
                          >
                            <ArrowDown className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => deletePanel(panel.id)}
                            title="Delete panel"
                            className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2.5 py-1 text-xs font-bold text-red-700 hover:bg-red-50 dark:border-red-300/30 dark:text-red-300"
                          >
                            <Trash2 className="h-3.5 w-3.5" /> Delete
                          </button>
                        </div>
                      </div>

                      {isNewPanel && (
                        <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                          {canSwitchType
                            ? "New panel: you can switch its type until you add content."
                            : "Panel type is locked. Use Clear to remove this panel's content if you need to switch types."}
                        </p>
                      )}

                      {/* Caption Input */}
                      <label className="block text-xs font-bold text-slate-600 dark:text-slate-300">
                        Panel Caption (optional)
                        <input
                          maxLength={300}
                          value={panel.caption}
                          onChange={(e) => updatePanel(panel.id, { caption: e.target.value })}
                          placeholder="Add a heading or caption for this panel..."
                          className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-normal text-slate-900 dark:border-white/10 dark:bg-slate-800 dark:text-white"
                        />
                      </label>

                      {/* Mark Down Panel Editor */}
                      {panel.panelType === "markdown" && (
                        isPreview ? (
                          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-white/10 dark:bg-slate-800/60">
                            {panel.content.trim() ? (
                              <LessonPanelContent panel={panel} />
                            ) : (
                              <p className="text-sm italic text-slate-500 dark:text-slate-400">Empty panel</p>
                            )}
                          </div>
                        ) : (
                          <div className="space-y-2">
                            <div className="flex flex-wrap items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 p-1.5 dark:border-white/10 dark:bg-slate-800">
                              <button
                                type="button"
                                onClick={() => applyMarkdownFormat(panel.id, "bold")}
                                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-bold text-slate-700 hover:bg-white dark:text-slate-200 dark:hover:bg-slate-700"
                              >
                                <Bold className="h-3.5 w-3.5" /> Bold
                              </button>
                              <button
                                type="button"
                                onClick={() => applyMarkdownFormat(panel.id, "italic")}
                                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-bold text-slate-700 hover:bg-white dark:text-slate-200 dark:hover:bg-slate-700"
                              >
                                <Italic className="h-3.5 w-3.5" /> Italic
                              </button>
                              <button
                                type="button"
                                onClick={() => applyMarkdownFormat(panel.id, "heading")}
                                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-bold text-slate-700 hover:bg-white dark:text-slate-200 dark:hover:bg-slate-700"
                              >
                                <Heading2 className="h-3.5 w-3.5" /> Heading
                              </button>
                              <button
                                type="button"
                                onClick={() => applyMarkdownFormat(panel.id, "list")}
                                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-bold text-slate-700 hover:bg-white dark:text-slate-200 dark:hover:bg-slate-700"
                              >
                                <List className="h-3.5 w-3.5" /> List
                              </button>
                              <button
                                type="button"
                                onClick={() => applyMarkdownFormat(panel.id, "linebreak")}
                                title="Insert a line break at cursor"
                                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-bold text-slate-700 hover:bg-white dark:text-slate-200 dark:hover:bg-slate-700"
                              >
                                <CornerDownLeft className="h-3.5 w-3.5" /> Line Break
                              </button>
                              <span className="mx-1 hidden h-4 w-px bg-slate-300 dark:bg-white/15 sm:inline-block" aria-hidden="true" />
                              <span className="px-1 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                                Templates:
                              </span>
                              <button
                                type="button"
                                onClick={() => applyTemplate(panel.id, "table")}
                                title="Insert a Markdown table template"
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-bold text-slate-700 hover:border-teal-300 hover:bg-teal-50 hover:text-teal-800 dark:border-white/10 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-teal-400/40 dark:hover:bg-teal-400/10 dark:hover:text-teal-200"
                              >
                                <Table2 className="h-3.5 w-3.5" /> Table
                              </button>
                              <button
                                type="button"
                                onClick={() => applyMarkdownFormat(panel.id, "code")}
                                title="Insert a code block (or inline code when single-line text is selected)"
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-bold text-slate-700 hover:border-teal-300 hover:bg-teal-50 hover:text-teal-800 dark:border-white/10 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-teal-400/40 dark:hover:bg-teal-400/10 dark:hover:text-teal-200"
                              >
                                <Code2 className="h-3.5 w-3.5" /> Code Block
                              </button>
                              <button
                                type="button"
                                onClick={() => applyTemplate(panel.id, "flashcards")}
                                title={panel.content.trim() ? "Append another flash card template" : "Insert Flash Cards template (sets caption to include 'Flash Cards')"}
                                className="inline-flex items-center gap-1 rounded-lg border border-teal-200 bg-white px-2 py-1 text-xs font-bold text-teal-800 hover:bg-teal-50 dark:border-teal-400/30 dark:bg-slate-900 dark:text-teal-200 dark:hover:bg-teal-400/10"
                              >
                                <Layers className="h-3.5 w-3.5" /> Flash Cards
                              </button>
                              <button
                                type="button"
                                onClick={() => applyTemplate(panel.id, "quiz")}
                                title={panel.content.trim() ? "Append another quiz question template" : "Insert Quick Quiz template (sets caption to include 'Quiz')"}
                                className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-white px-2 py-1 text-xs font-bold text-indigo-700 hover:bg-indigo-50 dark:border-indigo-400/30 dark:bg-slate-900 dark:text-indigo-300 dark:hover:bg-indigo-400/10"
                              >
                                <ListChecks className="h-3.5 w-3.5" /> Quiz
                              </button>
                            </div>
                            <textarea
                              ref={(el) => {
                                markdownTextareaRefs.current[panel.id] = el;
                              }}
                              rows={7}
                              value={panel.content}
                              onChange={(e) => updatePanel(panel.id, { content: e.target.value })}
                              placeholder="Write Markdown content (**bold**, *italic*, headings, lists, tables, and ```code``` blocks), or use a template above..."
                              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-xs leading-relaxed text-slate-900 dark:border-white/10 dark:bg-slate-800 dark:text-white"
                            />
                          </div>
                        )
                      )}

                      {/* Rich Text WYSIWYG Panel Editor */}
                      {panel.panelType === "richtext" && (
                        isPreview ? (
                          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-white/10 dark:bg-slate-800/60">
                            <LessonPanelContent panel={panel} />
                          </div>
                        ) : (
                          <RichTextWysiwygEditor
                            value={panel.content}
                            onChange={(html) => updatePanel(panel.id, { content: html })}
                          />
                        )
                      )}

                      {/* URL Panel Editor */}
                      {panel.panelType === "url" && (
                        <div className="space-y-3">
                          <label className="block text-xs font-bold text-slate-600 dark:text-slate-300">
                            Resource URL
                            <input
                              type="url"
                              value={panel.content}
                              onChange={(e) => updatePanel(panel.id, { content: e.target.value })}
                              placeholder="https://example.com or https://www.youtube.com/watch?v=..."
                              className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-normal text-slate-900 dark:border-white/10 dark:bg-slate-800 dark:text-white"
                            />
                          </label>
                          {panel.content.trim() && (
                            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-white/10 dark:bg-slate-800/60">
                              <LessonPanelContent panel={panel} />
                            </div>
                          )}
                        </div>
                      )}

                      {/* HTML Editor Panel */}
                      {panel.panelType === "html" && (
                        isPreview ? (
                          <iframe
                            title={panel.caption || `HTML Panel ${index + 1}`}
                            sandbox="allow-scripts allow-forms allow-modals allow-popups"
                            srcDoc={panel.content}
                            className="h-[520px] w-full rounded-xl border border-slate-200 bg-white dark:border-white/10"
                          />
                        ) : (
                          <textarea
                            rows={10}
                            value={panel.content}
                            onChange={(e) => updatePanel(panel.id, { content: e.target.value })}
                            placeholder="<div>Write HTML, CSS, and JavaScript here, then click Run & View...</div>"
                            className="w-full rounded-xl border border-slate-300 bg-slate-950 px-3.5 py-2.5 font-mono text-xs leading-relaxed text-slate-100 dark:border-white/10"
                          />
                        )
                      )}

                      {/* Attachment Panel */}
                      {panel.panelType === "attachment" && (
                        <div className="space-y-3">
                          <div className="flex flex-wrap items-center gap-3">
                            <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-teal-600 bg-teal-50 px-3.5 py-2 text-xs font-bold text-teal-800 hover:bg-teal-100 dark:border-teal-400/30 dark:bg-teal-400/10 dark:text-teal-200">
                              {uploadingPanelId === panel.id ? (
                                <Loader2 className="h-4 w-4 animate-spin" />
                              ) : (
                                <Upload className="h-4 w-4" />
                              )}
                              {panel.attachment ? "Replace Attached File" : "Upload File (PPT/PPTX, DOC/DOCX, PDF, Image, HTML)"}
                              <input
                                type="file"
                                accept=".ppt,.pptx,.pps,.ppsx,.potx,.odp,.doc,.docx,.pdf,.png,.jpg,.jpeg,.gif,.webp,.svg,.html,.htm"
                                onChange={(e) => {
                                  const f = e.target.files?.[0];
                                  void handleAttachmentUpload(panel.id, f);
                                  e.target.value = "";
                                }}
                                className="hidden"
                              />
                            </label>
                            {panel.attachment && (
                              <>
                                <span className="inline-flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400">
                                  <FileText className="h-3.5 w-3.5" /> {panel.attachment.fileName}
                                </span>
                                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-white/15 dark:bg-slate-900 dark:text-slate-200">
                                  <input
                                    type="checkbox"
                                    checked={panel.attachment.allowDownload !== false}
                                    onChange={(e) => {
                                      const allowed = e.target.checked;
                                      setPanels((curr) =>
                                        curr.map((item) =>
                                          item.id === panel.id && item.attachment
                                            ? {
                                                ...item,
                                                attachment: {
                                                  ...item.attachment,
                                                  allowDownload: allowed,
                                                },
                                              }
                                            : item,
                                        ),
                                      );
                                    }}
                                    className="h-3.5 w-3.5 rounded border-slate-300 text-teal-700 focus:ring-teal-600"
                                  />
                                  Allow download
                                </label>
                              </>
                            )}
                          </div>

                          {panelUploadErrors[panel.id] && (
                            <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700 dark:border-red-300/20 dark:bg-red-950/40 dark:text-red-200">
                              {panelUploadErrors[panel.id]}
                            </p>
                          )}

                          {panel.attachment && (
                            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-white/10 dark:bg-slate-800/60">
                              <LessonPanelContent panel={panel} />
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="flex flex-wrap justify-end gap-3 border-t border-slate-200 pt-4 dark:border-white/10">
            <Link
              href="/tutor/lessons/management"
              className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-sm font-bold text-slate-700 hover:bg-slate-50 dark:border-white/15 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              Cancel
            </Link>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-xl bg-teal-700 px-5 py-2.5 text-sm font-bold text-white hover:bg-teal-800 disabled:opacity-50"
            >
              <Save className="h-4 w-4" /> {saving ? "Saving…" : "Save changes"}
            </button>
          </div>
        </form>
      </div>
    </main>
  );
}
