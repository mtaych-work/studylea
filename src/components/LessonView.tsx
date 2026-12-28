/**
 * Lesson page for signed-in learners: shows one lesson with save, share, and quiz features.
 *
 * Change history:
 * - 2026-12-17: Preserved module context from ?module=<id> in lesson fetches, saved links, back navigation, and next-lesson links so lessons opened inside a module stay within that module.
 * - 2026-12-15: Made lesson save, share and edit actions span the available width on mobile and fixed mobile share overflow.
 * - 2026-12-14: Brain-breaks are offered at most every third lesson completion with a 25% random chance, and the profile preference disables them completely.
 * - 2026-12-14: Applied the lesson category theme to the page shell, learning-path progress, and continue panel.
 * - 2026-12-14: Shared lesson view moved out of the Next.js route module for guest and signed-in pages.
 * - Changed: lesson URLs use an opaque urlKey instead of the internal lesson ID, so the address bar no longer exposes IDs (2026-12-13).
 * - Changed: added a Share button beside Save that creates a read-only, expiring share link (learners only, not guest mode).
 * - Changed: admins see the lesson ID pill in the lesson header (2026-12-13).
 */
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { XCircle, ArrowLeft, ArrowRight, Home, Bookmark, MoveHorizontal, Pencil, Printer } from "lucide-react";
import ThemeToggle from "@/components/ThemeToggle";
import IdealeaBrand from "@/components/IdealeaBrand";
import SaveLessonButton from "@/components/SaveLessonButton";
import ShareLessonButton from "@/components/ShareLessonButton";
import QuickChallenge, { type QuickChallengeItem } from "@/components/QuickChallenge";
import LessonReader from "@/components/LessonReader";
import { LessonViewDialog } from "@/components/admin/LessonReviewDialogs";

interface Lesson {
  id: string;
  urlKey: string;
  title: string;
  slug: string;
  description: string | null;
  category: { name: string; color?: string | null } | null;
  estimatedMinutes: number | null;
  contents: Array<{
    id: string;
    type: string;
    content: string;
    order: number;
  }>;
}

interface NextLesson {
  id: string;
  urlKey: string;
  title: string;
  categoryName: string;
}
interface LearningPathProgress {
  categoryName: string;
  position: number;
  total: number;
  completed: number;
}

/** Builds the lesson API URL with optional learning-path and module context query parameters. */
function buildLessonApiUrl(key: string, pathId: string | null, moduleId: string | null, guestMode: boolean) {
  const query = new URLSearchParams();
  if (pathId) query.set("path", pathId);
  if (moduleId && !guestMode) query.set("module", moduleId);
  const queryString = query.toString();
  return `${guestMode ? "/api/guest/lessons" : "/api/lessons"}/by-key/${key}${queryString ? `?${queryString}` : ""}`;
}

/** Builds a lesson link that preserves learning-path and module context when present. */
function buildLessonHref(urlKey: string, pathId: string | null, moduleId: string | null, guestMode: boolean) {
  const query = new URLSearchParams();
  if (pathId) query.set("path", pathId);
  if (moduleId && !guestMode) query.set("module", moduleId);
  const queryString = query.toString();
  return `${guestMode ? "/try/lesson" : "/lessons"}/${urlKey}${queryString ? `?${queryString}` : ""}`;
}

/** Shared view for the lesson page and the guest try page. guestMode switches links, saving and back navigation. */
export default function LessonView({ params, guestMode = false }: { params: { key: string }; guestMode?: boolean }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const pathId = searchParams.get("path");
  const moduleId = searchParams.get("module");
  const moduleContext = !guestMode && moduleId ? moduleId : null;
  const backHref = moduleContext ? `/classes/${moduleContext}` : "/dashboard";
  const savedHref = moduleContext ? `/classes/${moduleContext}/saved` : "/saved";
  const [lesson, setLesson] = useState<Lesson | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [nextLesson, setNextLesson] = useState<NextLesson | null>(null);
  const [viewerId, setViewerId] = useState("");
  const [isAdmin, setIsAdmin] = useState(false);
  const [canTutorEdit, setCanTutorEdit] = useState(false);
  const [viewingLesson, setViewingLesson] = useState(false);
  const [quickChallenges, setQuickChallenges] = useState<QuickChallengeItem[]>([]);
  const [learningPath, setLearningPath] = useState<LearningPathProgress | null>(null);
  const [continuing, setContinuing] = useState(false);
  const [continueError, setContinueError] = useState("");
  const [showBrainBreak, setShowBrainBreak] = useState(false);
  const [brainBreaksEnabled, setBrainBreaksEnabled] = useState(true);
  const [wideWidth, setWideWidth] = useState(false);

  useEffect(() => {
    if (guestMode) return;
    fetch("/api/profile/preferences")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.preferences && typeof data.preferences.brainBreaksEnabled === "boolean") {
          setBrainBreaksEnabled(data.preferences.brainBreaksEnabled);
        }
      })
      .catch(() => {});
  }, [guestMode]);

  useEffect(() => {
    setLoading(true);
    setLesson(null);
    fetch(buildLessonApiUrl(params.key, pathId, moduleId, guestMode))
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          setLoadError(`${res.status} ${data.error ?? res.statusText}`);
          return;
        }
        setLesson(data.lesson);
        setNextLesson(data.nextLesson ?? null);
        setViewerId(data.viewerId ?? "");
        setIsAdmin(Boolean(data.isAdmin));
        setCanTutorEdit(Boolean(data.canTutorEdit));
        setQuickChallenges(data.quickChallenges ?? []);
        setLearningPath(data.learningPath ?? null);
      })
      .catch((err) => {
        setLoadError(err instanceof Error ? err.message : "Request failed");
      })
      .finally(() => {
        setLoading(false);
      });
  }, [guestMode, moduleId, params.key, pathId]);

  async function reloadLesson() {
    const res = await fetch(buildLessonApiUrl(params.key, pathId, moduleId, guestMode));
    const data = await res.json().catch(() => ({}));
    if (res.ok && data.lesson) setLesson(data.lesson);
  }

  function lessonHref(lessonUrlKey: string) {
    return buildLessonHref(lessonUrlKey, pathId, moduleId, guestMode);
  }

  function shouldOfferBrainBreak(availableChallengeCount: number): boolean {
    if (!brainBreaksEnabled) return false;
    if (availableChallengeCount < 1) return false;
    const counterKey = "mindvault-brain-break-completions";
    const previous = Number.parseInt(window.localStorage.getItem(counterKey) ?? "0", 10);
    const completions = Number.isFinite(previous) ? previous + 1 : 1;
    window.localStorage.setItem(counterKey, String(completions));
    return completions % 3 === 0 && Math.random() < 0.25;
  }

  function continueWithoutBrainBreak() {
    setShowBrainBreak(false);
    router.push(nextLesson ? lessonHref(nextLesson.urlKey) : guestMode ? "/try" : backHref);
  }

  async function finishAndContinue() {
    if (!lesson) return;
    setContinuing(true);
    setContinueError("");
    try {
      if (guestMode) {
        if (shouldOfferBrainBreak(quickChallenges.length)) {
          setShowBrainBreak(true);
          setContinuing(false);
        } else {
          router.push(nextLesson ? lessonHref(nextLesson.urlKey) : "/try");
        }
        return;
      }
      const response = await fetch("/api/progress", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lessonId: lesson.id }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not save your progress");
      if (shouldOfferBrainBreak(quickChallenges.length)) {
        setShowBrainBreak(true);
        setContinuing(false);
      } else {
        router.push(nextLesson ? lessonHref(nextLesson.urlKey) : backHref);
      }
    } catch (error) {
      setContinueError(error instanceof Error ? error.message : "Could not save your progress");
      setContinuing(false);
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-indigo-600"></div>
      </div>
    );
  }

  if (!lesson) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="max-w-md text-center bg-rose-200 rounded-2xl shadow-sm p-8 border border-rose-400 dark:bg-rose-100 dark:border-rose-300">
          <XCircle className="mx-auto mb-4 h-12 w-12 text-red-500" />
          <h1 className="text-xl font-semibold text-slate-900">Lesson not found</h1>
          <p className="text-slate-700 dark:text-slate-500 mt-2">The lesson you&apos;re looking for doesn&apos;t exist.</p>
          {loadError && (
            <p className="text-sm text-slate-600 mt-3 font-mono break-all">Details: {loadError}</p>
          )}
          <button
            onClick={() => router.push(guestMode ? "/try" : backHref)}
            className="mt-6 inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 transition"
          >
            <ArrowLeft className="h-4 w-4" /> {guestMode ? "Back to sample lessons" : moduleContext ? "Back to module" : "Back to dashboard"}
          </button>
        </div>
      </div>
    );
  }

  function recordChallengeAnswer(challenge: QuickChallengeItem, selectedIndex: number) {
    fetch("/api/challenge-attempts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ brainBreakId: challenge.id, selectedIndex }),
    }).catch((error) => console.error("Could not save challenge result", error));
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-50 via-white to-slate-50 dark:from-[#101a1a] dark:via-[#172625] dark:to-[#211e38]">
      {/* Header */}
      <header className="bg-white/80 backdrop-blur border-b border-slate-200 sticky top-0 z-20 dark:bg-[#172625]/90 dark:border-white/10 print:hidden">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between gap-3 h-16">
            <div className="flex min-w-0 items-center gap-2">
              <Link href={guestMode ? "/try" : "/dashboard"} aria-label="Idealea home" className="rounded transition hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500"><IdealeaBrand /></Link>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={() => window.print()}
                title="Print or save this lesson as a PDF"
                className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-gray-200 bg-white/70 px-3 text-sm font-semibold text-gray-600 shadow-sm transition hover:border-teal-300 hover:bg-teal-50 hover:text-teal-700 dark:border-white/10 dark:bg-white/5 dark:text-slate-300 dark:hover:border-teal-300/30 dark:hover:bg-teal-300/10 dark:hover:text-teal-200"
              >
                <Printer className="h-4 w-4" aria-hidden="true" />
                <span className="hidden sm:inline">Export PDF</span>
              </button>
              <button
                type="button"
                onClick={() => setWideWidth((v) => !v)}
                title={wideWidth ? "Use standard reading width" : "Expand panels to fit screen width"}
                className={`inline-flex h-10 items-center gap-1.5 rounded-xl border px-3 text-sm font-semibold shadow-sm transition ${
                  wideWidth
                    ? "border-teal-600 bg-teal-50 text-teal-800 dark:border-teal-400/40 dark:bg-teal-400/15 dark:text-teal-200"
                    : "border-gray-200 bg-white/70 text-gray-600 hover:bg-slate-50 dark:border-white/10 dark:bg-white/5 dark:text-slate-300"
                }`}
              >
                <MoveHorizontal className="h-4 w-4" aria-hidden="true" />
                <span className="hidden sm:inline">{wideWidth ? "Standard Width" : "Fit Screen"}</span>
              </button>
              <ThemeToggle />
              {guestMode && <Link href="/" aria-label="Main page" className="inline-flex h-10 items-center gap-2 rounded-xl border border-gray-200 bg-white/70 px-3.5 text-sm font-semibold text-gray-600 shadow-sm transition hover:border-teal-300 hover:bg-teal-100 hover:text-teal-700 dark:border-white/10 dark:bg-white/5 dark:text-slate-300 dark:hover:border-teal-300/30 dark:hover:bg-teal-300/10 dark:hover:text-teal-200"><Home className="h-4 w-4" aria-hidden="true" /><span className="hidden sm:inline">Main page</span></Link>}
              {!guestMode && <Link href={savedHref} className="inline-flex h-10 items-center gap-2 rounded-xl border border-gray-200 bg-white/70 px-3.5 text-sm font-semibold text-gray-600 shadow-sm transition hover:border-amber-300 hover:bg-amber-100 hover:text-amber-700 dark:border-white/10 dark:bg-white/5 dark:text-slate-300 dark:hover:border-amber-300/30 dark:hover:bg-amber-300/10 dark:hover:text-amber-200"><Bookmark className="h-4 w-4" aria-hidden="true" /><span className="hidden sm:inline">Saved</span></Link>}
              <button
                onClick={() => router.push(guestMode ? "/try" : backHref)}
                aria-label="Back"
                className="inline-flex h-10 items-center gap-2 rounded-xl border border-gray-200 bg-white/70 px-3.5 text-sm font-semibold text-gray-600 shadow-sm transition hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700 dark:border-white/10 dark:bg-white/5 dark:text-slate-300 dark:hover:border-indigo-300/30 dark:hover:bg-indigo-300/10 dark:hover:text-indigo-200"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" /> <span className="hidden sm:inline">Back</span>
              </button>
            </div>
          </div>
        </div>
      </header>

      <main className={`mx-auto px-4 py-8 sm:px-6 lg:px-8 transition-all ${wideWidth ? "w-full max-w-none" : "max-w-5xl"}`}>
        <LessonReader
          lesson={lesson}
          showLessonId={isAdmin}
          heroFooter={
            <>
              {learningPath && <div className="min-w-0 flex-1 rounded-xl bg-teal-200 px-4 py-3 dark:bg-teal-300/10">
                <div className="flex items-center justify-between gap-3 text-sm"><span className="font-bold text-teal-900 dark:text-teal-100">{learningPath.categoryName} path</span><span className="text-teal-800 dark:text-teal-200">Lesson {learningPath.position} of {learningPath.total} · {learningPath.completed} completed</span></div>
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-teal-900/10 dark:bg-white/10"><div className="h-full rounded-full bg-teal-600 transition-all dark:bg-teal-300" style={{ width: `${Math.round((learningPath.completed / Math.max(learningPath.total, 1)) * 100)}%` }} /></div>
              </div>}
              {viewerId && <SaveLessonButton userId={viewerId} lessonId={lesson.id} className="inline-flex h-10 w-full shrink-0 items-center justify-center gap-2 rounded-xl border border-amber-400 bg-amber-200 px-4 text-sm font-bold text-amber-900 transition hover:bg-amber-300 sm:w-auto dark:border-amber-300/20 dark:bg-amber-300/10 dark:text-amber-100 dark:hover:bg-amber-300/20" />}
              {viewerId && !guestMode && <ShareLessonButton lessonId={lesson.id} className="inline-flex h-10 w-full shrink-0 items-center justify-center gap-2 rounded-xl border border-teal-400 bg-teal-200 px-4 text-sm font-bold text-teal-900 transition hover:bg-teal-300 disabled:opacity-60 sm:w-auto dark:border-teal-300/20 dark:bg-teal-300/10 dark:text-teal-100 dark:hover:bg-teal-300/20" />}
              <button
                type="button"
                onClick={() => window.print()}
                title="Print or save this lesson as a PDF"
                className="inline-flex h-10 w-full shrink-0 items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white/80 px-4 text-sm font-bold text-slate-800 transition hover:bg-white sm:w-auto dark:border-white/20 dark:bg-white/10 dark:text-slate-100 dark:hover:bg-white/20"
              >
                <Printer className="h-4 w-4" aria-hidden="true" /> Print
              </button>
              {isAdmin && !guestMode && (
                <button
                  type="button"
                  onClick={() => setViewingLesson(true)}
                  title="Edit or enhance this lesson"
                  className="inline-flex h-10 w-full shrink-0 items-center justify-center gap-2 rounded-xl border border-teal-400 bg-teal-200 px-4 text-sm font-bold text-teal-800 transition hover:bg-teal-300 sm:w-auto dark:border-teal-300/20 dark:bg-teal-300/10 dark:text-teal-100 dark:hover:bg-teal-300/20"
                >
                  <Pencil className="h-4 w-4" /> Edit
                </button>
              )}
              {!isAdmin && canTutorEdit && !guestMode && (
                <Link
                  href={`/tutor/lessons/${lesson.id}/edit`}
                  title="Edit this lesson"
                  className="inline-flex h-10 w-full shrink-0 items-center justify-center gap-2 rounded-xl border border-teal-400 bg-teal-200 px-4 text-sm font-bold text-teal-800 transition hover:bg-teal-300 sm:w-auto dark:border-teal-300/20 dark:bg-teal-300/10 dark:text-teal-100 dark:hover:bg-teal-300/20"
                >
                  <Pencil className="h-4 w-4" /> Edit
                </Link>
              )}
            </>
          }
        />

        {viewingLesson && (
          <LessonViewDialog lessonId={lesson.id} onClose={() => setViewingLesson(false)} onSaved={reloadLesson} />
        )}


        <section className="mt-8 overflow-hidden rounded-3xl border border-teal-400 bg-gradient-to-br from-teal-100 via-white to-emerald-100 p-6 shadow-sm dark:border-teal-300/15 dark:from-[#183b36] dark:via-[#172625] dark:to-[#1c3935] sm:p-8 print:hidden">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm font-extrabold uppercase tracking-[.16em] text-teal-900 dark:text-teal-300">Keep the momentum</p>
              <h2 className="mt-1 text-xl font-black text-slate-900 dark:text-white">{nextLesson ? "Your next lesson is ready." : "Nice work. Your session is complete."}</h2>
              {nextLesson && <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">Up next · {nextLesson.categoryName} · <span className="font-semibold">{nextLesson.title}</span></p>}
              {continueError && <p className="mt-2 text-sm font-medium text-red-700 dark:text-red-300" role="alert">{continueError}</p>}
            </div>
            <div className="flex shrink-0 flex-col gap-2 sm:items-end">
              <button type="button" onClick={finishAndContinue} disabled={continuing} className="inline-flex items-center justify-center gap-2 rounded-xl bg-teal-700 px-5 py-3 font-bold text-white shadow-md transition hover:bg-teal-800 disabled:opacity-60 dark:bg-teal-300 dark:text-slate-950 dark:hover:bg-teal-200">
                {continuing ? (guestMode ? "Opening next lesson…" : "Saving progress…") : nextLesson ? "Finish & continue" : "Finish lesson"}<ArrowRight className="h-4 w-4" />
              </button>
              <button type="button" onClick={() => router.push(guestMode ? "/try" : backHref)} className="inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-sm font-semibold text-slate-600 transition hover:bg-white/70 hover:text-teal-800 dark:text-slate-300 dark:hover:bg-white/5 dark:hover:text-teal-200"><Home className="h-4 w-4" /> {guestMode ? "Back to sample lessons" : moduleContext ? "Back to module" : "Back to learning feed"}</button>
            </div>
          </div>
        </section>
      </main>
      {showBrainBreak && <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/65 p-4 backdrop-blur-sm sm:grid sm:place-items-center"><div className="mx-auto w-full max-w-3xl py-6"><QuickChallenge challenges={quickChallenges} onAnswer={guestMode ? undefined : recordChallengeAnswer} onContinue={continueWithoutBrainBreak} onDisable={() => { setBrainBreaksEnabled(false); if (!guestMode) { void fetch("/api/profile/preferences", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ brainBreaksEnabled: false }) }).catch(() => {}); } continueWithoutBrainBreak(); }} /></div></div>}
    </div>
  );
}
