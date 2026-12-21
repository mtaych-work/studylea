"use client";

import { useEffect, useState } from "react";
import { Maximize2, Minimize2, MoveHorizontal } from "lucide-react";
import LessonReader, { type ReaderLesson } from "@/components/LessonReader";
import ThemeToggle from "@/components/ThemeToggle";

export default function SharedLessonViewer({ lesson }: { lesson: ReaderLesson }) {
  const [wideWidth, setWideWidth] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    function handleChange() {
      setIsFullscreen(Boolean(document.fullscreenElement));
    }
    document.addEventListener("fullscreenchange", handleChange);
    return () => document.removeEventListener("fullscreenchange", handleChange);
  }, []);

  async function toggleFullscreen() {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Ignore if browser blocks fullscreen API.
    }
  }

  return (
    <>
      <header className="sticky top-0 z-20 flex h-14 items-center justify-end gap-2 border-b border-gray-200 bg-white/85 px-4 backdrop-blur-xl dark:border-white/10 dark:bg-[#172625]/90 sm:px-6">
        <button
          type="button"
          onClick={() => setWideWidth((v) => !v)}
          title={wideWidth ? "Use standard reading width" : "Expand lesson to fit screen width"}
          className={`inline-flex h-9 items-center gap-1.5 rounded-xl border px-3 text-xs font-bold shadow-sm transition sm:text-sm ${
            wideWidth
              ? "border-teal-600 bg-teal-50 text-teal-800 dark:border-teal-400/40 dark:bg-teal-400/15 dark:text-teal-200"
              : "border-gray-200 bg-white/70 text-gray-600 hover:bg-slate-50 dark:border-white/10 dark:bg-white/5 dark:text-slate-300"
          }`}
        >
          <MoveHorizontal className="h-4 w-4" />
          <span className="hidden sm:inline">{wideWidth ? "Standard Width" : "Fit Screen Width"}</span>
        </button>
        <button
          type="button"
          onClick={() => void toggleFullscreen()}
          title={isFullscreen ? "Exit fullscreen" : "View fullscreen"}
          className={`inline-flex h-9 items-center gap-1.5 rounded-xl border px-3 text-xs font-bold shadow-sm transition sm:text-sm ${
            isFullscreen
              ? "border-teal-600 bg-teal-50 text-teal-800 dark:border-teal-400/40 dark:bg-teal-400/15 dark:text-teal-200"
              : "border-gray-200 bg-white/70 text-gray-600 hover:bg-slate-50 dark:border-white/10 dark:bg-white/5 dark:text-slate-300"
          }`}
        >
          {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
          <span className="hidden sm:inline">{isFullscreen ? "Exit Fullscreen" : "Fullscreen"}</span>
        </button>
        <ThemeToggle />
      </header>
      <div className={`mx-auto px-4 py-8 transition-all sm:px-6 lg:px-8 ${wideWidth ? "w-full max-w-none lg:px-10" : "max-w-3xl"}`}>
        <LessonReader lesson={lesson} />
      </div>
    </>
  );
}
