"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Coins, X } from "lucide-react";

type CoinBadgeProps = {
  description: string;
  title?: string;
};

export default function CoinBadge({ description, title = "How to earn Coins" }: CoinBadgeProps) {
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  return (
    <>
      <button
        type="button"
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setOpen(true);
        }}
        className="inline-flex items-center gap-1 rounded-full border border-amber-400 bg-amber-100 px-2.5 py-0.5 text-[11px] font-extrabold text-amber-900 shadow-sm transition hover:bg-amber-200 dark:border-amber-400/50 dark:bg-amber-400/20 dark:text-amber-200 dark:hover:bg-amber-400/30"
        title="Click to see how to earn coins"
      >
        <Coins className="h-3.5 w-3.5 text-amber-500 dark:text-amber-300" />
        Coins
      </button>

      {open &&
        mounted &&
        createPortal(
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setOpen(false);
            }}
          >
            <div
              className="w-full max-w-sm rounded-3xl border border-amber-300 bg-white p-6 shadow-xl dark:border-amber-400/30 dark:bg-slate-800"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
              }}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-amber-100 dark:bg-amber-400/20">
                    <Coins className="h-5 w-5 text-amber-500 dark:text-amber-300" />
                  </span>
                  <h3 className="text-lg font-black text-navy dark:text-white">{title}</h3>
                </div>
                <button
                  type="button"
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setOpen(false);
                  }}
                  aria-label="Close"
                  className="rounded-lg p-1 text-slate-500 hover:bg-slate-100 dark:hover:bg-white/10"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="mt-4 space-y-2.5 text-sm leading-relaxed text-slate-700 dark:text-slate-200">
                {description.split(/\n\s*\n/).map((para, idx) => (
                  <p key={idx}>{para}</p>
                ))}
              </div>
              <div className="mt-5 flex justify-end">
                <button
                  type="button"
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setOpen(false);
                  }}
                  className="rounded-xl bg-amber-500 px-4 py-2 text-xs font-bold text-amber-950 hover:bg-amber-400"
                >
                  Got it
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
