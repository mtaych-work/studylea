"use client";

import { useEffect, useState, type ReactNode } from "react";
import {
  Code2,
  Download,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  Globe,
  Image as ImageIcon,
  Maximize2,
  Minimize2,
  Play,
  Presentation,
} from "lucide-react";
import LessonRichText from "@/components/LessonRichText";
import LessonSlideDeck from "@/components/LessonSlideDeck";
import {
  InteractiveFlashCardsWidget,
  InteractiveQuickQuizWidget,
  parseFlashCardsFromMarkdown,
  parseQuickQuizFromMarkdown,
} from "@/components/InteractiveLessonWidgets";
import { parseLessonPanel, type LessonPanel } from "@/lib/lesson-panels";

function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function decodeHtmlFromAttachment(dataUrl: string, extractedText?: string): string {
  const commaIdx = dataUrl.indexOf(",");
  if (commaIdx !== -1) {
    try {
      const base64 = dataUrl.slice(commaIdx + 1);
      const binary = atob(base64);
      const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
      return new TextDecoder("utf-8").decode(bytes);
    } catch {
      // Fallback to extractedText if base64 decoding fails
    }
  }
  return extractedText ?? "";
}

function openBlobInNewTab(content: string | Blob, mimeType?: string) {
  const blob = content instanceof Blob ? content : new Blob([content], { type: mimeType ?? "text/html;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  window.open(url, "_blank", "noopener,noreferrer");
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

function openDataUrlInNewTab(dataUrl: string, fallbackMime: string) {
  const commaIdx = dataUrl.indexOf(",");
  if (commaIdx === -1) {
    window.open(dataUrl, "_blank", "noopener,noreferrer");
    return;
  }
  try {
    const header = dataUrl.slice(0, commaIdx);
    const mimeMatch = header.match(/data:([^;]+)/);
    const mime = mimeMatch ? mimeMatch[1] : fallbackMime;
    const binary = atob(dataUrl.slice(commaIdx + 1));
    const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
    openBlobInNewTab(new Blob([bytes], { type: mime }));
  } catch {
    window.open(dataUrl, "_blank", "noopener,noreferrer");
  }
}

function FullscreenPanelModal({
  title,
  onClose,
  onOpenNewTab,
  children,
}: {
  title: string;
  onClose: () => void;
  onOpenNewTab?: () => void;
  children: ReactNode;
}) {
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-slate-950/90 p-3 backdrop-blur-sm sm:p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-slate-900 px-4 py-2.5 text-white ring-1 ring-white/15">
        <span className="truncate text-sm font-bold">{title}</span>
        <div className="flex items-center gap-2">
          {onOpenNewTab && (
            <button
              type="button"
              onClick={onOpenNewTab}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-bold text-white hover:bg-white/20"
            >
              <ExternalLink className="h-3.5 w-3.5" /> Open in New Tab
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-teal-500"
          >
            <Minimize2 className="h-3.5 w-3.5" /> Exit Fullscreen (Esc)
          </button>
        </div>
      </div>
      <div className="flex-1 overflow-auto rounded-2xl border border-white/15 bg-white p-4 dark:bg-slate-900 sm:p-6">
        {children}
      </div>
    </div>
  );
}

function sanitizeRichHtml(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/javascript:/gi, "");
}

function toEmbeddableUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) return "";
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return "";
    if (parsed.hostname.includes("youtube.com") && parsed.searchParams.get("v")) {
      return `https://www.youtube.com/embed/${parsed.searchParams.get("v")}`;
    }
    if (parsed.hostname === "youtu.be" && parsed.pathname.length > 1) {
      return `https://www.youtube.com/embed/${parsed.pathname.slice(1)}`;
    }
    return parsed.toString();
  } catch {
    return "";
  }
}

export function LessonPanelContent({ panel }: { panel: LessonPanel }) {
  const [showHtmlSource, setShowHtmlSource] = useState(false);
  const [fullscreenOpen, setFullscreenOpen] = useState(false);

  if (panel.panelType === "markdown" || panel.panelType === "richtext") {
    const richTitle = panel.caption.trim() || (panel.panelType === "markdown" ? "Markdown Panel" : "Rich Text Panel");
    const flashCards = parseFlashCardsFromMarkdown(panel.caption, panel.content);
    const quizQuestions = !flashCards ? parseQuickQuizFromMarkdown(panel.caption, panel.content) : null;
    const isHtmlRich =
      panel.panelType === "richtext" && /<\/?(p|div|span|strong|em|b|i|u|h[1-6]|ul|ol|li|a|br|blockquote|code|pre)\b/i.test(panel.content);

    const rendered = flashCards ? (
      <InteractiveFlashCardsWidget cards={flashCards} />
    ) : quizQuestions ? (
      <InteractiveQuickQuizWidget questions={quizQuestions} />
    ) : isHtmlRich ? (
      <div
        className="prose prose-slate max-w-none text-sm leading-relaxed dark:prose-invert"
        dangerouslySetInnerHTML={{ __html: sanitizeRichHtml(panel.content) }}
      />
    ) : (
      <LessonRichText content={panel.content} />
    );

    return (
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          {panel.caption.trim() ? (
            <h3 className="text-base font-black text-slate-900 dark:text-white">{panel.caption.trim()}</h3>
          ) : (
            <span />
          )}
          <button
            type="button"
            onClick={() => setFullscreenOpen(true)}
            aria-label="Fullscreen"
            title="Fullscreen"
            className="inline-flex items-center justify-center rounded-lg border border-teal-600 bg-teal-50 p-1.5 text-teal-800 hover:bg-teal-100 dark:border-teal-400/30 dark:bg-teal-400/10 dark:text-teal-200"
          >
            <Maximize2 className="h-3.5 w-3.5" />
          </button>
        </div>
        {rendered}

        {fullscreenOpen && (
          <FullscreenPanelModal title={richTitle} onClose={() => setFullscreenOpen(false)}>
            <div className="w-full">
              {rendered}
            </div>
          </FullscreenPanelModal>
        )}
      </div>
    );
  }

  if (panel.panelType === "url") {
    const rawUrl = panel.content.trim();
    const embedUrl = toEmbeddableUrl(rawUrl);
    const urlTitle = panel.caption.trim() || rawUrl || "External Resource";
    return (
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <Globe className="h-4 w-4 shrink-0 text-sky-600 dark:text-sky-300" />
            <span className="truncate text-sm font-bold text-slate-900 dark:text-white">{urlTitle}</span>
          </div>
          {embedUrl && (
            <div className="flex flex-wrap items-center gap-2">
              <a
                href={rawUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-white/15 dark:bg-slate-900 dark:text-slate-200"
              >
                <ExternalLink className="h-3.5 w-3.5" /> Open Link
              </a>
              <button
                type="button"
                onClick={() => setFullscreenOpen(true)}
                aria-label="Fullscreen"
                title="Fullscreen"
                className="inline-flex items-center justify-center rounded-lg border border-teal-600 bg-teal-50 p-1.5 text-teal-800 hover:bg-teal-100 dark:border-teal-400/30 dark:bg-teal-400/10 dark:text-teal-200"
              >
                <Maximize2 className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>

        {embedUrl ? (
          <iframe
            title={urlTitle}
            src={embedUrl}
            className="h-[520px] w-full rounded-xl border border-slate-200 bg-white dark:border-white/15"
            allowFullScreen
          />
        ) : (
          <p className="text-sm text-slate-500 dark:text-slate-400">Enter a valid URL starting with https:// or http://.</p>
        )}

        {fullscreenOpen && embedUrl && (
          <FullscreenPanelModal
            title={urlTitle}
            onClose={() => setFullscreenOpen(false)}
            onOpenNewTab={() => window.open(rawUrl, "_blank", "noopener,noreferrer")}
          >
            <iframe
              title={urlTitle}
              src={embedUrl}
              className="h-full min-h-[82vh] w-full rounded-xl border border-slate-200 bg-white"
              allowFullScreen
            />
          </FullscreenPanelModal>
        )}
      </div>
    );
  }

  if (panel.panelType === "html") {
    const htmlTitle = panel.caption.trim() || "Interactive HTML";
    return (
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          {panel.caption.trim() ? (
            <h3 className="text-base font-black text-slate-900 dark:text-white">{panel.caption.trim()}</h3>
          ) : (
            <span className="text-xs font-bold uppercase tracking-wider text-teal-800 dark:text-teal-300">
              Interactive HTML
            </span>
          )}
          <div className="flex flex-wrap items-center gap-2">
            {!showHtmlSource && (
              <button
                type="button"
                onClick={() => openBlobInNewTab(panel.content, "text/html;charset=utf-8")}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-white/15 dark:bg-slate-900 dark:text-slate-200"
              >
                <ExternalLink className="h-3.5 w-3.5" /> New Tab
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowHtmlSource((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-white/15 dark:bg-slate-900 dark:text-slate-200"
            >
              {showHtmlSource ? <Play className="h-3.5 w-3.5" /> : <Code2 className="h-3.5 w-3.5" />}
              {showHtmlSource ? "Run Output" : "View HTML Source"}
            </button>
            <button
              type="button"
              onClick={() => setFullscreenOpen(true)}
              aria-label="Fullscreen"
              title="Fullscreen"
              className="inline-flex items-center justify-center rounded-lg border border-teal-600 bg-teal-50 p-1.5 text-teal-800 hover:bg-teal-100 dark:border-teal-400/30 dark:bg-teal-400/10 dark:text-teal-200"
            >
              <Maximize2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {showHtmlSource ? (
          <pre className="max-h-96 overflow-auto rounded-xl bg-slate-950 p-4 text-xs text-slate-100">
            <code>{panel.content}</code>
          </pre>
        ) : (
          <iframe
            title={htmlTitle}
            sandbox="allow-scripts allow-forms allow-modals allow-popups"
            srcDoc={panel.content}
            className="h-[520px] w-full rounded-xl border border-slate-200 bg-white dark:border-white/15"
          />
        )}

        {fullscreenOpen && (
          <FullscreenPanelModal
            title={htmlTitle}
            onClose={() => setFullscreenOpen(false)}
            onOpenNewTab={() => openBlobInNewTab(panel.content, "text/html;charset=utf-8")}
          >
            {showHtmlSource ? (
              <pre className="h-full overflow-auto rounded-xl bg-slate-950 p-4 text-xs text-slate-100">
                <code>{panel.content}</code>
              </pre>
            ) : (
              <iframe
                title={htmlTitle}
                sandbox="allow-scripts allow-forms allow-modals allow-popups"
                srcDoc={panel.content}
                className="h-full min-h-[80vh] w-full rounded-xl border border-slate-200 bg-white"
              />
            )}
          </FullscreenPanelModal>
        )}
      </div>
    );
  }

  const att = panel.attachment;
  if (!att) {
    return (
      <div className="space-y-2">
        {panel.caption.trim() && (
          <h3 className="text-base font-black text-slate-900 dark:text-white">{panel.caption.trim()}</h3>
        )}
        <p className="text-sm text-slate-500 dark:text-slate-400">No file attached to this panel.</p>
      </div>
    );
  }

  const allowDownload = att.allowDownload !== false;
  const pdfSrc = allowDownload ? att.dataUrl : `${att.dataUrl}#toolbar=0&navpanes=0`;
  const htmlSource = att.kind === "html" ? decodeHtmlFromAttachment(att.dataUrl, att.extractedText) : "";
  const frameTitle = panel.caption.trim() || att.fileName;

  const newTabHandler =
    att.kind === "html" && htmlSource
      ? () => openBlobInNewTab(htmlSource, "text/html;charset=utf-8")
      : att.kind === "pdf" && allowDownload
        ? () => openDataUrlInNewTab(att.dataUrl, "application/pdf")
        : undefined;

  return (
    <figure className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          {att.kind === "image" ? (
            <ImageIcon className="h-4 w-4 shrink-0 text-teal-700 dark:text-teal-300" />
          ) : att.kind === "powerpoint" ? (
            <Presentation className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-300" />
          ) : att.kind === "html" ? (
            <Code2 className="h-4 w-4 shrink-0 text-indigo-600 dark:text-indigo-300" />
          ) : att.kind === "pdf" ? (
            <FileText className="h-4 w-4 shrink-0 text-rose-600 dark:text-rose-300" />
          ) : (
            <FileSpreadsheet className="h-4 w-4 shrink-0 text-sky-600 dark:text-sky-300" />
          )}
          <span className="truncate text-sm font-bold text-slate-900 dark:text-white">
            {att.fileName}
          </span>
          {att.sizeBytes > 0 && (
            <span className="text-xs text-slate-500 dark:text-slate-400">({formatFileSize(att.sizeBytes)})</span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {newTabHandler && (
            <button
              type="button"
              onClick={newTabHandler}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-white/15 dark:bg-slate-900 dark:text-slate-200"
            >
              <ExternalLink className="h-3.5 w-3.5" /> New Tab
            </button>
          )}
          {att.kind === "html" && htmlSource && (
            <button
              type="button"
              onClick={() => setShowHtmlSource((v) => !v)}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-white/15 dark:bg-slate-900 dark:text-slate-200"
            >
              {showHtmlSource ? <Play className="h-3.5 w-3.5" /> : <Code2 className="h-3.5 w-3.5" />}
              {showHtmlSource ? "Run HTML" : "View HTML"}
            </button>
          )}
          {allowDownload && (
            <a
              href={att.dataUrl}
              download={att.fileName}
              className="inline-flex items-center gap-1 rounded-lg border border-teal-300 bg-white px-2.5 py-1 text-xs font-bold text-teal-800 hover:bg-teal-50 dark:border-teal-400/30 dark:bg-slate-900 dark:text-teal-200"
            >
              <Download className="h-3.5 w-3.5" /> Download
            </a>
          )}
          <button
            type="button"
            onClick={() => setFullscreenOpen(true)}
            aria-label="Fullscreen"
            title="Fullscreen"
            className="inline-flex items-center justify-center rounded-lg border border-teal-600 bg-teal-50 p-1.5 text-teal-800 hover:bg-teal-100 dark:border-teal-400/30 dark:bg-teal-400/10 dark:text-teal-200"
          >
            <Maximize2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {att.kind === "image" && (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white p-2 dark:border-white/10 dark:bg-slate-900">
          <img
            src={att.dataUrl}
            alt={frameTitle}
            className="mx-auto max-h-[520px] w-auto rounded-lg object-contain"
          />
        </div>
      )}

      {att.kind === "pdf" && (
        <iframe
          title={frameTitle}
          src={pdfSrc}
          className="h-[520px] w-full rounded-xl border border-slate-200 bg-white dark:border-white/10"
        />
      )}

      {att.kind === "html" && htmlSource && (
        showHtmlSource ? (
          <pre className="max-h-96 overflow-auto rounded-xl bg-slate-950 p-4 text-xs text-slate-100">
            <code>{htmlSource}</code>
          </pre>
        ) : (
          <iframe
            title={frameTitle}
            sandbox="allow-scripts allow-forms allow-modals allow-popups"
            srcDoc={htmlSource}
            className="h-[560px] w-full rounded-xl border border-slate-200 bg-white dark:border-white/10"
          />
        )
      )}

      {(att.kind === "word" || att.kind === "powerpoint" || att.kind === "other") && (
        att.kind === "powerpoint" && att.slides && att.slides.length > 0 ? (
          <LessonSlideDeck lessonTitle={frameTitle} slides={att.slides} allowDownload={allowDownload} />
        ) : (
          <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-white/10 dark:bg-slate-900">
            {att.extractedText?.trim() ? (
              <div className="max-h-96 space-y-2 overflow-y-auto whitespace-pre-wrap text-sm leading-relaxed text-slate-700 dark:text-slate-200">
                {att.extractedText.trim()}
              </div>
            ) : (
              <p className="text-sm text-slate-600 dark:text-slate-300">
                {allowDownload ? (
                  <>Document attached. Click <strong>Download</strong> above to open <strong>{att.fileName}</strong>.</>
                ) : (
                  <>Document attached (<strong>{att.fileName}</strong>). Downloading is disabled by the tutor.</>
                )}
              </p>
            )}
          </div>
        )
      )}

      {panel.caption.trim() && (
        <figcaption className="text-center text-sm font-semibold text-slate-700 dark:text-slate-300">
          {panel.caption.trim()}
        </figcaption>
      )}

      {fullscreenOpen && (
        <FullscreenPanelModal
          title={frameTitle}
          onClose={() => setFullscreenOpen(false)}
          onOpenNewTab={newTabHandler}
        >
          {att.kind === "image" && (
            <img
              src={att.dataUrl}
              alt={frameTitle}
              className="mx-auto max-h-[82vh] w-auto rounded-lg object-contain"
            />
          )}
          {att.kind === "pdf" && (
            <iframe
              title={frameTitle}
              src={pdfSrc}
              className="h-full min-h-[82vh] w-full rounded-xl border border-slate-200 bg-white"
            />
          )}
          {att.kind === "html" && htmlSource && (
            showHtmlSource ? (
              <pre className="h-full overflow-auto rounded-xl bg-slate-950 p-4 text-xs text-slate-100">
                <code>{htmlSource}</code>
              </pre>
            ) : (
              <iframe
                title={frameTitle}
                sandbox="allow-scripts allow-forms allow-modals allow-popups"
                srcDoc={htmlSource}
                className="h-full min-h-[82vh] w-full rounded-xl border border-slate-200 bg-white"
              />
            )
          )}
          {(att.kind === "word" || att.kind === "powerpoint" || att.kind === "other") && (
            att.kind === "powerpoint" && att.slides && att.slides.length > 0 ? (
              <div className="w-full">
                <LessonSlideDeck lessonTitle={frameTitle} slides={att.slides} allowDownload={allowDownload} />
              </div>
            ) : att.extractedText?.trim() ? (
              <div className="w-full whitespace-pre-wrap text-sm leading-relaxed text-slate-700 dark:text-slate-200">
                {att.extractedText.trim()}
              </div>
            ) : (
              <p className="text-sm text-slate-600 dark:text-slate-300">
                {allowDownload ? (
                  <>Document attached. Click <strong>Download</strong> to open <strong>{att.fileName}</strong>.</>
                ) : (
                  <>Document attached (<strong>{att.fileName}</strong>). Downloading is disabled by the tutor.</>
                )}
              </p>
            )
          )}
        </FullscreenPanelModal>
      )}
    </figure>
  );
}

export default function LessonPanelView({ rawContent, fallbackId }: { rawContent: string; fallbackId: string }) {
  const panel = parseLessonPanel(rawContent, fallbackId);
  if (!panel) {
    return <LessonRichText content={rawContent} />;
  }
  return <LessonPanelContent panel={panel} />;
}
