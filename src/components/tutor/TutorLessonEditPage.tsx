"use client";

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
  Download,
  Eraser,
  Eye,
  FileText,
  Globe,
  Heading2,
  Italic,
  Link2,
  List,
  ListOrdered,
  Loader2,
  MoveHorizontal,
  Paperclip,
  Play,
  Plus,
  Save,
  Sparkles,
  Trash2,
  Underline,
  Upload,
  X,
} from "lucide-react";
import ThemeToggle from "@/components/ThemeToggle";
import LessonRichText from "@/components/LessonRichText";
import { LessonPanelContent } from "@/components/LessonPanelView";
import { downloadLessonSlidesPptx, type LessonSlideItem } from "@/lib/pptx-export";
import type { LessonPanel, LessonPanelType } from "@/lib/lesson-panels";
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
  classroomIds: string[];
  slides: LessonSlideItem[];
  panels: LessonPanel[];
};

type Props = {
  initialLesson: InitialLesson;
  classrooms: ClassroomOption[];
  categories: CategoryOption[];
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

export default function TutorLessonEditPage({ initialLesson, classrooms, categories }: Props) {
  const router = useRouter();
  const [title, setTitle] = useState(initialLesson.title);
  const [subject, setSubject] = useState(initialLesson.subject);
  const [summary, setSummary] = useState(initialLesson.summary);
  const [difficulty, setDifficulty] = useState(initialLesson.difficulty || "beginner");
  const [isPublished, setIsPublished] = useState(initialLesson.isPublished);
  const [classroomIds, setClassroomIds] = useState<string[]>(initialLesson.classroomIds);
  const [slides, setSlides] = useState<LessonSlideItem[]>(initialLesson.slides);
  const [panels, setPanels] = useState<LessonPanel[]>(
    initialLesson.panels.length > 0
      ? initialLesson.panels
      : [{ id: `panel-${Date.now()}`, panelType: "richtext", caption: "", content: initialLesson.content || "" }],
  );
  const [previewPanelIds, setPreviewPanelIds] = useState<Record<string, boolean>>({});
  const [uploadingPanelId, setUploadingPanelId] = useState<string | null>(null);
  const [panelUploadErrors, setPanelUploadErrors] = useState<Record<string, string>>({});
  const [wideWidth, setWideWidth] = useState(false);

  // Additional AI resource generation state
  const [showGenPanel, setShowGenPanel] = useState(false);
  const [genFormats, setGenFormats] = useState<string[]>(["SHORT_LESSON", "SLIDES", "CODE_EXAMPLES"]);
  const [genPrompt, setGenPrompt] = useState("");
  const [genSupplied, setGenSupplied] = useState("");
  const [genFiles, setGenFiles] = useState<File[]>([]);
  const [genSlideCount, setGenSlideCount] = useState(3);
  const [genCodeCount, setGenCodeCount] = useState(2);

  const [genDraftLesson, setGenDraftLesson] = useState<GeneratedShortLesson | null>(null);
  const [genDraftSlides, setGenDraftSlides] = useState<GeneratedSlide[]>([]);
  const [genDraftCode, setGenDraftCode] = useState<GeneratedCodeExample[]>([]);
  const [hasGenDraft, setHasGenDraft] = useState(false);

  const [saving, setSaving] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  function toggleGenFormat(fmt: string) {
    setGenFormats((curr) =>
      curr.includes(fmt) ? (curr.length > 1 ? curr.filter((f) => f !== fmt) : curr) : [...curr, fmt],
    );
  }

  function addPanel(panelType: LessonPanelType) {
    const id = `panel-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setPanels((curr) => [
      ...curr,
      {
        id,
        panelType,
        caption: "",
        content: panelType === "html" ? STARTER_HTML : "",
      },
    ]);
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

  function appendMarkdownSnippet(panelId: string, snippet: string) {
    setPanels((curr) =>
      curr.map((p) => {
        if (p.id !== panelId) return p;
        const prefix = p.content && !p.content.endsWith("\n") ? "\n" : "";
        return { ...p, content: `${p.content}${prefix}${snippet}` };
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
      const response = await fetch(`/api/tutor/lessons/${initialLesson.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim(),
          subject: subject.trim(),
          summary: summary.trim(),
          difficulty,
          isPublished,
          classroomIds,
          slides,
          panels,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not save lesson.");
      setNotice("Lesson panels and changes saved.");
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
        .filter((p) => p.panelType === "richtext")
        .map((p) => p.content)
        .join("\n\n")
        .slice(0, 4000);

      const formData = new FormData();
      formData.append("topic", title.trim() || subject.trim() || "Lesson");
      formData.append("subject", subject.trim() || title.trim());
      formData.append("difficulty", difficulty);
      formData.append("instructions", genPrompt || `Generate additional resources expanding on "${title.trim()}".`);
      formData.append("suppliedMaterials", [existingText, genSupplied].filter(Boolean).join("\n\n"));
      formData.append("formats", JSON.stringify(genFormats));
      formData.append("slideCount", String(genSlideCount));
      formData.append("codeExampleCount", String(genCodeCount));
      for (const f of genFiles) {
        formData.append("files", f);
      }

      const response = await fetch("/api/tutor/lessons/generate", {
        method: "POST",
        body: formData,
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not generate additional resources.");

      const gen = data.generated;
      setGenDraftLesson(gen.shortLesson ?? null);
      setGenDraftSlides(Array.isArray(gen.slides) ? gen.slides : []);
      setGenDraftCode(Array.isArray(gen.codeExamples) ? gen.codeExamples : []);
      setHasGenDraft(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not generate additional resources.");
    } finally {
      setGenerating(false);
    }
  }

  function appendGeneratedToLesson() {
    const newPanels: LessonPanel[] = [];

    if (genDraftLesson && genDraftLesson.sections.length > 0) {
      genDraftLesson.sections.forEach((sec, idx) => {
        if (!sec.body.trim()) return;
        newPanels.push({
          id: `gen-sec-${Date.now()}-${idx}`,
          panelType: "richtext",
          caption: sec.heading.trim(),
          content: sec.body.trim(),
        });
      });
    }

    if (genDraftCode.length > 0) {
      genDraftCode.forEach((ex, idx) => {
        const parts: string[] = [];
        if (ex.code.trim()) {
          parts.push(`\`\`\`${ex.language || "javascript"}\n${ex.code.trim()}\n\`\`\``);
        }
        if (ex.explanation.trim()) {
          parts.push(ex.explanation.trim());
        }
        if (parts.length > 0) {
          newPanels.push({
            id: `gen-code-${Date.now()}-${idx}`,
            panelType: "richtext",
            caption: ex.title.trim() || `Code Example ${idx + 1}`,
            content: parts.join("\n\n"),
          });
        }
      });
    }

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
    setShowGenPanel(false);
    setNotice("Generated resources appended as panels/slides below. Click Save changes to persist.");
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
              <Link
                href={`/lessons/${initialLesson.urlKey}`}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-white/15 dark:bg-slate-800 dark:text-slate-200"
              >
                <Eye className="h-4 w-4" /> Student View
              </Link>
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
                  Generate extra sections, slides, or code examples to append as panels to this lesson.
                </p>
              </div>
              <button type="button" onClick={() => setShowGenPanel(false)} aria-label="Close generator"><X className="h-5 w-5" /></button>
            </div>

            <form onSubmit={handleGenerateAdditional} className="space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                {[
                  { key: "SHORT_LESSON", label: "Lesson Sections" },
                  { key: "SLIDES", label: "Slides" },
                  { key: "CODE_EXAMPLES", label: "Code Examples" },
                ].map((item) => {
                  const active = genFormats.includes(item.key);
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
                {genFormats.includes("SLIDES") && (
                  <label className="ml-2 inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 dark:text-slate-300">
                    Slides:
                    <input
                      type="number"
                      min={1}
                      max={10}
                      value={genSlideCount}
                      onChange={(e) => setGenSlideCount(Math.max(1, Math.min(10, Number(e.target.value) || 3)))}
                      className="w-14 rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs dark:border-white/10 dark:bg-slate-900 dark:text-white"
                    />
                  </label>
                )}
                {genFormats.includes("CODE_EXAMPLES") && (
                  <label className="ml-2 inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 dark:text-slate-300">
                    Code examples:
                    <input
                      type="number"
                      min={1}
                      max={6}
                      value={genCodeCount}
                      onChange={(e) => setGenCodeCount(Math.max(1, Math.min(6, Number(e.target.value) || 2)))}
                      className="w-14 rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs dark:border-white/10 dark:bg-slate-900 dark:text-white"
                    />
                  </label>
                )}
              </div>

              <textarea
                rows={3}
                value={genPrompt}
                onChange={(e) => setGenPrompt(e.target.value)}
                placeholder="What additional examples, slides, or explanations should AI generate for this lesson?"
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white"
              />

              <textarea
                rows={2}
                value={genSupplied}
                onChange={(e) => setGenSupplied(e.target.value)}
                placeholder="Optional: paste additional reference notes…"
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white"
              />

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

          {/* Lesson Panels Editor */}
          <div className="space-y-4 rounded-2xl border border-slate-200 bg-slate-50/70 p-4 dark:border-white/10 dark:bg-white/[0.03] sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-black text-slate-900 dark:text-white">Lesson Panels ({panels.length})</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Add, edit, reorder, clear, or delete Markdown, Rich Text, HTML, File Attachment, or URL panels.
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
                  const typeLabel =
                    panel.panelType === "markdown"
                      ? "Mark Down"
                      : panel.panelType === "html"
                        ? "HTML"
                        : panel.panelType === "attachment"
                          ? "Attachment"
                          : panel.panelType === "url"
                            ? "URL"
                            : "Rich Text";

                  return (
                    <div
                      key={panel.id}
                      className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-white/10 dark:bg-slate-900"
                    >
                      {/* Panel Header & Reorder/Delete Controls */}
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3 dark:border-white/10">
                        <div className="flex items-center gap-2">
                          <span className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-black text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                            Panel {index + 1}
                          </span>
                          <span className="rounded-full bg-teal-100 px-2.5 py-0.5 text-xs font-bold text-teal-800 dark:bg-teal-400/15 dark:text-teal-300">
                            {typeLabel}
                          </span>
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
                            <LessonRichText content={panel.content || "*Empty panel*"} />
                          </div>
                        ) : (
                          <div className="space-y-2">
                            <div className="flex flex-wrap items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 p-1.5 dark:border-white/10 dark:bg-slate-800">
                              <button
                                type="button"
                                onClick={() => appendMarkdownSnippet(panel.id, "**bold text**")}
                                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-bold text-slate-700 hover:bg-white dark:text-slate-200 dark:hover:bg-slate-700"
                              >
                                <Bold className="h-3.5 w-3.5" /> Bold
                              </button>
                              <button
                                type="button"
                                onClick={() => appendMarkdownSnippet(panel.id, "*italic text*")}
                                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-bold text-slate-700 hover:bg-white dark:text-slate-200 dark:hover:bg-slate-700"
                              >
                                <Italic className="h-3.5 w-3.5" /> Italic
                              </button>
                              <button
                                type="button"
                                onClick={() => appendMarkdownSnippet(panel.id, "## Section Heading\n")}
                                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-bold text-slate-700 hover:bg-white dark:text-slate-200 dark:hover:bg-slate-700"
                              >
                                <Heading2 className="h-3.5 w-3.5" /> Heading
                              </button>
                              <button
                                type="button"
                                onClick={() => appendMarkdownSnippet(panel.id, "- List item\n")}
                                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-bold text-slate-700 hover:bg-white dark:text-slate-200 dark:hover:bg-slate-700"
                              >
                                <List className="h-3.5 w-3.5" /> List
                              </button>
                              <button
                                type="button"
                                onClick={() => appendMarkdownSnippet(panel.id, "```javascript title=\"Code caption\"\n// code here\n```\n")}
                                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-bold text-slate-700 hover:bg-white dark:text-slate-200 dark:hover:bg-slate-700"
                              >
                                <Code2 className="h-3.5 w-3.5" /> Code Block
                              </button>
                            </div>
                            <textarea
                              rows={7}
                              value={panel.content}
                              onChange={(e) => updatePanel(panel.id, { content: e.target.value })}
                              placeholder="Write Markdown content (**bold**, *italic*, headings, lists, and ```code``` blocks)..."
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
                              <span className="inline-flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400">
                                <FileText className="h-3.5 w-3.5" /> {panel.attachment.fileName}
                              </span>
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

          {/* Presentation Slides Editor */}
          <div className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-4 dark:border-white/10 dark:bg-white/[0.03]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-bold text-slate-800 dark:text-white">Presentation Slides ({slides.length})</p>
              <div className="flex flex-wrap gap-2">
                {slides.length > 0 && (
                  <button
                    type="button"
                    onClick={() => void downloadLessonSlidesPptx(title.trim() || "Lesson Slides", slides)}
                    className="inline-flex items-center gap-1 rounded-lg border border-teal-700 bg-white px-2.5 py-1 text-xs font-bold text-teal-800 hover:bg-teal-50 dark:border-teal-300/40 dark:bg-slate-900 dark:text-teal-200"
                  >
                    <Download className="h-3.5 w-3.5" /> Download .pptx
                  </button>
                )}
                <button
                  type="button"
                  onClick={() =>
                    setSlides((curr) => [
                      ...curr,
                      { id: `slide_${Date.now()}`, title: `Slide ${curr.length + 1}`, bulletPoints: ["Key point"], speakerNotes: "" },
                    ])
                  }
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-white/15 dark:bg-slate-900 dark:text-slate-200"
                >
                  <Plus className="h-3.5 w-3.5" /> Add slide
                </button>
              </div>
            </div>

            {slides.map((slide, idx) => (
              <div key={slide.id ?? idx} className="space-y-2 rounded-xl border border-slate-200 bg-white p-3 dark:border-white/10 dark:bg-slate-900">
                <div className="flex items-center justify-between gap-2">
                  <input
                    value={slide.title}
                    onChange={(e) =>
                      setSlides((curr) => curr.map((s, i) => (i === idx ? { ...s, title: e.target.value } : s)))
                    }
                    className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold dark:border-white/10 dark:bg-slate-800 dark:text-white"
                  />
                  <button
                    type="button"
                    onClick={() => setSlides((curr) => curr.filter((_, i) => i !== idx))}
                    className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2 py-1 text-xs font-bold text-red-700 hover:bg-red-50 dark:border-red-300/30 dark:text-red-300"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Remove
                  </button>
                </div>
                <textarea
                  rows={2}
                  value={slide.bulletPoints.join("\n")}
                  onChange={(e) =>
                    setSlides((curr) =>
                      curr.map((s, i) => (i === idx ? { ...s, bulletPoints: e.target.value.split("\n") } : s)),
                    )
                  }
                  placeholder="One bullet point per line"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs dark:border-white/10 dark:bg-slate-800 dark:text-white"
                />
                <input
                  value={slide.speakerNotes ?? ""}
                  onChange={(e) =>
                    setSlides((curr) => curr.map((s, i) => (i === idx ? { ...s, speakerNotes: e.target.value } : s)))
                  }
                  placeholder="Speaker notes (optional)"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs dark:border-white/10 dark:bg-slate-800 dark:text-white"
                />
              </div>
            ))}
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

          <div className="flex justify-end gap-3 border-t border-slate-200 pt-4 dark:border-white/10">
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
