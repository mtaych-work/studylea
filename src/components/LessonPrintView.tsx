"use client";

import { BookOpen, Globe, Layers, ListChecks, Paperclip, Presentation } from "lucide-react";
import LessonCoverHeader from "@/components/LessonCoverHeader";
import LessonRichText from "@/components/LessonRichText";
import {
  parseFlashCardsFromMarkdown,
  parseQuickQuizFromMarkdown,
} from "@/components/InteractiveLessonWidgets";
import { parseLessonPanel } from "@/lib/lesson-panels";
import type { LessonSlideItem } from "@/lib/pptx-export";
import type { DeepDive } from "@/lib/deep-dives";
import { svgDataUrl } from "@/lib/presentation";

export type PrintableLessonItem = {
  id: string;
  type: string;
  content: string;
  order?: number;
};

export type LessonPrintViewProps = {
  title: string;
  description?: string | null;
  categoryName: string;
  categoryColor?: string | null;
  heroColor: string;
  coverImageUrl?: string | null;
  savedHeroArt?: string;
  showHeroArt: boolean;
  sourceName?: string | null;
  disclaimerText: string;
  deckSlides: LessonSlideItem[];
  contentItems: PrintableLessonItem[];
  deepDivesByParagraph: Map<number, DeepDive[]>;
  paragraphIndexById: Map<string, number>;
  generatedVisualSvg?: string;
  generatedVisualAnchorId?: string;
  inlineDiagramByItemId: Map<string, string>;
  application: string[];
  useCases: string[];
  keyTakeaways: string[];
  hideMissingHeader?: boolean;
};

function sanitizeRichHtml(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/javascript:/gi, "");
}

function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

const OPTION_LETTERS = ["A", "B", "C", "D", "E", "F", "G", "H"];

function OnlineNote({ text }: { text: string }) {
  return (
    <p className="mt-3 rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs italic text-slate-700">
      {text}
    </p>
  );
}

function PrintableSlidesSection({
  heading,
  slides,
}: {
  heading: string;
  slides: LessonSlideItem[];
}) {
  return (
    <section className="space-y-4">
      <div className="flex items-center gap-2 border-b border-slate-300 pb-2">
        <Presentation className="h-4 w-4 shrink-0 text-slate-700" />
        <h2 className="text-lg font-extrabold text-slate-900">{heading}</h2>
      </div>
      <div className="space-y-3">
        {slides.map((slide, idx) => (
          <div
            key={slide.id || idx}
            className="break-inside-avoid rounded-xl border border-slate-300 bg-white p-4"
          >
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Slide {idx + 1} of {slides.length}
            </p>
            <h3 className="mt-1 text-base font-bold text-slate-900">{slide.title}</h3>
            {slide.bulletPoints.length > 0 && (
              <ul className="mt-2 list-disc space-y-1 pl-5 text-sm leading-relaxed text-slate-800">
                {slide.bulletPoints.map((bp, bIdx) => (
                  <li key={bIdx}>{bp}</li>
                ))}
              </ul>
            )}
          </div>
        ))}
      </div>
      <OnlineNote text="Return to the online edition to view the full interactive slide deck." />
    </section>
  );
}

function PrintablePanel({ rawContent, fallbackId }: { rawContent: string; fallbackId: string }) {
  const panel = parseLessonPanel(rawContent, fallbackId);
  if (!panel) {
    return <LessonRichText content={rawContent} />;
  }

  const caption = panel.caption.trim();

  if (panel.panelType === "markdown" || panel.panelType === "richtext") {
    const flashCards = parseFlashCardsFromMarkdown(panel.caption, panel.content);
    if (flashCards) {
      return (
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <Layers className="h-4 w-4 shrink-0 text-slate-700" />
            <h3 className="text-base font-extrabold text-slate-900">
              {caption || `Flash Cards (${flashCards.length})`}
            </h3>
          </div>
          <div className="space-y-2.5">
            {flashCards.map((card, idx) => (
              <div
                key={idx}
                className="break-inside-avoid rounded-xl border border-slate-300 bg-white p-3.5"
              >
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Card {idx + 1}
                </p>
                <p className="mt-1 text-sm font-semibold leading-relaxed text-slate-900">
                  {card.front}
                </p>
                <div className="mt-3 border-t border-dashed border-slate-300 pt-2 text-xs text-slate-400">
                  Your answer:
                </div>
              </div>
            ))}
          </div>
          <OnlineNote text="Refer to the online edition to flip the flash cards and view the answers." />
        </div>
      );
    }

    const quizQuestions = parseQuickQuizFromMarkdown(panel.caption, panel.content);
    if (quizQuestions) {
      return (
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <ListChecks className="h-4 w-4 shrink-0 text-slate-700" />
            <h3 className="text-base font-extrabold text-slate-900">
              {caption || `Quick Quiz (${quizQuestions.length})`}
            </h3>
          </div>
          <div className="space-y-3">
            {quizQuestions.map((q, qIdx) => (
              <div
                key={qIdx}
                className="break-inside-avoid rounded-xl border border-slate-300 bg-white p-3.5"
              >
                <p className="text-sm font-bold leading-relaxed text-slate-900">
                  Q{qIdx + 1}. {q.prompt}
                </p>
                <ul className="mt-2 space-y-1.5 text-sm text-slate-800">
                  {q.options.map((opt, oIdx) => (
                    <li key={oIdx} className="flex items-start gap-2">
                      <span
                        aria-hidden="true"
                        className="mt-1 inline-block h-3.5 w-3.5 shrink-0 rounded border border-slate-400"
                      />
                      <span>
                        <strong className="mr-1">{OPTION_LETTERS[oIdx] ?? `${oIdx + 1}`}.</strong>
                        {opt.text}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
          <OnlineNote text="Refer to the online edition to submit this quiz and check the answers and explanations." />
        </div>
      );
    }

    const isHtmlRich =
      panel.panelType === "richtext" &&
      /<\/?(p|div|span|strong|em|b|i|u|h[1-6]|ul|ol|li|a|br|blockquote|code|pre)\b/i.test(panel.content);

    return (
      <div className="space-y-2.5">
        {caption && <h3 className="text-base font-extrabold text-slate-900">{caption}</h3>}
        {isHtmlRich ? (
          <div
            className="prose prose-slate max-w-none text-sm leading-relaxed text-slate-900"
            dangerouslySetInnerHTML={{ __html: sanitizeRichHtml(panel.content) }}
          />
        ) : (
          <LessonRichText content={panel.content} />
        )}
      </div>
    );
  }

  if (panel.panelType === "url") {
    const rawUrl = panel.content.trim();
    return (
      <div className="break-inside-avoid space-y-1.5 rounded-xl border border-slate-300 bg-white p-4">
        <div className="flex items-center gap-2">
          <Globe className="h-4 w-4 shrink-0 text-slate-700" />
          <h3 className="text-base font-extrabold text-slate-900">{caption || "Embedded Resource"}</h3>
        </div>
        {rawUrl && (
          <a href={rawUrl} className="block break-all text-sm text-teal-800 underline">
            {rawUrl}
          </a>
        )}
        <OnlineNote text="Embedded link or video — open the online edition to view it interactively." />
      </div>
    );
  }

  if (panel.panelType === "html") {
    return (
      <div className="break-inside-avoid space-y-1.5 rounded-xl border border-slate-300 bg-white p-4">
        <h3 className="text-base font-extrabold text-slate-900">{caption || "Interactive HTML Activity"}</h3>
        <OnlineNote text="Interactive activity — open the online edition to run and explore this panel." />
      </div>
    );
  }

  // Attachment panel
  const att = panel.attachment;
  if (!att) {
    return (
      <div className="break-inside-avoid space-y-1 rounded-xl border border-slate-300 bg-white p-4">
        {caption && <h3 className="text-base font-extrabold text-slate-900">{caption}</h3>}
        <p className="text-sm text-slate-600">No file attached to this panel.</p>
      </div>
    );
  }

  if (att.kind === "image") {
    return (
      <figure className="break-inside-avoid space-y-2">
        <img
          src={att.dataUrl}
          alt={caption || att.fileName}
          className="mx-auto max-h-[520px] w-auto rounded-xl border border-slate-200 object-contain"
        />
        {caption && (
          <figcaption className="text-center text-sm font-semibold text-slate-700">
            {caption}
          </figcaption>
        )}
      </figure>
    );
  }

  if (att.kind === "powerpoint" && att.slides && att.slides.length > 0) {
    return <PrintableSlidesSection heading={caption || att.fileName} slides={att.slides} />;
  }

  return (
    <div className="break-inside-avoid space-y-1.5 rounded-xl border border-slate-300 bg-white p-4">
      <div className="flex items-center gap-2">
        <Paperclip className="h-4 w-4 shrink-0 text-slate-700" />
        <h3 className="text-base font-extrabold text-slate-900">{caption || att.fileName}</h3>
      </div>
      <p className="text-xs text-slate-600">
        {att.fileName}
        {att.sizeBytes > 0 ? ` (${formatFileSize(att.sizeBytes)})` : ""}
      </p>
      <OnlineNote text="Come back to the online edition to preview or download this attachment." />
    </div>
  );
}

/**
 * Light-mode, print-optimized view of a lesson rendered only when printing / exporting to PDF.
 */
export default function LessonPrintView(props: LessonPrintViewProps) {
  const {
    title,
    description,
    categoryName,
    categoryColor,
    heroColor,
    coverImageUrl,
    savedHeroArt,
    showHeroArt,
    sourceName,
    disclaimerText,
    deckSlides,
    contentItems,
    deepDivesByParagraph,
    paragraphIndexById,
    generatedVisualSvg,
    generatedVisualAnchorId,
    inlineDiagramByItemId,
    application,
    useCases,
    keyTakeaways,
    hideMissingHeader = false,
  } = props;

  return (
    <div className="lesson-print-root hidden bg-white text-slate-900 print:block">
      <table className="print-frame w-full border-collapse">
        <thead className="print-running-header">
          <tr>
            <th className="text-left font-normal">
              <div className="flex items-baseline justify-between gap-4 border-b border-slate-300 pb-2">
                <span className="truncate text-xs font-bold text-slate-900">{title}</span>
                <span className="shrink-0 text-[10px] font-semibold uppercase tracking-wider text-slate-600">
                  {categoryName}
                </span>
              </div>
            </th>
          </tr>
        </thead>

        <tfoot className="print-running-footer">
          <tr>
            <td>
              <div className="flex items-baseline justify-between gap-4 border-t border-slate-300 pt-2 text-[10px] text-slate-700">
                <span>© 2026 Tay Choon Heong Malcom</span>
                <span className="shrink-0 font-bold tracking-wide text-slate-900">
                  StudyLea
                </span>
              </div>
            </td>
          </tr>
        </tfoot>

        <tbody>
          <tr>
            <td className="py-4 align-top">
      {/* Cover page */}
      <section className="flex min-h-[215mm] flex-col justify-between break-after-page rounded-2xl border border-slate-300 bg-white p-7">
        <div>
          <div className="h-2.5 w-full rounded-full" style={{ backgroundColor: heroColor }} />
          <div className="mt-6 flex items-center justify-between gap-4">
            <span
              data-print-badge
              className="inline-flex items-center rounded-full px-3.5 py-1 text-xs font-extrabold uppercase tracking-wider text-white"
              style={{ backgroundColor: heroColor }}
            >
              {categoryName}
            </span>
            <span className="text-xs font-bold uppercase tracking-[.16em] text-slate-500">
              StudyLea · Printable Lesson Edition
            </span>
          </div>

          <h1 className="mt-6 text-4xl font-black leading-tight tracking-tight text-slate-900">
            {title}
          </h1>
          {description && (
            <p className="mt-3 text-lg leading-relaxed text-slate-700">{description}</p>
          )}

          {showHeroArt && (
            <div className="mt-8 h-52 w-full overflow-hidden rounded-2xl border border-slate-200">
              <LessonCoverHeader
                title={title}
                categoryName={categoryName}
                categoryColor={categoryColor ?? null}
                coverImageUrl={coverImageUrl}
                visualSvg={savedHeroArt}
              />
            </div>
          )}
        </div>

        <div className="mt-8 space-y-4">
          <div className="rounded-xl border border-slate-300 bg-slate-50 p-4">
            <p className="text-xs font-extrabold uppercase tracking-wider text-slate-800">
              Online Edition Notice
            </p>
            <p className="mt-1 text-sm leading-relaxed text-slate-700">
              This printable PDF includes the lesson text, diagrams, attached images, slide outlines,
              and practice questions. Please visit the online edition to reveal flash card answers,
              check quiz results and explanations, view full slide decks, open embedded links or
              videos, and access downloadable attachments.
            </p>
          </div>

          <div className="flex items-start gap-2 border-t border-slate-200 pt-4 text-xs leading-relaxed text-slate-600">
            <BookOpen className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-500" />
            <div>
              {sourceName && (
                <p className="font-semibold text-slate-800">Lesson ideas from: {sourceName}</p>
              )}
              <p className="mt-1">{disclaimerText}</p>
            </div>
          </div>
        </div>
      </section>

      {/* Main Content */}
      <div className="space-y-6 pt-2">
        {deckSlides.length > 0 && (
          <PrintableSlidesSection heading="Presentation Slides" slides={deckSlides} />
        )}

        {contentItems.map((item) => {
          const inlineDiagram = inlineDiagramByItemId.get(item.id) ?? null;
          const deepDives = deepDivesByParagraph.get(paragraphIndexById.get(item.id) ?? -1) ?? [];
          const showGenVisual = Boolean(generatedVisualSvg && item.id === generatedVisualAnchorId);

          return (
            <div key={item.id} className="space-y-3 border-b border-slate-200 pb-5 last:border-b-0">
              {item.type === "panel" && (
                <PrintablePanel rawContent={item.content} fallbackId={item.id} />
              )}

              {item.type === "text" && (
                <>
                  <LessonRichText content={hideMissingHeader ? item.content.trim() : item.content} />
                  {deepDives.length > 0 && (
                    <div className="mt-3 space-y-2 rounded-xl border border-slate-300 bg-slate-50 p-3.5">
                      <p className="text-xs font-extrabold uppercase tracking-wider text-slate-600">
                        Deep Dive Notes
                      </p>
                      {deepDives.map((dive, dIdx) => (
                        <div key={dIdx} className="text-sm leading-relaxed text-slate-800">
                          <p className="font-bold text-slate-900">{dive.topic}</p>
                          <p className="mt-0.5">{dive.body}</p>
                        </div>
                      ))}
                    </div>
                  )}
                  {(inlineDiagram || showGenVisual) && (
                    <figure className="break-inside-avoid mt-4">
                      <img
                        src={svgDataUrl(showGenVisual ? generatedVisualSvg! : inlineDiagram!)}
                        alt={`Visual explanation for ${title}`}
                        className="mx-auto h-auto w-full max-w-md"
                      />
                      <figcaption className="mt-1 text-center text-xs font-medium text-slate-600">
                        {showGenVisual ? "Illustration for this lesson" : "Visual explanation"}
                      </figcaption>
                    </figure>
                  )}
                </>
              )}

              {item.type === "illustration" && inlineDiagram && (
                <figure className="break-inside-avoid flex flex-col items-center gap-2">
                  <img
                    src={svgDataUrl(inlineDiagram)}
                    alt={`Illustration supporting ${title}: ${item.content}`}
                    className="mx-auto h-auto w-full max-w-md"
                  />
                  <figcaption className="text-center text-xs italic text-slate-600">
                    {item.content}
                  </figcaption>
                </figure>
              )}
            </div>
          );
        })}

        {/* Application & Use Cases (expanded from tab) */}
        {(application.length > 0 || useCases.length > 0) && (
          <section className="break-inside-avoid space-y-4 border-t border-slate-300 pt-6">
            <h2 className="text-xl font-black text-slate-900">Application</h2>
            {application.length > 0 && (
              <div className="space-y-2">
                <h3 className="text-sm font-extrabold uppercase tracking-wider text-slate-600">
                  Practical steps
                </h3>
                <ol className="list-decimal space-y-2 pl-5 text-sm leading-relaxed text-slate-800">
                  {application.map((step, idx) => (
                    <li key={idx}>{step}</li>
                  ))}
                </ol>
              </div>
            )}
            {useCases.length > 0 && (
              <div className="space-y-2">
                <h3 className="text-sm font-extrabold uppercase tracking-wider text-slate-600">
                  Use cases
                </h3>
                <ul className="list-disc space-y-2 pl-5 text-sm leading-relaxed text-slate-800">
                  {useCases.map((uc, idx) => (
                    <li key={idx}>{uc}</li>
                  ))}
                </ul>
              </div>
            )}
          </section>
        )}

        {/* Key Takeaways / Highlights (expanded from tab) */}
        {keyTakeaways.length > 0 && (
          <section className="break-inside-avoid space-y-3 border-t border-slate-300 pt-6">
            <h2 className="text-xl font-black text-slate-900">Highlights — Key Takeaways</h2>
            <ol className="list-decimal space-y-2 pl-5 text-sm leading-relaxed text-slate-800">
              {keyTakeaways.map((item, idx) => (
                <li key={idx}>{item}</li>
              ))}
            </ol>
          </section>
        )}
      </div>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}
