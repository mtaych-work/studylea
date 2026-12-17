"use client";

import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";
import { Lightbulb, X } from "lucide-react";
import { usePathname } from "next/navigation";

type Tip = { title: string; message: string; href: string; action: string };

const learnerTips: Tip[] = [
  { title: "Suggest a course", message: "Want to learn something new? Send the admin a course request and check its status in your profile.", href: "/course-request", action: "Request a course" },
  { title: "Follow a learning path", message: "Learning paths keep lessons from a topic in order and track your progress through them.", href: "/paths", action: "Explore learning paths" },
  { title: "Take a quick brain break", message: "You can turn occasional quiz challenges on or off in your profile under Learning extras.", href: "/profile", action: "Manage brain breaks" },
  { title: "Tune your lesson feed", message: "Choose topics to prioritize, or select Surprise me to explore lessons from any topic.", href: "/profile", action: "Tune your feed" },
];

const adminTips: Tip[] = [
  { title: "Follow a learning path", message: "Learning paths keep lessons from a topic in order and track your progress through them.", href: "/paths", action: "Explore learning paths" },
  { title: "Take a quick brain break", message: "You can turn occasional quiz challenges on or off in your profile under Learning extras.", href: "/profile", action: "Manage brain breaks" },
  { title: "Tune your lesson feed", message: "Choose topics to prioritize, or select Surprise me to explore lessons from any topic.", href: "/profile", action: "Tune your feed" },
];

const AppTipsContext = createContext(false);

export function AppTipsProvider({ children }: { children: React.ReactNode }) {
  return <AppTipsContext.Provider value={true}>{children}</AppTipsContext.Provider>;
}

export default function AppTips() {
  const enabled = useContext(AppTipsContext);
  const pathname = usePathname();
  const isAdmin = pathname.startsWith("/admin");
  const tips = isAdmin ? adminTips : learnerTips;
  const [tipIndex, setTipIndex] = useState(0);
  const [glowing, setGlowing] = useState(false);
  const [open, setOpen] = useState(false);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const [shiftX, setShiftX] = useState(0);

  useLayoutEffect(() => {
    if (!open || !wrapperRef.current) return;
    const rect = wrapperRef.current.getBoundingClientRect();
    const viewportWidth = window.innerWidth;
    const width = Math.min(320, viewportWidth - 32);
    const naturalLeft = rect.right - width;
    const targetLeft = viewportWidth < 640 ? (viewportWidth - width) / 2 : naturalLeft;
    const clampedLeft = Math.min(Math.max(targetLeft, 16), viewportWidth - 16 - width);
    setShiftX(clampedLeft - naturalLeft);
  }, [open]);

  useEffect(() => {
    if (!enabled) return;
    setOpen(false);
    try {
      const visits = Number(window.localStorage.getItem("mindvault-tip-visits") || "0");
      setTipIndex(visits % tips.length);
      setGlowing(visits % 3 === 0);
      window.localStorage.setItem("mindvault-tip-visits", String(visits + 1));
    } catch {
      setTipIndex(Math.floor(Math.random() * tips.length));
      setGlowing(true);
    }
  }, [enabled, pathname, tips.length]);

  if (!enabled) return null;
  const tip = tips[tipIndex] ?? tips[0];
  return <div className="relative" ref={wrapperRef}>
    <button type="button" onClick={() => setOpen((value) => !value)} aria-label={open ? "Close app tip" : "Show an app tip"} aria-expanded={open} aria-controls="app-tip-popover" title="App tips" className={`relative flex h-11 w-11 items-center justify-center rounded-full border bg-white shadow-lg transition hover:-translate-y-0.5 hover:shadow-xl dark:bg-slate-800 ${glowing ? "border-amber-400 text-amber-600 shadow-amber-200/70 dark:border-amber-300/40 dark:text-amber-300 dark:shadow-amber-900/30" : "border-gray-200 text-gray-700 dark:border-white/10 dark:text-slate-300"}`}>
      <Lightbulb className={`h-5 w-5 ${glowing ? "animate-pulse" : ""}`} />
      {glowing && <span className="absolute right-0.5 top-0.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-amber-500 dark:border-slate-800" />}
    </button>
    {open && <section id="app-tip-popover" role="dialog" aria-label="App tip" style={{ transform: `translateX(${shiftX}px)` }} className="absolute right-0 top-full z-50 mt-2 w-[min(20rem,calc(100vw-2rem))] rounded-2xl border border-sky-300 bg-sky-100 p-4 shadow-2xl dark:border-amber-300/20 dark:bg-slate-800">
      <div className="flex items-start gap-3"><span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-200 text-sky-700 dark:bg-amber-300/15 dark:text-amber-200"><Lightbulb className="h-5 w-5" /></span><div className="min-w-0 flex-1"><h2 className="font-bold text-gray-900 dark:text-white">{tip.title}</h2><p className="mt-1 text-sm leading-5 text-gray-600 dark:text-slate-300">{tip.message}</p><Link href={tip.href} onClick={() => setOpen(false)} className="mt-3 inline-flex text-sm font-bold text-teal-900 underline underline-offset-4 dark:text-teal-300">{tip.action}<span aria-hidden="true" className="ml-1">→</span></Link></div><button type="button" aria-label="Close tip" onClick={() => setOpen(false)} className="rounded-lg p-1 text-gray-600 dark:text-gray-400 hover:bg-gray-100 hover:text-gray-700 dark:hover:bg-white/10 dark:hover:text-white"><X className="h-4 w-4" /></button></div>
      {tips.length > 1 && <button type="button" onClick={() => setTipIndex((index) => (index + 1) % tips.length)} className="mt-3 w-full border-t border-gray-100 pt-3 text-left text-sm font-semibold text-gray-700 hover:text-teal-700 dark:border-white/10 dark:text-slate-400 dark:hover:text-teal-300">Show another tip</button>}
    </section>}
  </div>;
}
