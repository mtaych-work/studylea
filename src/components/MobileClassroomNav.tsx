"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Check, ChevronDown } from "lucide-react";

export type MobileNavItem = {
  key: string;
  label: string;
  href: string;
  selected: boolean;
};

export default function MobileClassroomNav({ items }: { items: MobileNavItem[] }) {
  const [open, setOpen] = useState(false);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const current = items.find((item) => item.selected) ?? items[0];

  useEffect(() => {
    if (!open) return;
    function onPointerDown(e: MouseEvent) {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  if (!current) return null;

  return (
    <div ref={wrapperRef} className="relative border-t border-gray-100 px-4 py-2 dark:border-white/5 md:hidden">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="menu"
        className="flex w-full items-center justify-between gap-2 rounded-xl border border-gray-200 bg-white/90 px-3.5 py-2.5 text-sm font-bold text-gray-900 shadow-sm transition hover:border-teal-300 dark:border-white/10 dark:bg-slate-800/90 dark:text-white dark:hover:border-teal-400/40"
      >
        <span className="flex min-w-0 items-center gap-2">
          <span className="h-2 w-2 shrink-0 rounded-full bg-teal-600 dark:bg-teal-300" aria-hidden="true" />
          <span className="truncate">{current.label}</span>
        </span>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-gray-500 transition-transform dark:text-slate-300 ${open ? "rotate-180" : ""}`}
          aria-hidden="true"
        />
      </button>

      {open && (
        <nav
          role="menu"
          aria-label="Classroom sections"
          className="absolute inset-x-4 top-full z-30 mt-1.5 overflow-hidden rounded-2xl border border-gray-200 bg-white p-1.5 shadow-xl dark:border-white/10 dark:bg-slate-800"
        >
          {items.map((item) => (
            <Link
              key={item.key}
              href={item.href}
              role="menuitem"
              aria-current={item.selected ? "page" : undefined}
              onClick={() => setOpen(false)}
              className={`flex items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition ${
                item.selected
                  ? "bg-teal-700 text-white dark:bg-teal-300 dark:text-slate-950"
                  : "text-gray-700 hover:bg-teal-50 hover:text-teal-800 dark:text-slate-200 dark:hover:bg-white/5 dark:hover:text-teal-200"
              }`}
            >
              <span>{item.label}</span>
              {item.selected && <Check className="h-4 w-4 shrink-0" aria-hidden="true" />}
            </Link>
          ))}
        </nav>
      )}
    </div>
  );
}
