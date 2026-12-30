"use client";

import { createContext, useContext, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Lightbulb, X } from "lucide-react";
import { usePathname } from "next/navigation";

type Tip = { title: string; message: string; href: string; action: string; classroomSubpath?: string };
type ClassroomOption = { id: string; name: string; subject: string };

function getLearnerTips(classroomId?: string): Tip[] {
  const inClass = (subpath: string) => (classroomId ? `/classes/${classroomId}/${subpath}` : "/classes");
  return [
    { title: "Follow a learning path", message: "Learning paths keep lessons from a topic in order and track your progress through them.", href: classroomId ? inClass("paths") : "/paths", action: "Explore learning paths", classroomSubpath: "paths" },
    { title: "Tune your lesson feed", message: "Choose topics to prioritize, or select Surprise me to explore lessons from any topic.", href: "/profile", action: "Tune your feed" },
    { title: "Your look follows your account", message: "Surface Mood, Accent Color, Wallpaper, font size, and light/dark mode are saved to your account—even on shared computers.", href: "/profile", action: "Customize appearance" },
    { title: "Practice with timed Flash Cards", message: "Open the Flash Cards tab inside your classroom to flip through decks, beat the timer, and earn daily coins.", href: inClass("flashcards"), action: "Open Flash Cards", classroomSubpath: "flashcards" },
    { title: "Run your own DIY quiz", message: "Pick topics, question formats, count, and time limit inside your classroom's Quizzes tab to practice at your own pace.", href: inClass("quizzes"), action: "Open Quizzes", classroomSubpath: "quizzes" },
    { title: "Save lessons as clean PDFs", message: "Use Print / Save PDF inside any lesson for crisp, light-mode paper notes with wrapping code blocks and tables.", href: inClass("learn"), action: "Browse lessons", classroomSubpath: "learn" },
    { title: "Join a Challenge Group", message: "Team up with classmates in your classroom's Challenge Groups tab to climb the group leaderboard together.", href: inClass("groups"), action: "Open Challenge Groups", classroomSubpath: "groups" },
    { title: "Check the Leaderboard", message: "Open your classroom's Leaderboard tab to see Top 5 Individual and Group rankings across This Week, Month, and All Time.", href: inClass("leaderboard"), action: "Open Leaderboard", classroomSubpath: "leaderboard" },
    { title: "Track activity & coins", message: "Visit My Activity inside your classroom to review your completed quizzes, flash card sessions, and coins earned.", href: inClass("activity"), action: "Open My Activity", classroomSubpath: "activity" },
    { title: "Share a lesson", message: "Use the Share button inside a lesson to create a temporary read-only link you can send to friends or classmates.", href: inClass("learn"), action: "Browse lessons", classroomSubpath: "learn" },
    { title: "Take tutor-assigned quizzes", message: "Open your classroom's Quizzes tab to take timed quizzes prepared by your tutor and review your graded breakdown afterward.", href: inClass("quizzes"), action: "Go to Quizzes", classroomSubpath: "quizzes" },
    { title: "Revisit saved lessons", message: "Bookmark any lesson to find it quickly later in your Saved Lessons tab.", href: classroomId ? inClass("saved") : "/saved", action: "Open Saved Lessons", classroomSubpath: "saved" },
    { title: "Explore lessons", message: "Browse all lessons assigned to your classroom, filter by topic, and pick up right where you left off.", href: inClass("learn"), action: "Explore lessons", classroomSubpath: "learn" },
  ];
}

const tutorTips: Tip[] = [
  { title: "Export offline interactive quizzes", message: "Click Export on any quiz you created to download a standalone HTML quiz with timer and auto-grading—no internet or StudyLea access required.", href: "/tutor/quizzes", action: "Open Quizzes" },
  { title: "Control attachment downloads", message: "Use the Allow download toggle on PDF, PowerPoint, and file panels in Edit Lesson to hide or show download options for students.", href: "/tutor/lessons", action: "Manage lessons" },
  { title: "Use Markdown panel templates", message: "Insert ready-made Table, Flash Cards, or Quiz templates and format text quickly with the Markdown toolbar inside Edit Lesson.", href: "/tutor/lessons", action: "Open Lesson Management" },
  { title: "Preview as a student first", message: "Open full-page student previews for draft Question Banks, Quizzes, and Flash Cards to verify formatting before publishing.", href: "/tutor/quizzes", action: "Preview quizzes" },
  { title: "Set Flash Card time limits", message: "Configure 1–60 minute timed runs across randomized assigned cards for each classroom Flash Card deck.", href: "/tutor/quizzes", action: "Configure Flash Cards" },
  { title: "Review progress & Trash Bin", message: "Inspect class and individual student breakdowns in Progress Reports, or restore removed items from your Trash Bin.", href: "/tutor/progress", action: "View Progress Reports" },
  { title: "Your look follows your account", message: "Accent Color, Surface Mood, Wallpaper, and font preferences are saved per account and apply immediately at sign-in.", href: "/profile", action: "Customize appearance" },
];

const adminTips: Tip[] = [
  { title: "Accounts are managed centrally", message: "Public self-registration is disabled. Create tutor and student accounts or import CSV rosters from User Management.", href: "/admin/users", action: "Open User Management" },
  { title: "Restore deleted accounts", message: "Filter Deletion Records by Student Name or Student ID to restore accounts along with saved profiles and linked records.", href: "/admin/deletion-logs", action: "View Deletion Records" },
  { title: "Set default temporary passwords", message: "Configure the default password used for newly created, CSV-imported, and legacy restored accounts in User Management.", href: "/admin/users", action: "Configure defaults" },
  { title: "CLI first-admin recovery", message: "If the database is ever reset, run scripts\\create-admin.cmd or npm run db:create-admin to create or recover an admin account.", href: "/guide", action: "Open User Guide" },
  { title: "Share LLM providers selectively", message: "Configure system LLM API keys and choose which tutors can access them from the Providers panel.", href: "/admin", action: "Open Admin Dashboard" },
  { title: "Keep platform links up to date", message: "Manage your User Guide URL, Support email, Terms, Privacy, and voluntary contribution settings in Admin.", href: "/admin", action: "Manage settings" },
  { title: "Per-user appearance settings", message: "Every user's Accent Color, Surface Mood, dark/light mode, and font choices are isolated to their own account.", href: "/profile", action: "Customize appearance" },
];

const AppTipsContext = createContext(false);

export function AppTipsProvider({ children }: { children: React.ReactNode }) {
  return <AppTipsContext.Provider value={true}>{children}</AppTipsContext.Provider>;
}

export default function AppTips() {
  const enabled = useContext(AppTipsContext);
  const pathname = usePathname();
  const [userRole, setUserRole] = useState<string | null>(null);
  const effectiveRole = userRole ?? (pathname.startsWith("/admin") ? "ADMIN" : pathname.startsWith("/tutor") ? "TUTOR" : "STUDENT");
  const isAdmin = effectiveRole === "ADMIN";
  const isTutor = effectiveRole === "TUTOR";
  const classMatch = pathname.match(/^\/classes\/([^/]+)/);
  const urlClassroomId = classMatch?.[1];
  const [classrooms, setClassrooms] = useState<ClassroomOption[]>([]);
  const [selectedClassroomId, setSelectedClassroomId] = useState<string>("");
  const classroomId = urlClassroomId ?? (classrooms.length === 1 ? classrooms[0].id : selectedClassroomId || undefined);
  const tips = isAdmin ? adminTips : isTutor ? tutorTips : getLearnerTips(classroomId);

  useEffect(() => {
    if (!enabled) return;
    let active = true;
    fetch("/api/auth/session")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active) return;
        const role = typeof data?.user?.role === "string" ? data.user.role.toUpperCase() : null;
        if (role) setUserRole(role);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [enabled]);

  useEffect(() => {
    if (!enabled || isAdmin || isTutor || urlClassroomId) return;
    let active = true;
    fetch("/api/classes")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active) return;
        const list: ClassroomOption[] = Array.isArray(data?.classrooms) ? data.classrooms : [];
        setClassrooms(list);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [enabled, isAdmin, isTutor, urlClassroomId]);
  const [tipIndex, setTipIndex] = useState(0);
  const [glowing, setGlowing] = useState(false);
  const [open, setOpen] = useState(false);
  const wrapperRef = useRef<HTMLDivElement>(null);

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
  const needsClassroomChoice = !isAdmin && !isTutor && !urlClassroomId && classrooms.length > 1 && Boolean(tip.classroomSubpath);
  return <div className="relative" ref={wrapperRef}>
    <button type="button" onClick={() => setOpen((value) => !value)} aria-label={open ? "Close app tip" : "Show an app tip"} aria-expanded={open} aria-controls="app-tip-popover" title="App tips" className={`relative inline-flex h-[40px] w-[40px] items-center justify-center rounded-xl border bg-white/70 shadow-sm transition hover:bg-white/90 dark:bg-white/5 dark:hover:bg-white/10 ${glowing ? "border-amber-400/70 text-amber-600 hover:border-amber-400 dark:border-amber-300/40 dark:text-amber-300 dark:hover:border-amber-300/60" : "border-gray-200 text-gray-600 hover:border-teal-300 hover:text-teal-700 dark:border-white/10 dark:text-slate-300 dark:hover:border-teal-300/30 dark:hover:text-teal-200"}`}>
      <Lightbulb className={`h-[20px] w-[20px] ${glowing ? "animate-pulse" : ""}`} />
      {glowing && <span className="absolute right-[6px] top-[6px] h-[8px] w-[8px] rounded-full bg-amber-500 ring-1 ring-white/60 dark:bg-amber-400 dark:ring-black/30" />}
    </button>
    {open && <section id="app-tip-popover" role="dialog" aria-label="App tip" className="fixed inset-x-4 top-[4.5rem] z-50 mx-auto max-w-sm rounded-2xl border border-sky-300 bg-sky-100 p-4 shadow-2xl dark:border-amber-300/20 dark:bg-slate-800 sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mx-0 sm:mt-2 sm:w-80 sm:max-w-none">
      <div className="flex items-start gap-3"><span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-200 text-sky-700 dark:bg-amber-300/15 dark:text-amber-200"><Lightbulb className="h-5 w-5" /></span><div className="min-w-0 flex-1"><h2 className="font-bold text-gray-900 dark:text-white">{tip.title}</h2><p className="mt-1 text-sm leading-5 text-gray-600 dark:text-slate-300">{tip.message}</p>{needsClassroomChoice && (
        <div className="mt-3">
          <p className="mb-1.5 text-xs font-bold text-gray-700 dark:text-slate-200">Select classroom:</p>
          <div className="flex flex-col gap-1.5">
            {classrooms.map((c) => (
              <Link
                key={c.id}
                href={`/classes/${c.id}/${tip.classroomSubpath}`}
                onClick={() => { setSelectedClassroomId(c.id); setOpen(false); }}
                className="rounded-lg border border-sky-300 bg-white/90 px-2.5 py-1.5 text-xs font-bold text-slate-800 transition hover:border-teal-500 hover:bg-teal-50 dark:border-white/10 dark:bg-slate-900 dark:text-slate-100 dark:hover:border-teal-400/50 dark:hover:bg-teal-400/10"
              >
                {c.name} <span className="font-normal text-slate-500 dark:text-slate-400">({c.subject})</span>
              </Link>
            ))}
          </div>
        </div>
      )}{!needsClassroomChoice && <Link href={tip.href} onClick={() => setOpen(false)} className="mt-3 inline-flex text-sm font-bold text-teal-900 underline underline-offset-4 dark:text-teal-300">{tip.action}<span aria-hidden="true" className="ml-1">→</span></Link>}</div><button type="button" aria-label="Close tip" onClick={() => setOpen(false)} className="rounded-lg p-1 text-gray-600 dark:text-gray-400 hover:bg-gray-100 hover:text-gray-700 dark:hover:bg-white/10 dark:hover:text-white"><X className="h-4 w-4" /></button></div>
      {tips.length > 1 && <button type="button" onClick={() => setTipIndex((index) => (index + 1) % tips.length)} className="mt-3 w-full border-t border-gray-100 pt-3 text-left text-sm font-semibold text-gray-700 hover:text-teal-700 dark:border-white/10 dark:text-slate-400 dark:hover:text-teal-300">Show another tip</button>}
    </section>}
  </div>;
}
