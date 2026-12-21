"use client";

import { useState } from "react";
import { Loader2, Trash2, Upload } from "lucide-react";
import LessonCoverHeader from "@/components/LessonCoverHeader";
import { compressImageFileToDataUrl } from "@/lib/image-utils";
import {
  COVER_COLORS,
  COVER_PATTERNS,
  formatCoverPreset,
  parseCoverPreset,
  type CoverColorKey,
  type CoverPatternKey,
} from "@/lib/lesson-cover";

export default function LessonCoverStylePicker({
  title,
  subject,
  value,
  onChange,
}: {
  title: string;
  subject: string;
  value: string | null;
  onChange: (next: string | null) => void;
}) {
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");

  const activePreset = parseCoverPreset(value);
  const isUploadedImage = Boolean(value && !activePreset);
  const selectedColor: CoverColorKey | "auto" = activePreset?.color ?? "auto";
  const selectedPattern: CoverPatternKey | "auto" = activePreset?.pattern ?? "auto";

  return (
    <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 dark:border-white/10 dark:bg-slate-900/50">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
        <div className="relative aspect-[16/9] w-full shrink-0 overflow-hidden rounded-xl border border-slate-200 dark:border-white/10 sm:w-56">
          <LessonCoverHeader
            title={title || "Lesson Title"}
            categoryName={subject || "General"}
            categoryColor={null}
            coverImageUrl={value}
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
                  setError("");
                  onChange(formatCoverPreset("auto", selectedPattern));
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
                      setError("");
                      onChange(formatCoverPreset(c.key, selectedPattern));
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
                  setError("");
                  onChange(formatCoverPreset(selectedColor, "auto"));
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
                      setError("");
                      onChange(formatCoverPreset(selectedColor, p.key));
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
              {uploading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
              {uploading ? "Uploading..." : isUploadedImage ? "Replace image" : "Upload cover"}
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                className="hidden"
                disabled={uploading}
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (!file) return;
                  setError("");
                  setUploading(true);
                  try {
                    const dataUrl = await compressImageFileToDataUrl(file, 1200);
                    onChange(dataUrl);
                  } catch (err) {
                    setError(err instanceof Error ? err.message : "Could not load image.");
                  } finally {
                    setUploading(false);
                  }
                }}
              />
            </label>
            {value && (
              <button
                type="button"
                onClick={() => {
                  onChange(null);
                  setError("");
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-white/15 dark:bg-slate-800 dark:text-slate-200"
              >
                <Trash2 className="h-3.5 w-3.5 text-red-500" /> Reset to Auto
              </button>
            )}
          </div>
          {error && <p className="text-xs font-semibold text-red-600 dark:text-red-300">{error}</p>}
        </div>
      </div>
    </div>
  );
}
