"use client";

/*
 * Change history
 * - 2026-12-16: Application steps and use cases are loaded, previewed, edited, kept, and saved by admin lesson dialogs; prompt drafting is no longer started automatically.
 * - 2026-12-15: Learner-course draft previews omit whitespace-only lesson paragraphs instead of rendering empty preview panels.
 * - 2026-12-14: The lesson content editor leaves out a stored disclaimer paragraph (the lesson view shows it), so saving removes it from the lesson text; deep-dive indexes are shifted to match.
 * - 2026-12-13: The edit dialog shows the lesson ID under its title through the Shell subtitle prop.
 * - 2026-12-13: The lesson View dialog passes showLessonId to LessonReader, so admins see the lesson ID as in the lesson explorer. The dialog is admin-only.
 * - 2026-12-12: The built-in design grid is hidden until "Select Built-in Design" is clicked; the button toggles it.
 * - 2026-12-12: The enhancement preview compares the existing and new lesson content, key takeaways, and quiz side by side; the admin keeps either version per section before applying.
 */

import { useEffect, useRef, useState, type ReactNode } from "react";
import { GitMerge, Pencil, X, LoaderCircle, Sparkles, CheckCircle2 } from "lucide-react";
import { builtinIllustration, isSafeSvg, lessonSupportingDiagram, svgDataUrl } from "@/lib/presentation";
import { DEEP_DIVE_CONTENT_TYPE, parseDeepDiveContent, type DeepDive } from "@/lib/deep-dives";
import LearnMore from "@/components/LearnMore";
import LessonReader from "@/components/LessonReader";
import { ImageGenerationProgress, useElapsedSeconds } from "@/components/admin/ImageGenerationProgress";
import ActiveModelNote from "@/components/admin/ActiveModelNote";
import type { DraftLesson } from "@/lib/learner-draft";
import { confirmGenerationCredits } from "@/lib/generation-credits";
import { isDisclaimerParagraph } from "@/lib/content-disclaimers";

type Quiz = { question: string; options: string[]; correctAnswer: number };
type RawContent = { type: string; content: string };
type LessonDetail = { id: string; title: string; description?: string | null; estimatedMinutes?: number; headerSource?: string | null; category?: { id: string; name: string; color?: string | null }; contents?: Array<RawContent & { id: string }>; headerPromptDraft?: string | null; visualPromptDraft?: string | null };
type BuiltinDesign = { id: string; svg: string; source: string; categoryId: string | null };
type Parsed = { source: string; paragraphs: string[]; application: string[]; useCases: string[]; takeaways: string[]; quiz: Quiz | null; visual: string | null; header: string | null; illustrations: string[]; deepDives: DeepDive[] };
type LessonEnhancement = {
  paragraphs: string[];
  application: string[];
  useCases: string[];
  keyTakeaways: string[];
  quiz: Quiz;
  deepDives: DeepDive[];
  visualSvg: string | null;
  headerSvg: string | null;
};
type ImageKind = "header" | "visual";
export type ImageSource = "new" | "existing";
// Lesson parts the admin can keep from the saved lesson or replace with the new draft, using the same new/existing choice as images.
type ContentKind = "paragraphs" | "application" | "keyTakeaways" | "quiz";
type EnhancementPreview = LessonEnhancement & { lessonTitle: string; generatorModel: string; reviewModel: string; visualCleared: boolean; headerUse: ImageSource; visualUse: ImageSource; contentUse: Record<ContentKind, ImageSource> };
type SavedLessonParts = { paragraphs: string[]; application: string[]; useCases: string[]; takeaways: string[]; quiz: Quiz | null; deepDives: DeepDive[] };
// null = the built-in design grid is hidden (the default).
type HeaderMode = "builtin" | "generate" | null;
export function parseLessonContents(contents: RawContent[] = []): Parsed {
  const parsed: Parsed = { source: "", paragraphs: [], application: [], useCases: [], takeaways: [], quiz: null, visual: null, header: null, illustrations: [], deepDives: [] };
  // Older lessons store the disclaimer as their first text row. It is shown by the lesson view, so it is left out of the editor, and deep-dive indexes are shifted to match the remaining paragraphs.
  let seenText = false;
  let leadingDisclaimer = 0;
  for (const item of contents) {
    if (item.type === "source") parsed.source = item.content;
    else if (item.type === "text") {
      if (!seenText && isDisclaimerParagraph(item.content)) leadingDisclaimer = 1;
      seenText = true;
      if (!isDisclaimerParagraph(item.content)) parsed.paragraphs.push(item.content);
    }
    else if (item.type === "visual") parsed.visual = item.content;
    else if (item.type === "illustration") parsed.illustrations.push(item.content);
    else if (item.type === "header") parsed.header = item.content;
    else if (item.type === DEEP_DIVE_CONTENT_TYPE) {
      const dive = parseDeepDiveContent(item.content);
      if (dive) parsed.deepDives.push(dive);
    }
    else if (item.type === "takeaways") parsed.takeaways = safeParse<string[]>(item.content, []);
    else if (item.type === "application") {
      const stored = safeParse<{ application?: unknown; useCases?: unknown }>(item.content, {});
      parsed.application = cleanStrings(stored.application, 3);
      parsed.useCases = cleanStrings(stored.useCases, 3);
    }
    else if (item.type === "quiz") parsed.quiz = safeParse<Quiz | null>(item.content, null);
  }
  if (leadingDisclaimer) parsed.deepDives = parsed.deepDives.map((dive) => ({ ...dive, paragraphIndex: dive.paragraphIndex - leadingDisclaimer }));
  return parsed;
}

function safeParse<T>(value: string, fallback: T): T {
  try { return JSON.parse(value) as T; } catch { return fallback; }
}

/** Extracts a bounded list of non-empty strings from stored lesson JSON. */
function cleanStrings(value: unknown, max: number): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string" && item.trim().length > 0).map((item) => item.trim()).slice(0, max) : [];
}

async function fetchLesson(id: string): Promise<LessonDetail> {
  const response = await fetch(`/api/lessons/${id}`);
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "Could not load the lesson");
  return data.lesson as LessonDetail;
}

function Panel({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3">
      <h3 className="text-sm font-semibold uppercase tracking-wide text-slate-700 dark:text-slate-500">{title}</h3>
      {children}
    </section>
  );
}

/** Read-only quiz with the correct option highlighted. */
function QuizSummary({ quiz }: { quiz: Quiz }) {
  return (
    <div className="space-y-2">
      <p className="font-medium">{quiz.question}</p>
      <ol className="list-decimal space-y-1 pl-5">
        {quiz.options.map((o, i) => <li key={i} className={i === quiz.correctAnswer ? "font-semibold text-teal-900" : ""}>{o}</li>)}
      </ol>
    </div>
  );
}

function LessonBody({ parsed, title, categoryColor, hideMissingHeader = false }: { parsed: Parsed; title: string; categoryColor?: string | null; hideMissingHeader?: boolean }) {
  const headerSvg = parsed.header ?? (hideMissingHeader ? null : builtinIllustration(title, categoryColor));
  return (
    <div className="space-y-5 text-sm text-slate-700">
      {headerSvg && (
        <Panel title="Card header image">
          <div className="aspect-video w-full overflow-hidden rounded-2xl bg-slate-950"><img src={svgDataUrl(headerSvg)} alt={`Card header image for ${title}`} className="h-full w-full rounded-2xl object-fill" /></div>
          {!parsed.header && <p className="text-xs text-slate-600 dark:text-slate-400">Built-in card art; no header image is saved.</p>}
        </Panel>
      )}
      <Panel title="Lesson content">
        {parsed.paragraphs.length ? parsed.paragraphs.map((p, i) => (
          <div key={i}>
            <p className="leading-relaxed">{p}</p>
            <LearnMore items={parsed.deepDives.filter((dive) => dive.paragraphIndex === i)} />
          </div>
        )) : <p className="text-slate-600 dark:text-slate-400">No lesson content.</p>}
      </Panel>
      {parsed.visual && (
        <Panel title="Content illustration">
          <img src={svgDataUrl(parsed.visual)} alt="Content illustration" className="max-h-64 w-full rounded-xl border border-slate-200 bg-white object-contain p-2" />
        </Panel>
      )}
      {(parsed.application.length > 0 || parsed.useCases.length > 0) && (
        <Panel title="Application">
          <ApplicationSummary application={parsed.application} useCases={parsed.useCases} />
        </Panel>
      )}
      <Panel title="Key takeaways">
        {parsed.takeaways.length ? <ul className="list-disc space-y-1 pl-5">{parsed.takeaways.map((t, i) => <li key={i}>{t}</li>)}</ul> : <p className="text-slate-600 dark:text-slate-400">No takeaways.</p>}
      </Panel>
      <Panel title="Quiz">
        {parsed.quiz ? (
          <div className="space-y-2">
            <p className="font-medium">{parsed.quiz.question}</p>
            <ol className="list-decimal space-y-1 pl-5">
              {parsed.quiz.options.map((o, i) => <li key={i} className={i === parsed.quiz?.correctAnswer ? "font-semibold text-teal-900" : ""}>{o}</li>)}
            </ol>
          </div>
        ) : <p className="text-slate-600 dark:text-slate-400">No quiz.</p>}
      </Panel>
      {parsed.source && (
        <Panel title="Source">
          <p className="max-h-40 overflow-auto whitespace-pre-wrap rounded-lg bg-slate-50 p-3 text-sm">{parsed.source}</p>
        </Panel>
      )}
    </div>
  );
}

function Shell({ title, subtitle, onClose, children, footer, headerActions }: { title: string; subtitle?: string; onClose: () => void; children: React.ReactNode; footer?: React.ReactNode; headerActions?: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4" role="dialog" aria-modal="true" aria-label={title}>
      <div className="flex max-h-[90vh] w-full max-w-4xl flex-col rounded-2xl bg-violet-200 shadow-xl dark:bg-[var(--surface)]">
        <div className="flex items-center gap-3 border-b border-slate-200 px-5 py-3">
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-lg font-semibold text-slate-900">{title}</h2>
            {subtitle && <p className="select-all truncate font-mono text-sm text-slate-700">{subtitle}</p>}
          </div>
          {headerActions && <div className="flex flex-wrap items-center justify-end gap-2">{headerActions}</div>}
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-lg p-2 text-slate-600 dark:text-slate-500 hover:bg-slate-100"><X className="h-4 w-4" /></button>
        </div>
        <div className="flex-1 overflow-y-auto p-5">{children}</div>
        {footer && <div className="flex flex-wrap justify-end gap-2 border-t border-slate-200 px-5 py-3">{footer}</div>}
      </div>
    </div>
  );
}

function ImageControls({ title, hint, src, hasImage = src !== null, alt, emptyText, busyLabel, busy, onGenerate, onClear, generateLabel, prompt, onClearPrompt, children }: {
  title: string; hint: string; src: string | null; hasImage?: boolean; alt: string; emptyText: string; busyLabel: string; busy: boolean;
  onGenerate: () => void; onClear: () => void; generateLabel: string; prompt?: ReactNode; onClearPrompt?: () => void; children?: ReactNode;
}) {
  const elapsed = useElapsedSeconds(busy);
  return (
    <section className="space-y-2 rounded-2xl border border-slate-300 bg-white/60 p-4 dark:border-slate-600 dark:bg-white/[0.03]">
      <div>
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <h3 className="font-bold text-slate-900 dark:text-slate-100">{title}</h3>
          <ActiveModelNote role="image" />
        </div>
        <p className="text-xs text-slate-600 dark:text-slate-400">{hint}</p>
      </div>
      <div className="flex flex-wrap items-start gap-2">
        {prompt}
        <div className="mt-5 flex w-48 flex-col gap-2">
          <button type="button" onClick={onGenerate} disabled={busy} className="inline-flex items-center justify-center gap-2 rounded-lg border border-red-700 bg-red-600 px-3 py-1.5 text-sm font-medium text-white shadow-sm hover:bg-red-700 disabled:opacity-60">{busy ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}{busy ? busyLabel : generateLabel}</button>
          <div className="flex gap-2">{onClearPrompt && <button type="button" onClick={onClearPrompt} disabled={busy} className="flex-1 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50">Clear prompt</button>}<button type="button" onClick={onClear} disabled={busy || !hasImage} className="flex-1 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50">Clear image</button></div>
        </div>
      </div>
      {busy && <ImageGenerationProgress label={busyLabel} elapsed={elapsed} />}
      {src ? (
        <div className="mx-auto aspect-video w-full overflow-hidden rounded-2xl bg-slate-950"><img src={svgDataUrl(src)} alt={alt} className="h-full w-full rounded-2xl object-fill" /></div>
      ) : (
        <p className="rounded-xl bg-gray-50 px-4 py-3 text-gray-600">{emptyText}</p>
      )}
      {children}
    </section>
  );
}

export function ImageChoice({ label, existing, candidate, value, onChange }: { label: string; existing: string; candidate: string; value: ImageSource; onChange: (choice: ImageSource) => void }) {
  const options: [ImageSource, string, string][] = [["existing", "Existing image", existing], ["new", "New image", candidate]];
  return (
    <fieldset className="grid gap-3 sm:grid-cols-2">
      <legend className="sr-only">{label}</legend>
      {options.map(([choice, text, svg]) => (
        <label key={choice} className={`cursor-pointer space-y-2 rounded-xl border p-2 ${value === choice ? "border-violet-500 bg-violet-50 dark:bg-violet-300/10" : "border-slate-300 bg-white/60"}`}>
          <span className="flex items-center gap-2 text-sm font-medium"><input type="radio" name={label} checked={value === choice} onChange={() => onChange(choice)} />{text}</span>
          <div className="aspect-video w-full overflow-hidden rounded-lg bg-slate-950"><img src={svgDataUrl(svg)} alt={`${text} for ${label}`} className="h-full w-full rounded-lg object-fill" /></div>
        </label>
      ))}
    </fieldset>
  );
}

/** Side-by-side choice between the saved lesson part and the new draft. The saved column is disabled when the lesson has no such part. */
function SectionChoice({ label, existing, candidate, value, existingAvailable, onChange }: { label: string; existing: ReactNode; candidate: ReactNode; value: ImageSource; existingAvailable: boolean; onChange: (choice: ImageSource) => void }) {
  const columns: [ImageSource, string, string, ReactNode, boolean][] = [
    ["existing", "Existing lesson", "Keep existing", existing, existingAvailable],
    ["new", "New draft", "Use new draft", candidate, true],
  ];
  return (
    <fieldset className="grid gap-3 sm:grid-cols-2">
      <legend className="sr-only">{label}</legend>
      {columns.map(([choice, heading, radioText, content, available]) => (
        <label key={choice} className={`space-y-2 rounded-xl border p-3 ${available ? "cursor-pointer" : "cursor-not-allowed opacity-60"} ${value === choice ? "border-violet-500 bg-violet-50 dark:bg-violet-300/10" : "border-slate-300 bg-white/60"}`}>
          <span className="flex items-center gap-2 text-sm font-medium"><input type="radio" name={label} checked={value === choice} disabled={!available} onChange={() => onChange(choice)} />{available ? radioText : `${heading}: none saved`}</span>
          <div className="space-y-2 text-slate-700 dark:text-slate-200">{content}</div>
        </label>
      ))}
    </fieldset>
  );
}

function BuiltinHeaderGrid({ designs, categoryId, categoryName, selected, busy, onSelect }: {
  designs: BuiltinDesign[];
  categoryId?: string;
  categoryName?: string;
  selected: string;
  busy: boolean;
  onSelect: (design: string) => void;
}) {
  const related = categoryId ? designs.filter((design) => design.categoryId === categoryId) : [];
  const general = designs.filter((design) => !design.categoryId);
  const sections: Array<{ title: string; items: BuiltinDesign[] }> = [
    ...(related.length ? [{ title: categoryName || "Lesson category", items: related }] : []),
    ...(general.length && !related.length ? [{ title: "General", items: general }] : []),
    ...(general.length && related.length ? [{ title: "General", items: general }] : []),
  ];
  const renderDesign = (design: BuiltinDesign, index: number) => {
    const isSelected = selected === design.svg.trim();
    return (
      <button key={design.id || index} type="button" onClick={() => onSelect(design.svg)} disabled={busy} aria-pressed={isSelected} aria-label={`Built-in design ${index + 1}`}
        className={`overflow-hidden rounded-lg border bg-white p-1 disabled:opacity-60 ${isSelected ? "border-teal-600 ring-2 ring-teal-500" : "border-slate-300 hover:border-teal-500"}`}>
        <div className="aspect-video w-full overflow-hidden rounded-lg bg-slate-950"><img src={svgDataUrl(design.svg)} alt="" className="h-full w-full rounded-lg object-fill" /></div>
      </button>
    );
  };
  return (
    <div className="space-y-3">
      {sections.map((section) => (
        <div key={section.title} className="space-y-2">
          <p className="text-xs font-bold uppercase tracking-wide text-slate-600 dark:text-slate-400">{section.title}</p>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">{section.items.map(renderDesign)}</div>
        </div>
      ))}
    </div>
  );
}

function EnhancementPreviewBody({ enhancement, current, currentHeader, currentVisual, title, categoryId, categoryName, categoryColor, busy, builtinDesigns, headerMode, onHeaderMode, headerPrompt, onHeaderPrompt, visualPrompt, onVisualPrompt, onGenerate, onClear, onChoose, onChooseContent, onSelectBuiltin, textEditing, onTextChange }: {
  enhancement: EnhancementPreview; current: SavedLessonParts; currentHeader: string | null; currentVisual: string | null; title: string; categoryId?: string; categoryName?: string; categoryColor?: string | null; busy: ImageKind | null;
  builtinDesigns: BuiltinDesign[]; headerMode: HeaderMode; onHeaderMode: (mode: HeaderMode) => void; headerPrompt: string; onHeaderPrompt: (value: string) => void; visualPrompt: string; onVisualPrompt: (value: string) => void;
  onGenerate: (kind: ImageKind) => void; onClear: (kind: ImageKind) => void; onChoose: (kind: ImageKind, choice: ImageSource) => void; onChooseContent: (kind: ContentKind, choice: ImageSource) => void; onSelectBuiltin: (design: string) => void;
  textEditing: boolean; onTextChange: (patch: Partial<LessonEnhancement>) => void;
}) {
  const headerElapsed = useElapsedSeconds(busy === "header");
  const newHeader = enhancement.headerUse === "new" ? enhancement.headerSvg : null;
  const newVisual = enhancement.visualUse === "new" ? enhancement.visualSvg : null;
  const headerSrc = newHeader ?? currentHeader ?? builtinIllustration(title, categoryColor);
  const fallbackBuiltin = builtinDesigns.find((design) => design.categoryId === categoryId)?.svg
    ?? builtinDesigns.find((design) => !design.categoryId)?.svg
    ?? builtinDesigns[0]?.svg
    ?? "";
  const visualSrc = newVisual ?? (enhancement.visualCleared ? null : currentVisual);
  const field = "w-full rounded-lg border border-slate-300 bg-white p-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none dark:bg-[var(--muted-surface)] dark:text-[var(--foreground)]";
  return (
    <div className="space-y-5 text-sm">
      <p className="inline-flex items-center gap-2 text-sm font-extrabold uppercase tracking-[.15em] text-violet-900 dark:text-violet-300"><Sparkles className="h-4 w-4" />AI reviewed update</p>
      <p className="text-slate-700 dark:text-slate-500">Review this refreshed lesson before applying it to the published version.</p>
      <section className="space-y-2 rounded-2xl border border-slate-300 bg-white/60 p-4 dark:border-slate-600 dark:bg-white/[0.03]">
        <div>
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <h3 className="font-bold text-slate-900 dark:text-slate-100">Card header image</h3>
            <ActiveModelNote role="image" />
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-400">Shown on the lesson card in Explore and at the top of the lesson page. Saved when you click Apply reviewed update.</p>
        </div>
        <div className="flex flex-wrap items-start gap-2">
          <label className="flex min-w-[14rem] flex-1 flex-col space-y-1"><span className="text-xs font-medium text-slate-700 dark:text-slate-300">Custom header prompt (optional)</span>
            <textarea rows={2} className={`${field} min-h-[7rem] flex-1`} value={headerPrompt} onChange={(e) => onHeaderPrompt(e.target.value)} placeholder="Describe the header, or leave it blank to plan automatically when Generate is clicked." /></label>
          <div className="mt-5 flex w-48 flex-col gap-2">
            <button type="button" onClick={() => onHeaderMode(headerMode === "builtin" ? null : "builtin")} aria-pressed={headerMode === "builtin"} className={`rounded-lg border px-3 py-1.5 text-sm font-medium ${headerMode === "builtin" ? "border-violet-400 bg-violet-200 text-violet-900" : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"}`}>Select Built-in Design</button>
            <button type="button" onClick={() => { onHeaderMode("generate"); onGenerate("header"); }} disabled={busy !== null} aria-pressed={headerMode === "generate"} className="inline-flex items-center justify-center gap-2 rounded-lg border border-red-700 bg-red-600 px-3 py-1.5 text-sm font-medium text-white shadow-sm hover:bg-red-700 disabled:opacity-60">{busy === "header" ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}{busy === "header" ? "Generating header…" : "Generate"}</button>
            <div className="flex gap-2"><button type="button" onClick={() => onHeaderPrompt("")} disabled={busy !== null || !headerPrompt} className="flex-1 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50">Clear prompt</button><button type="button" onClick={() => onClear("header")} disabled={busy !== null || !fallbackBuiltin || headerSrc === fallbackBuiltin} className="flex-1 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50">Clear image</button></div>
          </div>
        </div>
                    {busy === "header" && <ImageGenerationProgress label="Generating header…" elapsed={headerElapsed} />}
        {headerMode === "builtin" && (
          <BuiltinHeaderGrid
            designs={builtinDesigns}
            categoryId={categoryId}
            categoryName={categoryName}
            selected={headerSrc}
            busy={busy !== null}
            onSelect={onSelectBuiltin}
          />
        )}
        <div className="mx-auto aspect-video w-full overflow-hidden rounded-2xl bg-slate-950"><img src={svgDataUrl(headerSrc)} alt={`Card header image for ${enhancement.lessonTitle}`} className="h-full w-full rounded-2xl object-fill" /></div>
        {enhancement.headerSvg && <ImageChoice label="Card header image" existing={currentHeader ?? builtinIllustration(title, categoryColor)} candidate={enhancement.headerSvg} value={enhancement.headerUse} onChange={(choice) => onChoose("header", choice)} />}
      </section>
      <Panel title="Lesson content">
        <SectionChoice label="Lesson content" value={enhancement.contentUse.paragraphs} existingAvailable={current.paragraphs.length > 0} onChange={(choice) => onChooseContent("paragraphs", choice)}
          existing={current.paragraphs.map((paragraph, index) => (
            <div key={`saved-${index}`} className="space-y-3">
              <p className="leading-7">{paragraph}</p>
              <LearnMore items={current.deepDives.filter((dive) => dive.paragraphIndex === index)} />
            </div>
          ))}
          candidate={enhancement.paragraphs.map((paragraph, index) => (
            <div key={`${index}-${paragraph}`} className="space-y-3">
              {textEditing ? (
                <textarea rows={5} aria-label={`Paragraph ${index + 1}`} className={field} value={paragraph} onChange={(e) => onTextChange({ paragraphs: enhancement.paragraphs.map((item, i) => (i === index ? e.target.value : item)) })} />
              ) : (
                <p className="leading-7">{paragraph}</p>
              )}
              <LearnMore items={enhancement.deepDives.filter((dive) => dive.paragraphIndex === index)} />
            </div>
          ))}
        />
      </Panel>
      <ImageControls
        title="Content illustration"
        hint="Shown inside the lesson content, next to the lesson content. Applied when you click Apply reviewed update."
        src={visualSrc}
        alt={`Content illustration for ${enhancement.lessonTitle}`}
        emptyText="No content illustration. Generate one from the proposed text, or leave it empty."
        prompt={<label className="flex min-w-[14rem] flex-1 flex-col space-y-1"><span className="text-xs font-medium text-slate-700 dark:text-slate-300">Custom illustration prompt (optional)</span>
          <textarea rows={2} className={`${field} min-h-[7rem] flex-1`} value={visualPrompt} onChange={(e) => onVisualPrompt(e.target.value)} placeholder="Describe the illustration, or leave it blank to plan automatically when Generate is clicked." /></label>}
        generateLabel="Generate"
        busyLabel="Generating illustration…"
        busy={busy === "visual"}
        onGenerate={() => onGenerate("visual")}
        onClear={() => onClear("visual")}
        onClearPrompt={() => onVisualPrompt("")}
      >
        {currentVisual && enhancement.visualSvg && <ImageChoice label="Content illustration" existing={currentVisual} candidate={enhancement.visualSvg} value={enhancement.visualUse} onChange={(choice) => onChoose("visual", choice)} />}
      </ImageControls>
      <Panel title="Application">
        <SectionChoice label="Application" value={enhancement.contentUse.application} existingAvailable={current.application.length > 0 || current.useCases.length > 0} onChange={(choice) => onChooseContent("application", choice)}
          existing={<ApplicationSummary application={current.application} useCases={current.useCases} />}
          candidate={textEditing ? (
            <div className="space-y-2">
              <label className="block space-y-1"><span>How to apply it today (one step per line)</span>
                <textarea rows={4} aria-label="Application steps, one per line" className={field} value={enhancement.application.join("\n")} onChange={(e) => onTextChange({ application: e.target.value.split("\n") })} />
              </label>
              <label className="block space-y-1"><span>Use cases (one per line)</span>
                <textarea rows={4} aria-label="Use cases, one per line" className={field} value={enhancement.useCases.join("\n")} onChange={(e) => onTextChange({ useCases: e.target.value.split("\n") })} />
              </label>
            </div>
          ) : (
            <ApplicationSummary application={enhancement.application} useCases={enhancement.useCases} />
          )}
        />
      </Panel>
      <Panel title="Key takeaways">
        <SectionChoice label="Key takeaways" value={enhancement.contentUse.keyTakeaways} existingAvailable={current.takeaways.length > 0} onChange={(choice) => onChooseContent("keyTakeaways", choice)}
          existing={<ul className="list-inside list-disc space-y-1">{current.takeaways.map((item, index) => <li key={`saved-${index}`}>{item}</li>)}</ul>}
          candidate={textEditing ? (
            <textarea rows={4} aria-label="Key takeaways, one per line" className={field} value={enhancement.keyTakeaways.join("\n")} onChange={(e) => onTextChange({ keyTakeaways: e.target.value.split("\n") })} />
          ) : (
            <ul className="list-inside list-disc space-y-1">{enhancement.keyTakeaways.map((item, index) => <li key={`${index}-${item}`}>{item}</li>)}</ul>
          )}
        />
      </Panel>
      <Panel title="Quiz preview">
        <SectionChoice label="Quiz" value={enhancement.contentUse.quiz} existingAvailable={current.quiz !== null} onChange={(choice) => onChooseContent("quiz", choice)}
          existing={current.quiz ? <QuizSummary quiz={current.quiz} /> : null}
          candidate={textEditing ? (
            <div className="space-y-2">
              <input aria-label="Quiz question" className={field} value={enhancement.quiz.question} onChange={(e) => onTextChange({ quiz: { ...enhancement.quiz, question: e.target.value } })} />
              <textarea rows={4} aria-label="Quiz options, one per line" className={field} value={enhancement.quiz.options.join("\n")} onChange={(e) => onTextChange({ quiz: { ...enhancement.quiz, options: e.target.value.split("\n") } })} />
              <label className="flex items-center gap-2 text-slate-700 dark:text-slate-200">Correct option number (1 = first line)
                <input type="number" min={1} max={Math.max(1, enhancement.quiz.options.length)} className={`${field} w-24`} value={enhancement.quiz.correctAnswer + 1} onChange={(e) => onTextChange({ quiz: { ...enhancement.quiz, correctAnswer: Math.max(0, Number(e.target.value) - 1) } })} />
              </label>
            </div>
          ) : (
            <QuizSummary quiz={enhancement.quiz} />
          )}
        />
      </Panel>
      <p className="text-sm text-gray-700 dark:text-gray-500">Drafted by {enhancement.generatorModel} and reviewed by {enhancement.reviewModel}. Pick the existing or new version of the lesson content, application, key takeaways, and quiz. Learn-more sections follow the lesson content choice. The card header image and content illustration keep their own choices above; the title, source, category, and learner progress are retained.</p>
    </div>
  );
}

/** Displays the two learner-facing parts stored in an application content row. */
function ApplicationSummary({ application, useCases }: { application: string[]; useCases: string[] }) {
  return (
    <div className="space-y-3">
      <div>
        <p className="font-semibold">How to apply it today</p>
        {application.length ? <ol className="list-inside list-decimal space-y-1">{application.map((item, index) => <li key={`${index}-${item}`}>{item}</li>)}</ol> : <p className="text-slate-500">No application steps.</p>}
      </div>
      <div>
        <p className="font-semibold">Use cases</p>
        {useCases.length ? <ul className="list-inside list-disc space-y-1">{useCases.map((item, index) => <li key={`${index}-${item}`}>{item}</li>)}</ul> : <p className="text-slate-500">No use cases.</p>}
      </div>
    </div>
  );
}

export function LessonViewDialog({ lessonId, onClose, onSaved, startEditing = false, hideMissingHeader = false }: { lessonId: string; onClose: () => void; onSaved: () => void; startEditing?: boolean; hideMissingHeader?: boolean }) {
  const [lesson, setLesson] = useState<LessonDetail | null>(null);
  const [parsed, setParsed] = useState<Parsed | null>(null);
  const [editing, setEditing] = useState(startEditing);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ paragraphs: "", application: "", useCases: "", takeaways: "", quizOn: false, question: "", options: "", correct: 0, visual: "", header: "" });
  const [version, setVersion] = useState(0);
  const [enhancing, setEnhancing] = useState(false);
  const [enhancement, setEnhancement] = useState<EnhancementPreview | null>(null);
  const [textEditing, setTextEditing] = useState(false);
  const [applying, setApplying] = useState(false);
  const [generatingVisual, setGeneratingVisual] = useState(false);
  const [generatingHeader, setGeneratingHeader] = useState(false);
  const headerElapsed = useElapsedSeconds(generatingHeader);
  const [builtinDesigns, setBuiltinDesigns] = useState<BuiltinDesign[]>([]);
  const [headerCandidate, setHeaderCandidate] = useState<{ existing: string; generated: string; choice: ImageSource } | null>(null);
  const [visualCandidate, setVisualCandidate] = useState<{ existing: string; generated: string; choice: ImageSource } | null>(null);
  const [headerMode, setHeaderMode] = useState<HeaderMode>(null);
  const [headerPrompt, setHeaderPrompt] = useState("");
  const [visualPrompt, setVisualPrompt] = useState("");
  const [imageBusy, setImageBusy] = useState<ImageKind | null>(null);
  const [notice, setNotice] = useState("");
  const promptsLoadedFor = useRef<string | null>(null);

  useEffect(() => {
    fetch("/api/admin/builtin-designs")
      .then((response) => response.json())
      .then((data) => { if (Array.isArray(data.designs)) setBuiltinDesigns(data.designs as BuiltinDesign[]); })
      .catch(() => setBuiltinDesigns([]));
  }, []);

  useEffect(() => {
    fetchLesson(lessonId).then((data) => {
      const p = parseLessonContents(data.contents);
      setLesson(data);
      setParsed(p);
      setForm({
        paragraphs: p.paragraphs.join("\n\n"),
        application: p.application.join("\n"),
        useCases: p.useCases.join("\n"),
        takeaways: p.takeaways.join("\n"),
        quizOn: Boolean(p.quiz),
        question: p.quiz?.question ?? "",
        options: p.quiz?.options.join("\n") ?? "",
        correct: p.quiz?.correctAnswer ?? 0,
        visual: p.visual ?? "",
        header: p.header ?? "",
      });
    }).catch((err: Error) => setError(err.message));
  }, [lessonId, version]);

  useEffect(() => {
    if (!lesson || !parsed || promptsLoadedFor.current === lessonId) return;
    promptsLoadedFor.current = lessonId;
    // Reuse saved drafts without making background model calls. Blank prompts are planned only when Generate is clicked.
    if (lesson.headerPromptDraft) setHeaderPrompt((current) => (current.trim() ? current : lesson.headerPromptDraft ?? ""));
    if (lesson.visualPromptDraft) setVisualPrompt((current) => (current.trim() ? current : lesson.visualPromptDraft ?? ""));
  }, [lesson, parsed, lessonId]);

  async function generateEnhancement() {
    if (!(await confirmGenerationCredits(["text", "image"]))) return;
    setEnhancing(true);
    setEnhancement(null);
    setTextEditing(false);
    setError("");
    setNotice("");
    try {
      const response = await fetch(`/api/admin/lessons/${lessonId}/enhance`, { method: "POST" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not generate an enhancement");
      const hasNewApplication = Array.isArray(data.enhancement.application) && data.enhancement.application.length > 0
        || Array.isArray(data.enhancement.useCases) && data.enhancement.useCases.length > 0;
      const hasExistingApplication = Boolean(parsed?.application.length || parsed?.useCases.length);
      setEnhancement({ ...data.enhancement, lessonTitle: lesson?.title ?? "Lesson", generatorModel: data.generatorModel, reviewModel: data.reviewModel, visualCleared: false, headerUse: data.enhancement.headerSvg ? "new" : "existing", visualUse: data.enhancement.visualSvg ? "new" : "existing", contentUse: { paragraphs: "new", application: hasNewApplication || !hasExistingApplication ? "new" : "existing", keyTakeaways: "new", quiz: "new" } });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not generate an enhancement");
    } finally {
      setEnhancing(false);
    }
  }

  async function regenerateImage(kind: ImageKind) {
    if (!enhancement) return;
    if (!(await confirmGenerationCredits(["text", "image"]))) return;
    setImageBusy(kind);
    setError("");
    try {
      const response = await fetch(kind === "header" ? `/api/admin/lessons/${lessonId}/header` : `/api/admin/lessons/${lessonId}/visual`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(kind === "header" ? { prompt: headerPrompt.trim() } : { paragraphs: enhancement.paragraphs, prompt: visualPrompt.trim() }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not generate the image");
      const svg = typeof data.svg === "string" ? data.svg : null;
      if (typeof data.statement === "string") {
        if (kind === "header") setHeaderPrompt(data.statement);
        else setVisualPrompt(data.statement);
      }
      setEnhancement((current) => current && (kind === "header"
        ? { ...current, headerSvg: svg, headerUse: svg ? "new" : "existing" }
        : { ...current, visualSvg: svg, visualCleared: false, visualUse: svg ? "new" : "existing" }));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not generate the image");
    } finally {
      setImageBusy(null);
    }
  }

  function editEnhancementText(patch: Partial<LessonEnhancement>) {
    setEnhancement((current) => current && { ...current, ...patch });
  }

  function chooseImage(kind: ImageKind, choice: ImageSource) {
    setEnhancement((current) => current && (kind === "header" ? { ...current, headerUse: choice } : { ...current, visualUse: choice }));
  }

  function chooseContent(kind: ContentKind, choice: ImageSource) {
    setEnhancement((current) => current && { ...current, contentUse: { ...current.contentUse, [kind]: choice } });
  }

  function selectBuiltinHeader(design: string) {
    setEnhancement((current) => current && { ...current, headerSvg: design, headerUse: "new" });
  }

  function clearImage(kind: ImageKind) {
    if (kind === "header") {
      const fallback = builtinDesigns.find((design) => design.categoryId === lesson?.category?.id)?.svg
        ?? builtinDesigns.find((design) => !design.categoryId)?.svg
        ?? builtinDesigns[0]?.svg;
      if (fallback) selectBuiltinHeader(fallback);
      return;
    }
    setEnhancement((current) => current && { ...current, visualSvg: null, visualCleared: true });
  }

  async function applyEnhancement() {
    if (!enhancement) return;
    // Kept parts are read from the saved lesson on the server, so only replaced parts are checked here.
    // The server drops blank items, which would shift paragraph and option numbers used by deep dives and the correct answer.
    const keep = {
      paragraphs: enhancement.contentUse.paragraphs === "existing",
      application: enhancement.contentUse.application === "existing",
      keyTakeaways: enhancement.contentUse.keyTakeaways === "existing",
      quiz: enhancement.contentUse.quiz === "existing",
    };
    const blankParagraphs = !keep.paragraphs && enhancement.paragraphs.some((item) => !item.trim());
    const blankQuiz = !keep.quiz && enhancement.quiz.options.some((item) => !item.trim());
    if (blankParagraphs || blankQuiz) {
      setError("Paragraphs and quiz options cannot be blank. Fill them in or edit the text before applying.");
      return;
    }
    setApplying(true);
    setError("");
    try {
      const response = await fetch(`/api/admin/lessons/${lessonId}/enhance`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          enhancement: { paragraphs: enhancement.paragraphs, application: enhancement.application, useCases: enhancement.useCases, keyTakeaways: enhancement.keyTakeaways, quiz: enhancement.quiz, deepDives: enhancement.deepDives, visualSvg: enhancement.visualUse === "new" ? enhancement.visualSvg : null, headerSvg: enhancement.headerUse === "new" ? enhancement.headerSvg : null },
          keep,
          clearVisual: enhancement.visualCleared,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not apply the update");
      setEnhancement(null);
      setHeaderPrompt("");
      setVisualPrompt("");
      setNotice(`“${enhancement.lessonTitle}” was updated.`);
      setVersion((v) => v + 1);
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not apply the update");
    } finally {
      setApplying(false);
    }
  }

  async function generateHeader() {
    if (!(await confirmGenerationCredits(["text", "image"]))) return;
    setGeneratingHeader(true);
    setError("");
    try {
      const response = await fetch(`/api/admin/lessons/${lessonId}/header`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: headerPrompt.trim() }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not generate a card header");
      setHeaderCandidate({ existing: form.header, generated: data.svg, choice: "new" });
      if (typeof data.statement === "string") setHeaderPrompt(data.statement);
      setForm((current) => ({ ...current, header: data.svg }));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not generate a card header");
    } finally {
      setGeneratingHeader(false);
    }
  }

  function chooseHeader(choice: ImageSource) {
    if (!headerCandidate) return;
    setHeaderCandidate({ ...headerCandidate, choice });
    setForm((current) => ({ ...current, header: choice === "new" ? headerCandidate.generated : headerCandidate.existing }));
  }

  async function generateVisual() {
    if (!(await confirmGenerationCredits(["text", "image"]))) return;
    setGeneratingVisual(true);
    setError("");
    try {
      const response = await fetch(`/api/admin/lessons/${lessonId}/visual`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: visualPrompt.trim() }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not generate a visual");
      const previous = form.visual.trim();
      setForm((current) => ({ ...current, visual: data.svg }));
      if (typeof data.statement === "string") setVisualPrompt(data.statement);
      setVisualCandidate(previous && data.svg ? { existing: previous, generated: data.svg, choice: "new" } : null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not generate a visual");
    } finally {
      setGeneratingVisual(false);
    }
  }

  function chooseVisual(choice: ImageSource) {
    if (!visualCandidate) return;
    setVisualCandidate({ ...visualCandidate, choice });
    setForm((current) => ({ ...current, visual: choice === "new" ? visualCandidate.generated : visualCandidate.existing }));
  }

  async function save() {
    setSaving(true);
    setError("");
    const options = form.options.split("\n").map((o) => o.trim()).filter(Boolean);
    const body = {
      paragraphs: form.paragraphs.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean),
      application: form.application.split("\n").map((item) => item.trim()).filter(Boolean),
      useCases: form.useCases.split("\n").map((item) => item.trim()).filter(Boolean),
      keyTakeaways: form.takeaways.split("\n").map((t) => t.trim()).filter(Boolean),
      quiz: form.quizOn ? { question: form.question.trim(), options, correctAnswer: form.correct } : null,
      visualSvg: form.visual.trim() ? form.visual.trim() : null,
      headerSvg: form.header.trim() ? form.header.trim() : null,
    };
    try {
      const response = await fetch(`/api/admin/lessons/${lessonId}/content`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not save");
      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save");
    } finally {
      setSaving(false);
    }
  }

  const field = "w-full rounded-lg border border-slate-300 bg-white p-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none dark:bg-[var(--muted-surface)] dark:text-[var(--foreground)]";
  const title = lesson ? lesson.title : "Lesson";

  if (editing) {
    const visualText = form.visual.trim();
    const visualSrc = visualText && isSafeSvg(visualText) ? visualText : null;
    const savedHeader = form.header.trim();
    const headerSrc = savedHeader || null;
    return (
      <Shell title={`Edit: ${title}`} subtitle={lesson ? `Lesson ID: ${lesson.id}` : undefined} onClose={onClose} headerActions={<ActiveModelNote role="text" />} footer={
        <>
          {error && <p className="mr-auto max-w-xl text-sm text-red-700">{error}</p>}
          <button type="button" onClick={() => setEditing(false)} className="rounded-lg px-4 py-2 text-sm text-slate-600 hover:bg-slate-100">Cancel</button>
          <button type="button" onClick={() => { setEditing(false); generateEnhancement(); }} disabled={saving || enhancing || !parsed} className="inline-flex items-center gap-2 rounded-lg border border-violet-400 bg-violet-200 px-4 py-2 dark:border-violet-300 dark:bg-violet-100 text-sm font-medium text-violet-900 hover:bg-violet-300 disabled:opacity-60">{enhancing ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}{enhancing ? "Enhancing…" : "Enhance"}</button>
          <button type="button" onClick={save} disabled={saving} className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white disabled:opacity-60">{saving ? "Saving…" : "Save changes"}</button>
        </>
      }>
        <div className="space-y-4 text-sm">
          <section className="space-y-2 rounded-2xl border border-slate-300 bg-white/60 p-4 dark:border-slate-600 dark:bg-white/[0.03]">
            <div>
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <h3 className="font-bold text-slate-900 dark:text-slate-100">Card header image</h3>
                <ActiveModelNote role="image" />
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400">Shown on the lesson card in Explore and at the top of the lesson page. Saved when you click Save changes.</p>
            </div>
            <div className="flex flex-wrap items-start gap-2">
              <label className="flex min-w-[14rem] flex-1 flex-col space-y-1"><span className="text-xs font-medium text-slate-700 dark:text-slate-300">Custom header prompt (optional)</span>
                <textarea rows={2} className={`${field} min-h-[7rem] flex-1`} value={headerPrompt} onChange={(e) => setHeaderPrompt(e.target.value)} placeholder="Describe the header, or leave it blank to plan automatically when Generate is clicked." /></label>
              <div className="mt-5 flex w-48 flex-col gap-2">
                <button type="button" onClick={() => setHeaderMode(headerMode === "builtin" ? null : "builtin")} aria-pressed={headerMode === "builtin"} className={`rounded-lg border px-3 py-1.5 text-sm font-medium ${headerMode === "builtin" ? "border-violet-400 bg-violet-200 text-violet-900" : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"}`}>Select Built-in Design</button>
                <button type="button" onClick={() => { setHeaderMode("generate"); generateHeader(); }} disabled={generatingHeader} aria-pressed={headerMode === "generate"} className={`inline-flex items-center justify-center gap-2 rounded-lg border border-red-700 bg-red-600 px-3 py-1.5 text-sm font-medium text-white shadow-sm hover:bg-red-700 disabled:opacity-60`}>{generatingHeader ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}{generatingHeader ? "Generating header…" : "Generate"}</button>
                <div className="flex gap-2"><button type="button" onClick={() => setHeaderPrompt("")} disabled={generatingHeader || !headerPrompt} className="flex-1 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50">Clear prompt</button><button type="button" onClick={() => { const fallback = builtinDesigns.find((design) => design.categoryId === lesson?.category?.id)?.svg ?? builtinDesigns.find((design) => !design.categoryId)?.svg ?? builtinDesigns[0]?.svg ?? ""; setForm({ ...form, header: fallback }); setHeaderCandidate(null); setError(""); }} disabled={generatingHeader || !builtinDesigns.length} className="flex-1 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50">Clear image</button></div>
              </div>
            </div>
                            {generatingHeader && <ImageGenerationProgress label="Generating header…" elapsed={headerElapsed} />}
            {headerMode === "builtin" && (
              <BuiltinHeaderGrid
                designs={builtinDesigns}
                categoryId={lesson?.category?.id}
                categoryName={lesson?.category?.name}
                selected={savedHeader ?? ""}
                busy={generatingHeader}
                onSelect={(design) => { setForm({ ...form, header: design }); setHeaderCandidate(null); setError(""); }}
              />
            )}
            {headerSrc ? (
              <div className="mx-auto aspect-video w-full overflow-hidden rounded-2xl bg-slate-950"><img src={svgDataUrl(headerSrc)} alt={`Card header image for ${title}`} className="h-full w-full rounded-2xl object-fill" /></div>
            ) : (
              <p className="rounded-xl bg-gray-50 px-4 py-3 text-gray-600">No card header image. Choose a built-in design or generate one.</p>
            )}
            {headerCandidate && <ImageChoice label="Card header image" existing={headerCandidate.existing || builtinIllustration(title, lesson?.category?.color)} candidate={headerCandidate.generated} value={headerCandidate.choice} onChange={chooseHeader} />}
            <p className="text-xs text-slate-600 dark:text-slate-400">{savedHeader ? "Click Save changes to keep this header." : "No header selected yet. Clear falls back to the first built-in design."}</p>
          </section>
          <label className="block space-y-1"><span className="font-medium">Lesson content <span className="font-normal text-slate-700 dark:text-slate-400">(separate paragraphs with a blank line)</span></span>
            <textarea rows={8} className={field} value={form.paragraphs} onChange={(e) => setForm({ ...form, paragraphs: e.target.value })} /></label>
          <ImageControls
            title="Content illustration"
            hint="Shown inside the lesson content, next to the lesson content. Saved when you click Save changes."
            src={visualSrc}
            hasImage={form.visual.trim() !== ""}
            alt="Lesson visual preview"
            emptyText={visualText ? "This visual cannot be displayed. Regenerate it, clear it, or edit the SVG code below." : "No content illustration. Generate one from the lesson text, or leave it empty."}
            prompt={<label className="flex min-w-[14rem] flex-1 flex-col space-y-1"><span className="text-xs font-medium text-slate-700 dark:text-slate-300">Custom illustration prompt (optional)</span>
              <textarea rows={2} className={`${field} min-h-[7rem] flex-1`} value={visualPrompt} onChange={(e) => setVisualPrompt(e.target.value)} placeholder="Describe the illustration, or leave it blank to plan automatically when Generate is clicked." /></label>}
            generateLabel="Generate"
            busyLabel="Generating illustration…"
            busy={generatingVisual}
            onGenerate={generateVisual}
            onClear={() => { setForm({ ...form, visual: "" }); setVisualCandidate(null); setError(""); }}
            onClearPrompt={() => setVisualPrompt("")}
          >
            {visualCandidate && <ImageChoice label="Content illustration" existing={visualCandidate.existing} candidate={visualCandidate.generated} value={visualCandidate.choice} onChange={chooseVisual} />}
            <details className="rounded-xl border border-slate-200 p-3">
              <summary className="cursor-pointer text-sm font-medium text-slate-600">Advanced: edit SVG code</summary>
              <textarea rows={5} className={`${field} mt-2 font-mono text-sm`} value={form.visual} onChange={(e) => setForm({ ...form, visual: e.target.value })} />
            </details>
          </ImageControls>
          {parsed?.illustrations.length ? (
            <section className="space-y-2 rounded-xl border border-slate-200 p-3">
              <p className="font-medium">Inline illustrations</p>
              <p className="text-xs text-slate-600 dark:text-slate-400">These sit between the lesson paragraphs. They are kept as they are when you save.</p>
              {parsed.illustrations.map((caption, index) => {
                const svg = lessonSupportingDiagram([caption], lesson?.category?.color);
                return (
                  <figure key={index} className="flex flex-col items-center gap-2">
                    {svg && <img src={svgDataUrl(svg)} alt={`Illustration: ${caption}`} className="max-h-48 w-full object-contain" />}
                    <figcaption className="text-center text-sm italic text-slate-700 dark:text-slate-400">{caption}</figcaption>
                  </figure>
                );
              })}
            </section>
          ) : null}
          <label className="block space-y-1"><span className="font-medium">How to apply it today <span className="font-normal text-slate-700 dark:text-slate-400">(one step per line)</span></span>
            <textarea rows={4} className={field} value={form.application} onChange={(e) => setForm({ ...form, application: e.target.value })} /></label>
          <label className="block space-y-1"><span className="font-medium">Use cases <span className="font-normal text-slate-700 dark:text-slate-400">(one per line)</span></span>
            <textarea rows={4} className={field} value={form.useCases} onChange={(e) => setForm({ ...form, useCases: e.target.value })} /></label>
          <label className="block space-y-1"><span className="font-medium">Key takeaways <span className="font-normal text-slate-700 dark:text-slate-400">(one per line)</span></span>
            <textarea rows={4} className={field} value={form.takeaways} onChange={(e) => setForm({ ...form, takeaways: e.target.value })} /></label>
          <div className="space-y-2 rounded-xl border border-slate-200 p-3">
            <label className="flex items-center gap-2 font-medium"><input type="checkbox" checked={form.quizOn} onChange={(e) => setForm({ ...form, quizOn: e.target.checked })} /> Include quiz</label>
            {form.quizOn && (
              <>
                <input className={field} placeholder="Question" value={form.question} onChange={(e) => setForm({ ...form, question: e.target.value })} />
                <textarea rows={4} className={field} placeholder="Options, one per line" value={form.options} onChange={(e) => setForm({ ...form, options: e.target.value })} />
                <label className="block space-y-1"><span>Correct option number (1 = first line)</span>
                  <input type="number" min={1} className={field} value={form.correct + 1} onChange={(e) => setForm({ ...form, correct: Math.max(0, Number(e.target.value) - 1) })} /></label>
              </>
            )}
          </div>
        </div>
      </Shell>
    );
  }

  if (enhancement) {
    return (
      <Shell title={`Review: ${title}`} onClose={onClose} footer={
        <>
          <button type="button" onClick={() => setEnhancement(null)} disabled={applying || imageBusy !== null} className="rounded-lg px-4 py-2 text-sm text-slate-600 hover:bg-slate-100 disabled:opacity-50">Keep existing lesson</button>
          <button type="button" onClick={() => setTextEditing((editingNow) => !editingNow)} disabled={applying || imageBusy !== null} aria-pressed={textEditing} className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50">{textEditing ? "Done editing text" : "Edit text"}</button>
          <button type="button" onClick={applyEnhancement} disabled={applying || imageBusy !== null} className="inline-flex items-center gap-2 rounded-lg bg-violet-700 px-4 py-2 text-sm font-medium text-white disabled:opacity-60">{applying ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}{applying ? "Applying update…" : "Apply reviewed update"}</button>
        </>
      }>
        {error && <p className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        <EnhancementPreviewBody
          enhancement={enhancement}
          current={{ paragraphs: parsed?.paragraphs ?? [], application: parsed?.application ?? [], useCases: parsed?.useCases ?? [], takeaways: parsed?.takeaways ?? [], quiz: parsed?.quiz ?? null, deepDives: parsed?.deepDives ?? [] }}
          currentHeader={parsed?.header ?? null}
          currentVisual={parsed?.visual ?? null}
          title={enhancement.lessonTitle}
          categoryId={lesson?.category?.id}
          categoryName={lesson?.category?.name}
          categoryColor={lesson?.category?.color}
          busy={imageBusy}
          builtinDesigns={builtinDesigns}
          headerMode={headerMode}
          onHeaderMode={setHeaderMode}
          headerPrompt={headerPrompt}
          onHeaderPrompt={setHeaderPrompt}
          visualPrompt={visualPrompt}
          onVisualPrompt={setVisualPrompt}
          onGenerate={regenerateImage}
          onClear={clearImage}
          onChoose={chooseImage}
          onChooseContent={chooseContent}
          onSelectBuiltin={selectBuiltinHeader}
          textEditing={textEditing}
          onTextChange={editEnhancementText}
        />
      </Shell>
    );
  }

  return (
    <Shell title={title} onClose={onClose} footer={
      <>
        <button type="button" onClick={onClose} className="rounded-lg px-4 py-2 text-sm text-slate-600 hover:bg-slate-100">Close</button>
        <button type="button" onClick={() => setEditing(true)} disabled={!parsed || enhancing} className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white disabled:opacity-60"><Pencil className="h-4 w-4" /> Edit content</button>
      </>
    }>
      {notice && <p className="mb-4 rounded-lg bg-emerald-200 p-3 text-sm text-emerald-900 dark:bg-emerald-100">{notice}</p>}
      {enhancing && (
        <div className="mb-4 flex items-center gap-3 rounded-lg border border-amber-400 bg-amber-200 p-3 dark:border-amber-300 dark:bg-amber-100 text-amber-900">
          <Sparkles className="h-4 w-4 shrink-0 animate-pulse" />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold">Enhancing “{title}”…</p>
            <p className="text-sm font-medium">Generating and reviewing the lesson, then preparing its images…</p>
          </div>
          <LoaderCircle className="h-5 w-5 shrink-0 animate-spin" />
        </div>
      )}
      {error && <p className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      {!parsed && !error && <LoaderCircle className="mx-auto h-6 w-6 animate-spin text-slate-600 dark:text-slate-400" />}
      {parsed && lesson && <LessonReader lesson={lesson} showLessonId hideMissingHeader={hideMissingHeader} />}
    </Shell>
  );
}

const draftField = "w-full rounded-lg border border-slate-300 bg-white p-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none dark:bg-[var(--muted-surface)] dark:text-[var(--foreground)]";

function splitBlocks(text: string): string[] {
  return text.split(/\n\s*\n/).map((item) => item.trim()).filter(Boolean);
}

function splitLines(text: string): string[] {
  return text.split("\n").map((item) => item.trim()).filter(Boolean);
}

/** Edits one lesson inside a learner's generated draft before it is approved. The draft is saved as JSON, not as published lessons. */
export function DraftLessonPreviewDialog({ lesson, headerSvg, onEdit, onClose }: {
  lesson: DraftLesson; headerSvg?: string | null; onEdit: () => void; onClose: () => void;
}) {
  return (
    <Shell
      title={`Preview · ${lesson.title}`}
      onClose={onClose}
      footer={<>
        <button type="button" onClick={onClose} className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">Close</button>
        <button type="button" onClick={onEdit} className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white"><Pencil className="h-4 w-4" />Edit content</button>
      </>}
    >
      <div className="space-y-4 text-sm">
        {headerSvg && (
          <div className="aspect-video w-full overflow-hidden rounded-2xl bg-slate-950"><img src={svgDataUrl(headerSvg)} alt={`Shared course header for ${lesson.title}`} className="h-full w-full rounded-2xl object-fill" /></div>
        )}
        {lesson.description && <p className="text-slate-700 dark:text-slate-200">{lesson.description}</p>}
        <section className="space-y-2 rounded-2xl border border-slate-300 bg-white/60 p-4 dark:border-slate-600 dark:bg-white/[0.03]">
          <h3 className="font-bold text-slate-900 dark:text-slate-100">Lesson content</h3>
          {lesson.paragraphs.filter((paragraph) => paragraph.trim().length > 0).map((paragraph, index) => <p key={`${index}-${paragraph}`} className="leading-7 text-slate-700 dark:text-slate-200">{paragraph.trim()}</p>)}
        </section>
        {(lesson.application?.length || lesson.useCases?.length) && (
          <section className="space-y-2 rounded-2xl border border-sky-300 bg-sky-50 p-4 dark:border-sky-300/20 dark:bg-sky-300/10">
            <h3 className="font-bold text-sky-950 dark:text-sky-200">Application</h3>
            <ApplicationSummary application={lesson.application ?? []} useCases={lesson.useCases ?? []} />
          </section>
        )}
        {lesson.keyTakeaways.length > 0 && (
          <section className="space-y-2 rounded-2xl border border-amber-300 bg-amber-50 p-4 dark:border-amber-300/20 dark:bg-amber-300/10">
            <h3 className="font-bold text-amber-900 dark:text-amber-200">Key takeaways</h3>
            <ul className="list-inside list-disc space-y-1 text-slate-700 dark:text-slate-200">{lesson.keyTakeaways.map((item, index) => <li key={`${index}-${item}`}>{item}</li>)}</ul>
          </section>
        )}
        {lesson.quiz[0] && (
          <section className="space-y-2 rounded-2xl border border-violet-300 bg-violet-50 p-4 dark:border-violet-300/20 dark:bg-violet-300/10">
            <h3 className="font-bold text-violet-900 dark:text-violet-200">Quiz</h3>
            <p className="font-medium text-slate-900 dark:text-white">{lesson.quiz[0].question}</p>
            <ol className="list-inside list-disc space-y-1 text-slate-700 dark:text-slate-200">{lesson.quiz[0].options.map((option, index) => <li key={`${index}-${option}`}>{String.fromCharCode(65 + index)}. {option}</li>)}</ol>
          </section>
        )}
      </div>
    </Shell>
  );
}

export function DraftLessonEditDialog({ submissionId, lessonIndex, lesson, categoryId, categoryName, headerSvg: savedHeaderSvg, startViewing = true, onClose, onSaved }: {
  submissionId: string; lessonIndex: number; lesson: DraftLesson; categoryId?: string; categoryName?: string; headerSvg?: string | null; startViewing?: boolean; onClose: () => void; onSaved: () => void;
}) {
  const [title, setTitle] = useState(lesson.title);
  const [description, setDescription] = useState(lesson.description ?? "");
  const [paragraphs, setParagraphs] = useState(lesson.paragraphs.join("\n\n"));
  const [application, setApplication] = useState((lesson.application ?? []).join("\n"));
  const [useCases, setUseCases] = useState((lesson.useCases ?? []).join("\n"));
  const [takeaways, setTakeaways] = useState(lesson.keyTakeaways.join("\n"));
  const [question, setQuestion] = useState(lesson.quiz[0]?.question ?? "");
  const [options, setOptions] = useState(lesson.quiz[0]?.options.join("\n") ?? "");
  const [correct, setCorrect] = useState(lesson.quiz[0]?.correctAnswer ?? 0);
  const [svg, setSvg] = useState<string | null>(lesson.svg);
  const [headerSvg, setHeaderSvg] = useState<string | null>(savedHeaderSvg ?? null);
  const [builtinDesigns, setBuiltinDesigns] = useState<BuiltinDesign[]>([]);
  const [headerMode, setHeaderMode] = useState<HeaderMode>(null);
  const [visualCandidate, setVisualCandidate] = useState<{ existing: string; generated: string; choice: ImageSource } | null>(null);
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [viewing, setViewing] = useState(startViewing);

  useEffect(() => {
    fetch("/api/admin/builtin-designs")
      .then((response) => response.json())
      .then((data) => { if (Array.isArray(data.designs)) setBuiltinDesigns(data.designs as BuiltinDesign[]); })
      .catch(() => setBuiltinDesigns([]));
  }, []);

  async function generateVisual() {
    if (!(await confirmGenerationCredits(["text", "image"]))) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`/api/admin/submissions/${submissionId}/lessons/${lessonIndex}/visual`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ paragraphs: splitBlocks(paragraphs) }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not generate the content illustration");
      const generated: string | null = data.svg || null;
      const previous = svg;
      setSvg(generated);
      setVisualCandidate(previous && generated ? { existing: previous, generated, choice: "new" } : null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not generate the content illustration");
    } finally {
      setBusy(false);
    }
  }

  function chooseVisual(choice: ImageSource) {
    if (!visualCandidate) return;
    setVisualCandidate({ ...visualCandidate, choice });
    setSvg(choice === "new" ? visualCandidate.generated : visualCandidate.existing);
  }

  async function save() {
    setSaving(true);
    setError("");
    try {
      const response = await fetch(`/api/admin/submissions/${submissionId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "updateLesson",
          lessonIndex,
          lessonTitle: lesson.title,
          lesson: {
            title: title.trim(),
            description: description.trim(),
            paragraphs: splitBlocks(paragraphs),
            application: splitLines(application),
            useCases: splitLines(useCases),
            keyTakeaways: splitLines(takeaways),
            quiz: [{ question: question.trim(), options: splitLines(options), correctAnswer: correct }, ...lesson.quiz.slice(1)],
            svg,
            headerSvg,
          },
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not save this lesson");
      setViewing(true);
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save this lesson");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Shell
      title={`${viewing ? "Preview" : "Edit content"} · ${lesson.title}`}
      onClose={onClose}
      footer={<>
        {viewing ? (
          <>
            <button type="button" onClick={onClose} className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">Close</button>
            <button type="button" onClick={() => setViewing(false)} disabled={busy} className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white disabled:opacity-60"><Pencil className="h-4 w-4" />Edit content</button>
          </>
        ) : (
          <>
            <button type="button" onClick={() => setViewing(true)} className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">Cancel</button>
            <button type="button" onClick={save} disabled={saving || busy} className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white disabled:opacity-60">{saving ? "Saving…" : "Save changes"}</button>
          </>
        )}
      </>}
    >
      <div className="space-y-4 text-sm">
        {error && <p className="rounded-lg bg-rose-100 px-3 py-2 text-rose-900">{error}</p>}
        {viewing ? (
          <>
            {headerSvg && (
              <div className="aspect-video w-full overflow-hidden rounded-2xl bg-slate-950"><img src={svgDataUrl(headerSvg)} alt="Shared course header" className="h-full w-full rounded-2xl object-fill" /></div>
            )}
            <section className="space-y-2 rounded-2xl border border-slate-300 bg-white/60 p-4 dark:border-slate-600 dark:bg-white/[0.03]">
              <h3 className="font-bold text-slate-900 dark:text-slate-100">Lesson content</h3>
              {splitBlocks(paragraphs).map((paragraph, index) => <p key={`${index}-${paragraph}`} className="leading-7 text-slate-700 dark:text-slate-200">{paragraph}</p>)}
            </section>
            {(application.trim() || useCases.trim()) && (
              <section className="space-y-2 rounded-2xl border border-sky-300 bg-sky-50 p-4 dark:border-sky-300/20 dark:bg-sky-300/10">
                <h3 className="font-bold text-sky-950 dark:text-sky-200">Application</h3>
                <ApplicationSummary application={splitLines(application)} useCases={splitLines(useCases)} />
              </section>
            )}
            {takeaways.trim() && (
              <section className="space-y-2 rounded-2xl border border-amber-300 bg-amber-50 p-4 dark:border-amber-300/20 dark:bg-amber-300/10">
                <h3 className="font-bold text-amber-900 dark:text-amber-200">Key takeaways</h3>
                <ul className="list-inside list-disc space-y-1 text-slate-700 dark:text-slate-200">{splitLines(takeaways).map((item, index) => <li key={`${index}-${item}`}>{item}</li>)}</ul>
              </section>
            )}
            {question.trim() && (
              <section className="space-y-2 rounded-2xl border border-violet-300 bg-violet-50 p-4 dark:border-violet-300/20 dark:bg-violet-300/10">
                <h3 className="font-bold text-violet-900 dark:text-violet-200">Quiz</h3>
                <p className="font-medium text-slate-900 dark:text-white">{question}</p>
                <ol className="list-inside list-disc space-y-1 text-slate-700 dark:text-slate-200">{splitLines(options).map((option, index) => <li key={`${index}-${option}`}>{String.fromCharCode(65 + index)}. {option}</li>)}</ol>
              </section>
            )}
          </>
        ) : (
          <>
        <label className="block space-y-1"><span className="font-medium">Title</span>
          <input className={draftField} value={title} onChange={(e) => setTitle(e.target.value)} /></label>
        <label className="block space-y-1"><span className="font-medium">Description</span>
          <input className={draftField} value={description} onChange={(e) => setDescription(e.target.value)} /></label>
        <div className="flex justify-end">
          <button type="button" onClick={() => setHeaderMode(headerMode === "builtin" ? null : "builtin")} aria-pressed={headerMode === "builtin"} className={`rounded-lg border px-3 py-1.5 text-sm font-medium ${headerMode === "builtin" ? "border-violet-400 bg-violet-200 text-violet-900" : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"}`}>Select Built-in Design</button>
        </div>
        {(headerSvg || headerMode === "builtin") && (
          <section className="space-y-2 rounded-2xl border border-slate-300 bg-white/60 p-4 dark:border-slate-600 dark:bg-white/[0.03]">
            {headerSvg && headerMode !== "builtin" && (
              <div className="aspect-video w-full overflow-hidden rounded-2xl bg-slate-950"><img src={svgDataUrl(headerSvg)} alt="Shared course header" className="h-full w-full rounded-2xl object-fill" /></div>
            )}
            {headerMode === "builtin" && (
              <BuiltinHeaderGrid
                designs={builtinDesigns}
                categoryId={categoryId}
                categoryName={categoryName}
                selected={headerSvg ?? ""}
                busy={busy}
                onSelect={(design) => setHeaderSvg(design)}
              />
            )}
          </section>
        )}
        <label className="block space-y-1"><span className="font-medium">Lesson content <span className="font-normal text-slate-700 dark:text-slate-400">(separate paragraphs with a blank line)</span></span>
          <textarea rows={8} className={draftField} value={paragraphs} onChange={(e) => setParagraphs(e.target.value)} /></label>
        <label className="block space-y-1"><span className="font-medium">How to apply it today <span className="font-normal text-slate-700 dark:text-slate-400">(one step per line)</span></span>
          <textarea rows={4} className={draftField} value={application} onChange={(e) => setApplication(e.target.value)} /></label>
        <label className="block space-y-1"><span className="font-medium">Use cases <span className="font-normal text-slate-700 dark:text-slate-400">(one per line)</span></span>
          <textarea rows={4} className={draftField} value={useCases} onChange={(e) => setUseCases(e.target.value)} /></label>
        <ImageControls
          title="Content illustration"
          hint="Shown inside the lesson content, next to the lesson content. Saved when you click Save changes."
          src={svg}
          alt={`Content illustration for ${lesson.title}`}
          emptyText="No content illustration. Generate one from the lesson content, or leave it empty."
          generateLabel="Generate content illustration"
          busyLabel="Generating illustration…"
          busy={busy}
          onGenerate={generateVisual}
          onClear={() => { setSvg(null); setVisualCandidate(null); }}
        >
          {visualCandidate && <ImageChoice label="Content illustration" existing={visualCandidate.existing} candidate={visualCandidate.generated} value={visualCandidate.choice} onChange={chooseVisual} />}
        </ImageControls>
        <label className="block space-y-1"><span className="font-medium">Key takeaways <span className="font-normal text-slate-700 dark:text-slate-400">(one per line)</span></span>
          <textarea rows={4} className={draftField} value={takeaways} onChange={(e) => setTakeaways(e.target.value)} /></label>
        <div className="space-y-2 rounded-xl border border-slate-200 p-3">
          <p className="font-medium">Quiz question <span className="font-normal text-slate-700 dark:text-slate-400">(required)</span></p>
          <input className={draftField} placeholder="Question" value={question} onChange={(e) => setQuestion(e.target.value)} />
          <textarea rows={4} className={draftField} placeholder="Options, one per line" value={options} onChange={(e) => setOptions(e.target.value)} />
          <label className="block space-y-1"><span>Correct option number (1 = first line)</span>
            <input type="number" min={1} className={draftField} value={correct + 1} onChange={(e) => setCorrect(Math.max(0, Number(e.target.value) - 1))} /></label>
        </div>
          </>
        )}
      </div>
    </Shell>
  );
}

export function LessonCompareDialog({ lessonIds, onClose, onMerged }: { lessonIds: [string, string]; onClose: () => void; onMerged: () => void }) {
  const [items, setItems] = useState<{ id: string; title: string; categoryColor?: string | null; parsed: Parsed }[] | null>(null);
  const idsKey = lessonIds.join("|");
  const [error, setError] = useState("");
  const [merging, setMerging] = useState(false);

  useEffect(() => {
    const ids = idsKey.split("|");
    Promise.all(ids.map(fetchLesson))
      .then((data) => setItems(data.map((d) => ({ id: d.id, title: d.title, categoryColor: d.category?.color, parsed: parseLessonContents(d.contents) }))))
      .catch((err: Error) => setError(err.message));
  }, [idsKey]);

  async function merge(keepId: string, removeId: string) {
    const keep = items?.find((i) => i.id === keepId)?.title ?? "";
    const remove = items?.find((i) => i.id === removeId)?.title ?? "";
    if (!window.confirm(`Keep "${keep}" and delete "${remove}"? Progress and quiz attempts will move to the kept lesson. This cannot be undone.`)) return;
    setMerging(true);
    setError("");
    try {
      const response = await fetch("/api/admin/lessons/merge", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ keepId, removeId }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not merge");
      onMerged();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not merge");
    } finally {
      setMerging(false);
    }
  }

  const [a, b] = items ?? [];
  return (
    <Shell title="Compare lessons" onClose={onClose} footer={a && b ? (
      <>
        <button type="button" disabled={merging} onClick={() => merge(a.id, b.id)} className="inline-flex items-center gap-2 rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60"><GitMerge className="h-4 w-4" /> Keep left, merge right</button>
        <button type="button" disabled={merging} onClick={() => merge(b.id, a.id)} className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white disabled:opacity-60"><GitMerge className="h-4 w-4" /> Keep right, merge left</button>
      </>
    ) : undefined}>
      {error && <p className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      {!items && !error && <LoaderCircle className="mx-auto h-6 w-6 animate-spin text-slate-600 dark:text-slate-400" />}
      {items && (
        <div className="grid gap-6 md:grid-cols-2">
          {items.map((item) => (
            <div key={item.id} className="min-w-0 space-y-3">
              <h3 className="border-b border-slate-200 pb-2 font-semibold text-slate-900">{item.title}</h3>
              <LessonBody parsed={item.parsed} title={item.title} categoryColor={item.categoryColor} hideMissingHeader />
            </div>
          ))}
        </div>
      )}
    </Shell>
  );
}
