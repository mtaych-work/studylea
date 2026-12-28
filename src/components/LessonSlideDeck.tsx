"use client";

import { useState } from "react";
import { ChevronLeft, ChevronRight, Download, MessageSquareText, Presentation } from "lucide-react";
import { downloadLessonSlidesPptx, type LessonSlideItem } from "@/lib/pptx-export";

type Props = {
  lessonTitle: string;
  slides: LessonSlideItem[];
  allowDownload?: boolean;
};

export default function LessonSlideDeck({ lessonTitle, slides, allowDownload = true }: Props) {
  const [index, setIndex] = useState(0);
  const [showNotes, setShowNotes] = useState(false);
  const [exporting, setExporting] = useState(false);

  if (slides.length === 0) return null;

  const current = slides[Math.min(index, slides.length - 1)];

  async function handleExport() {
    setExporting(true);
    try {
      await downloadLessonSlidesPptx(lessonTitle, slides);
    } finally {
      setExporting(false);
    }
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-teal-300 bg-white shadow-md dark:border-teal-300/20 dark:bg-slate-900">
      {/* Deck Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-5 py-3 dark:border-white/10 dark:bg-slate-800/80">
        <div className="flex items-center gap-2">
          <Presentation className="h-4 w-4 text-teal-700 dark:text-teal-300" />
          <span className="text-xs font-extrabold uppercase tracking-wider text-teal-800 dark:text-teal-200">
            Presentation Slides · {index + 1} / {slides.length}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {current.speakerNotes?.trim() && (
            <button
              type="button"
              onClick={() => setShowNotes((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-white/15 dark:bg-slate-900 dark:text-slate-200"
            >
              <MessageSquareText className="h-3.5 w-3.5" />
              {showNotes ? "Hide notes" : "Speaker notes"}
            </button>
          )}
          {allowDownload && (
            <button
              type="button"
              disabled={exporting}
              onClick={() => void handleExport()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3 py-1 text-xs font-bold text-white hover:bg-teal-800 disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" />
              {exporting ? "Exporting…" : "Download .pptx"}
            </button>
          )}
        </div>
      </div>

      {/* Slide Canvas */}
      {current.visual ? (
        <div
          className="relative w-full overflow-hidden border-y border-slate-200 dark:border-white/10"
          style={{
            aspectRatio: String(current.visual.aspectRatio || 16 / 9),
            backgroundColor: current.visual.backgroundColor || "#FFFFFF",
          }}
        >
          {current.visual.elements.map((el, elIdx) =>
            el.kind === "image" ? (
              <img
                key={elIdx}
                src={el.dataUrl}
                alt={`Slide ${index + 1} visual ${elIdx + 1}`}
                className="absolute object-contain"
                style={{
                  left: `${el.xPct}%`,
                  top: `${el.yPct}%`,
                  width: `${el.wPct}%`,
                  height: `${el.hPct}%`,
                }}
              />
            ) : (
              <div
                key={elIdx}
                className="absolute overflow-hidden px-1 py-0.5"
                style={{
                  left: `${el.xPct}%`,
                  top: `${el.yPct}%`,
                  width: `${el.wPct}%`,
                  height: `${el.hPct}%`,
                  backgroundColor: el.fillColor ?? "transparent",
                }}
              >
                {el.paragraphs.map((p, pIdx) => (
                  <p
                    key={pIdx}
                    className="leading-snug"
                    style={{
                      fontWeight: p.bold ? 700 : 400,
                      fontSize: p.fontSizePt ? `clamp(10px, ${(p.fontSizePt / 9.6).toFixed(2)}vw, ${p.fontSizePt}px)` : "clamp(11px, 1.4vw, 18px)",
                      color: p.color ?? "#0F172A",
                      textAlign: p.align ?? "left",
                    }}
                  >
                    {p.text}
                  </p>
                ))}
              </div>
            ),
          )}
        </div>
      ) : (
        <div className="relative flex min-h-[280px] flex-col justify-between bg-gradient-to-br from-[#0f3d38] via-[#134e4a] to-[#0f172a] p-6 text-white sm:p-10">
          <div>
            <p className="text-xs font-bold uppercase tracking-[.16em] text-teal-300">
              Slide {index + 1} of {slides.length}
            </p>
            <h3 className="mt-2 text-2xl font-black tracking-tight text-white sm:text-3xl">
              {current.title}
            </h3>
            <ul className="mt-5 space-y-2.5 text-sm leading-relaxed text-slate-100 sm:text-base">
              {current.bulletPoints.map((point, bIdx) => (
                <li key={bIdx} className="flex items-start gap-2.5">
                  <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-teal-300" />
                  <span>{point}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {/* Optional Speaker Notes */}
      {showNotes && current.speakerNotes?.trim() && (
        <div className="border-t border-slate-200 bg-amber-50/70 px-5 py-3 text-xs text-amber-950 dark:border-white/10 dark:bg-amber-950/30 dark:text-amber-100">
          <span className="font-bold">Speaker Notes: </span>
          {current.speakerNotes}
        </div>
      )}

      {/* Slide Navigation Footer */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-5 py-3 dark:border-white/10 dark:bg-slate-800/80">
        <button
          type="button"
          disabled={index === 0}
          onClick={() => setIndex((i) => Math.max(0, i - 1))}
          className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-40 dark:border-white/15 dark:bg-slate-900 dark:text-slate-200"
        >
          <ChevronLeft className="h-4 w-4" /> Previous
        </button>

        <div className="flex flex-wrap items-center gap-1.5">
          {slides.map((_, idx) => (
            <button
              key={idx}
              type="button"
              aria-label={`Go to slide ${idx + 1}`}
              onClick={() => setIndex(idx)}
              className={`h-2.5 rounded-full transition-all ${
                idx === index ? "w-6 bg-teal-700 dark:bg-teal-300" : "w-2.5 bg-slate-300 hover:bg-slate-400 dark:bg-slate-600"
              }`}
            />
          ))}
        </div>

        <button
          type="button"
          disabled={index >= slides.length - 1}
          onClick={() => setIndex((i) => Math.min(slides.length - 1, i + 1))}
          className="inline-flex items-center gap-1 rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-teal-800 disabled:opacity-40"
        >
          Next <ChevronRight className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
