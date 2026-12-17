"use client";

import { useState } from "react";
import { ChevronDown, Sparkles } from "lucide-react";
import type { DeepDive } from "@/lib/deep-dives";

export default function LearnMore({ items }: { items: DeepDive[] }) {
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  if (items.length === 0) return null;

  return (
    <div className="mt-5 space-y-2">
      {items.map((item, index) => {
        const isOpen = openIndex === index;
        return (
          <div key={`${index}-${item.topic}`} className="rounded-xl border border-indigo-200 bg-white/80 dark:border-white/10 dark:bg-white/[0.04]">
            <button
              type="button"
              onClick={() => setOpenIndex(isOpen ? null : index)}
              aria-expanded={isOpen}
              className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left text-sm font-bold text-indigo-900 transition hover:text-indigo-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 dark:text-indigo-300 dark:hover:text-indigo-200"
            >
              <span className="inline-flex items-center gap-2">
                <Sparkles className="h-4 w-4" aria-hidden="true" />
                Learn more: {item.topic}
              </span>
              <ChevronDown className={`h-4 w-4 shrink-0 transition-transform ${isOpen ? "rotate-180" : ""}`} aria-hidden="true" />
            </button>
            {isOpen && (
              <p className="whitespace-pre-line border-t border-indigo-200 px-4 py-3 text-base leading-relaxed text-slate-900 dark:border-white/10 dark:text-slate-200">
                {item.body}
              </p>
            )}
          </div>
        );
      })}
    </div>
  );
}
