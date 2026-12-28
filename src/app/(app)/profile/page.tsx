"use client";

/*
 * Change history
 * - 2026-12-23: About panel version updated to 0.1.21.
 * - 2026-12-23: About panel version updated to 0.1.20.
 * - 2026-12-23: About panel version updated to 0.1.19.
 * - 2026-12-23: Feed-tuning topics and counts now come pre-scoped from the profile API by role (students: active-classroom lessons; tutors: own lessons); copy refers to the available library.
 * - 2026-12-23: About panel version updated to 0.1.18.
 * - 2026-12-15: About panel version updated to 1.0.28h; generation debugging and application/use-case lesson tabs added.
 * - 2026-12-15: About panel version updated to 1.0.28g; lesson AI-generated note and disclaimer dialog wording updated.
 * - 2026-12-15: About panel version updated to 1.0.28f; generated lesson approval previews no longer render empty course-group or whitespace panels.
 * - 2026-12-15: About panel version updated to 1.0.28e; database merge includes BuiltinDesign rows and category remapping.
 * - 2026-12-15: About panel version updated to 1.0.28c; source table actions are icon-only like category and lesson tables.
 * - 2026-12-15: About panel version updated to 1.0.28d; course generation and enhancement emphasize main ideas, practical use cases, learner actions, and copyright-safe paraphrasing.
 * - 2026-12-15: About panel version updated to 1.0.28b; source headers and learner-course review Edit Content use category/General built-in grouping.
 * - 2026-12-15: About panel version updated to 1.0.28a; fallback and existing header backgrounds no longer have internal rounded corners.
 * - 2026-12-15: About panel version updated to 1.0.26o; generated card headers use varied background patterns.
 * - 2026-12-15: About panel version updated to 1.0.26n; built-in header generation skips the extra planning call.
 * - 2026-12-15: About panel version updated to 1.0.26m; General category label shortened.
 * - 2026-12-15: About panel version updated to 1.0.26l; built-in header categories can be changed directly and filtered by category.
 * - 2026-12-15: About panel version updated to 1.0.26k; built-in headers support category associations and category-aware random course selection.
 * - 2026-12-15: About panel version updated to 1.0.26j; course generation assigns random built-in shared headers.
 * - 2026-12-15: About panel version updated to 1.0.26i; draft lessons are hidden from learner activity history.
 * - 2026-12-15: About panel version updated to 1.0.26h; admins can publish or unpublish lessons.
 * - 2026-12-14: About panel version updated to 1.0.26.
 * - 2026-12-13: About panel version updated to 1.0.25.
 * - 2026-12-13: About panel version updated to 1.0.24.
 * - 2026-12-12: About panel version updated to 1.0.23.
 * - 2026-12-12: Submission source labels are shown without the type prefix, using sourceDisplayName.
 * - 2026-12-12: About panel shows the shared donation summary and a link to the Support page.
 */

import Link from "next/link";
import { useEffect, useState } from "react";
import { signOut } from "next-auth/react";
import { ArrowLeft, Check, Dice5, LogOut, Sparkles, Type, UserRound } from "lucide-react";
import ThemeToggle from "@/components/ThemeToggle";
import IdealeaBrand from "@/components/IdealeaBrand";
import { colorHex, readableTextColor } from "@/lib/presentation";
import { sourceDisplayName } from "@/lib/source-display";
import { SUPPORT_SUMMARY } from "@/lib/support";
import {
  ACCENT_OPTIONS,
  ACCENT_STORAGE_KEY,
  applyAppearanceSettings,
  applyFontSettings,
  CARD_PATTERN_OPTIONS,
  CARD_PATTERN_STORAGE_KEY,
  FONT_FAMILY_OPTIONS,
  FONT_FAMILY_STORAGE_KEY,
  FONT_SIZE_OPTIONS,
  FONT_SIZE_STORAGE_KEY,
  SURFACE_OPTIONS,
  SURFACE_STORAGE_KEY,
  WALLPAPER_OPTIONS,
  WALLPAPER_STORAGE_KEY,
  type AccentOption,
  type CardPatternOption,
  type FontFamilyOption,
  type FontSizeOption,
  type SurfaceOption,
  type WallpaperOption,
} from "@/lib/theme";

type Category = { id: string; name: string; color: string; _count: { lessons: number } };
type Profile = { name: string | null; email: string; studentId?: string | null; role: "STUDENT" | "TUTOR" | "ADMIN" | string; interests: string[]; recommendationMode: "INTERESTS" | "RANDOM"; trialEndsAt: string | null };
type MySubmission = { id: string; categoryName: string; sourceSummary: string; lessonCount: number; status: "PENDING" | "APPROVED" | "REJECTED"; createdAt: string; reviewedAt: string | null };

const ROLE_LABELS: Record<string, string> = {
  STUDENT: "Student",
  TUTOR: "Tutor",
  ADMIN: "Administrator",
};

function getRoleLabel(role?: string | null) {
  const normalized = (role || "").toUpperCase();
  if (ROLE_LABELS[normalized]) return ROLE_LABELS[normalized];
  return normalized ? normalized.charAt(0) + normalized.slice(1).toLowerCase() : "Member";
}

export default function ProfilePage() {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [interests, setInterests] = useState<string[]>([]);
  const [mode, setMode] = useState<"INTERESTS" | "RANDOM">("INTERESTS");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [brainBreaksEnabled, setBrainBreaksEnabled] = useState(true);
  const [fontSize, setFontSize] = useState<FontSizeOption>("md");
  const [fontFamily, setFontFamily] = useState<FontFamilyOption>("sans");
  const [accent, setAccent] = useState<AccentOption>("teal");
  const [surface, setSurface] = useState<SurfaceOption>("standard");
  const [wallpaper, setWallpaper] = useState<WallpaperOption>("none");
  const [cardPattern, setCardPattern] = useState<CardPatternOption>("none");
  const [savedAppearance, setSavedAppearance] = useState<{
    accent: AccentOption;
    surface: SurfaceOption;
    wallpaper: WallpaperOption;
    cardPattern: CardPatternOption;
  }>({ accent: "teal", surface: "standard", wallpaper: "none", cardPattern: "none" });
  const [appearanceMessage, setAppearanceMessage] = useState("");
  const [mySubmissions, setMySubmissions] = useState<MySubmission[]>([]);

  useEffect(() => {
    setBrainBreaksEnabled(window.localStorage.getItem("mindvault-brain-breaks") !== "disabled");
    const savedSize = window.localStorage.getItem(FONT_SIZE_STORAGE_KEY) as FontSizeOption | null;
    const savedFamily = window.localStorage.getItem(FONT_FAMILY_STORAGE_KEY) as FontFamilyOption | null;
    if (savedSize === "sm" || savedSize === "md" || savedSize === "lg" || savedSize === "xl") {
      setFontSize(savedSize);
    }
    if (savedFamily === "sans" || savedFamily === "serif" || savedFamily === "mono" || savedFamily === "readable") {
      setFontFamily(savedFamily);
    }
    const savedAccent = window.localStorage.getItem(ACCENT_STORAGE_KEY) as AccentOption | null;
    const savedSurface = window.localStorage.getItem(SURFACE_STORAGE_KEY) as SurfaceOption | null;
    const savedWallpaper = window.localStorage.getItem(WALLPAPER_STORAGE_KEY) as WallpaperOption | null;
    const savedCardPattern = window.localStorage.getItem(CARD_PATTERN_STORAGE_KEY) as CardPatternOption | null;
    const initAccent: AccentOption = savedAccent && ACCENT_OPTIONS.some((o) => o.value === savedAccent) ? savedAccent : "teal";
    const initSurface: SurfaceOption = savedSurface && SURFACE_OPTIONS.some((o) => o.value === savedSurface) ? savedSurface : "standard";
    const initWallpaper: WallpaperOption = savedWallpaper && WALLPAPER_OPTIONS.some((o) => o.value === savedWallpaper) ? savedWallpaper : "none";
    const initCardPattern: CardPatternOption = savedCardPattern && CARD_PATTERN_OPTIONS.some((o) => o.value === savedCardPattern) ? savedCardPattern : "none";
    setAccent(initAccent);
    setSurface(initSurface);
    setWallpaper(initWallpaper);
    setCardPattern(initCardPattern);
    setSavedAppearance({
      accent: initAccent,
      surface: initSurface,
      wallpaper: initWallpaper,
      cardPattern: initCardPattern,
    });
    fetch("/api/profile")
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Could not load profile");
        setProfile(data.profile);
        setCategories(data.categories ?? []);
        setInterests(data.profile?.interests ?? []);
        setMode(data.profile?.recommendationMode === "RANDOM" ? "RANDOM" : "INTERESTS");
      })
      .catch((error) => setMessage(error instanceof Error ? error.message : "Could not load profile"))
      .finally(() => setLoading(false));
    void loadMySubmissions();
  }, []);

  async function loadMySubmissions() {
    try {
      const response = await fetch("/api/profile/submissions");
      const data = await response.json();
      if (response.ok) setMySubmissions(data.submissions ?? []);
    } catch { /* Keep profile usable if submission history is temporarily unavailable. */ }
  }

  function toggleBrainBreaks() {
    const enabled = !brainBreaksEnabled;
    setBrainBreaksEnabled(enabled);
    if (enabled) window.localStorage.removeItem("mindvault-brain-breaks");
    else window.localStorage.setItem("mindvault-brain-breaks", "disabled");
  }

  function updateFontSize(nextSize: FontSizeOption) {
    setFontSize(nextSize);
    window.localStorage.setItem(FONT_SIZE_STORAGE_KEY, nextSize);
    applyFontSettings(nextSize, fontFamily);
  }

  function updateFontFamily(nextFamily: FontFamilyOption) {
    setFontFamily(nextFamily);
    window.localStorage.setItem(FONT_FAMILY_STORAGE_KEY, nextFamily);
    applyFontSettings(fontSize, nextFamily);
  }

  const appearanceDirty =
    accent !== savedAppearance.accent ||
    surface !== savedAppearance.surface ||
    wallpaper !== savedAppearance.wallpaper ||
    cardPattern !== savedAppearance.cardPattern;

  function updateAccent(next: AccentOption) {
    setAccent(next);
    setAppearanceMessage("");
    applyAppearanceSettings(next, surface, wallpaper, cardPattern);
  }

  function updateSurface(next: SurfaceOption) {
    setSurface(next);
    setAppearanceMessage("");
    applyAppearanceSettings(accent, next, wallpaper, cardPattern);
  }

  function updateWallpaper(next: WallpaperOption) {
    setWallpaper(next);
    setAppearanceMessage("");
    applyAppearanceSettings(accent, surface, next, cardPattern);
  }

  function updateCardPattern(next: CardPatternOption) {
    setCardPattern(next);
    setAppearanceMessage("");
    applyAppearanceSettings(accent, surface, wallpaper, next);
  }

  function saveAppearanceSettings() {
    window.localStorage.setItem(ACCENT_STORAGE_KEY, accent);
    window.localStorage.setItem(SURFACE_STORAGE_KEY, surface);
    window.localStorage.setItem(WALLPAPER_STORAGE_KEY, wallpaper);
    window.localStorage.setItem(CARD_PATTERN_STORAGE_KEY, cardPattern);
    setSavedAppearance({ accent, surface, wallpaper, cardPattern });
    applyAppearanceSettings(accent, surface, wallpaper, cardPattern);
    setAppearanceMessage("Appearance changes saved.");
  }

  function discardAppearanceChanges() {
    setAccent(savedAppearance.accent);
    setSurface(savedAppearance.surface);
    setWallpaper(savedAppearance.wallpaper);
    setCardPattern(savedAppearance.cardPattern);
    applyAppearanceSettings(
      savedAppearance.accent,
      savedAppearance.surface,
      savedAppearance.wallpaper,
      savedAppearance.cardPattern,
    );
    setAppearanceMessage("");
  }

  function resetFontSettings() {
    updateFontSize("md");
    updateFontFamily("sans");
    setAccent("teal");
    setSurface("standard");
    setWallpaper("none");
    setCardPattern("none");
    window.localStorage.setItem(ACCENT_STORAGE_KEY, "teal");
    window.localStorage.setItem(SURFACE_STORAGE_KEY, "standard");
    window.localStorage.setItem(WALLPAPER_STORAGE_KEY, "none");
    window.localStorage.setItem(CARD_PATTERN_STORAGE_KEY, "none");
    setSavedAppearance({ accent: "teal", surface: "standard", wallpaper: "none", cardPattern: "none" });
    applyAppearanceSettings("teal", "standard", "none", "none");
    setAppearanceMessage("Reset to default appearance.");
  }

  function toggleInterest(id: string) {
    setMessage("");
    setInterests((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id]);
  }

  async function savePreferences() {
    setSaving(true);
    setMessage("");
    try {
      const response = await fetch("/api/profile", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ interests, recommendationMode: mode }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not save preferences");
      setInterests(data.profile.interests);
      setMode(data.profile.recommendationMode);
      setProfile((current) => current ? { ...current, interests: data.profile.interests, recommendationMode: data.profile.recommendationMode } : current);
      setMessage("Saved. These preferences will shape your learning feed.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not save preferences");
    } finally {
      setSaving(false);
    }
  }

  const isPreferencesDirty = Boolean(profile && (
    mode !== profile.recommendationMode ||
    [...interests].sort().join(",") !== [...profile.interests].sort().join(",")
  ));

  return (
    <main className="min-h-screen bg-[#f5f7f2] dark:bg-[#101a1a]">
      <header className="sticky top-0 z-20 border-b border-gray-200 bg-white/85 backdrop-blur-xl dark:border-white/10 dark:bg-[#172625]/90">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-3 px-4 sm:px-6">
          <Link href="/dashboard" className="inline-flex shrink-0 items-center gap-2 text-sm font-semibold text-gray-600 transition hover:text-teal-700 dark:text-slate-300 dark:hover:text-teal-300"><ArrowLeft className="h-4 w-4" /> Dashboard</Link>
          <div className="flex shrink-0 items-center gap-2 sm:gap-3"><span className="hidden font-extrabold text-gray-900 sm:inline dark:text-white">Your profile</span><ThemeToggle /><button type="button" aria-label="Log off" onClick={() => void signOut({ callbackUrl: "/login" })} className="inline-flex items-center gap-2 rounded-xl border border-gray-200 px-3 py-2 text-sm font-semibold text-gray-700 transition hover:bg-gray-50 hover:text-red-700 dark:border-white/10 dark:text-slate-300 dark:hover:bg-white/5 dark:hover:text-red-300"><LogOut className="h-4 w-4" /><span className="hidden sm:inline">Log off</span></button></div>
        </div>
      </header>

      <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-12">
        <section className="relative mb-8 overflow-hidden rounded-[2rem] bg-gradient-to-br from-teal-800 via-emerald-700 to-cyan-800 p-7 text-white shadow-xl dark:from-[#124d47] dark:via-[#176b61] dark:to-[#155477] sm:p-10">
          <div className="absolute -right-10 -top-20 h-64 w-64 rounded-full border-[35px] border-white/10" />
          <div className="relative flex items-center gap-5">
            <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-white/15 ring-1 ring-white/25"><UserRound className="h-8 w-8" /></div>
            <div>
              <p className="text-sm font-bold uppercase tracking-[.18em] text-teal-100">Your learning identity</p>
              <div className="mt-1 flex flex-wrap items-center gap-2.5">
                <h1 className="text-3xl font-black tracking-tight">{profile?.name || "Curious learner"}</h1>
                {profile && (
                  <span className="inline-flex items-center rounded-full bg-white/20 px-3 py-0.5 text-xs font-extrabold uppercase tracking-wider text-white ring-1 ring-white/30">
                    {getRoleLabel(profile.role)}
                  </span>
                )}
              </div>
              <p className="mt-1 text-sm text-white/75">{profile?.studentId || profile?.email}</p>
              {profile && <p className="mt-2 text-sm font-semibold text-teal-100">{profile.trialEndsAt ? `Trial access ends ${new Date(profile.trialEndsAt).toLocaleDateString()}` : "Unlimited access"}</p>}
              <Link href="/account" className="mt-4 inline-flex items-center rounded-xl bg-white/15 px-4 py-2 text-sm font-bold text-white ring-1 ring-white/25 transition hover:bg-white/25">Manage account</Link>
            </div>
          </div>
        </section>

        {profile?.role === "STUDENT" && mySubmissions.length > 0 && <section className="mb-6 rounded-[2rem] border border-rose-400 bg-rose-200 p-6 shadow-sm dark:border-violet-300/15 dark:bg-slate-800 sm:p-8">
          <h2 className="mb-4 text-xl font-black text-gray-900 dark:text-white">Your course submissions</h2>
          <div className="space-y-2">{mySubmissions.map((item) => <div key={item.id} className="flex flex-col gap-2 rounded-xl bg-gray-50 px-4 py-3 dark:bg-white/[0.04] sm:flex-row sm:items-center sm:justify-between"><div><p className="text-sm font-bold text-gray-900 dark:text-white">{item.categoryName} <span className="font-normal text-gray-700 dark:text-gray-500">· {item.lessonCount} lessons</span></p><p className="mt-0.5 text-sm text-gray-700 dark:text-slate-400">{sourceDisplayName(item.sourceSummary)} · Submitted {new Date(item.createdAt).toLocaleDateString()}</p></div><span className={`w-fit rounded-full px-2.5 py-1 text-sm font-extrabold ${item.status === "PENDING" ? "bg-amber-200 text-amber-800 dark:bg-amber-300/10 dark:text-amber-200" : item.status === "APPROVED" ? "bg-emerald-200 text-emerald-800 dark:bg-emerald-300/10 dark:text-emerald-200" : "bg-rose-200 text-rose-800 dark:bg-rose-300/10 dark:text-rose-200"}`}>{item.status === "PENDING" ? "Awaiting admin review" : item.status === "APPROVED" ? "Approved" : "Not approved"}</span></div>)}</div>
        </section>}

        {profile?.role !== "ADMIN" && (
        <section className="rounded-[2rem] border border-teal-400 bg-teal-200 p-6 shadow-sm dark:border-white/10 dark:bg-slate-800 sm:p-9">
          <div className="mb-7"><p className="mb-2 inline-flex items-center gap-2 text-sm font-extrabold uppercase tracking-[.16em] text-teal-900 dark:text-teal-300"><Sparkles className="h-4 w-4" /> Shape your feed</p><h2 className="text-2xl font-black tracking-tight text-gray-900 dark:text-white">What are you curious about?</h2><p className="mt-2 max-w-2xl text-base leading-6 text-gray-600 dark:text-slate-300">Choose the topics that should guide your recommendations, or select Surprise me to explore your available lesson library at random.</p></div>

          {loading ? <p className="py-12 text-center text-sm text-gray-700 dark:text-gray-500">Loading your profile…</p> : (
            <>
              <div className="mb-4 grid gap-3 sm:grid-cols-2">
                <button type="button" aria-pressed={mode === "INTERESTS"} onClick={() => { setMode("INTERESTS"); setMessage(""); }} className={`rounded-2xl border-2 p-4 text-left transition ${mode === "INTERESTS" ? "border-emerald-600 bg-emerald-400 shadow-md ring-2 ring-emerald-600/30 dark:border-emerald-300 dark:bg-emerald-300/10" : "border-gray-200 hover:border-emerald-500 dark:border-white/10 dark:hover:border-emerald-300/30"}`}>
                                  <span className="mb-3 flex items-center justify-between"><span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-200 text-emerald-800 dark:bg-emerald-300/15 dark:text-emerald-200"><Sparkles className="h-5 w-5" /></span>{mode === "INTERESTS" && <span className="inline-flex items-center gap-1 rounded-full bg-emerald-700 px-2.5 py-1 text-sm font-extrabold uppercase tracking-wide text-white dark:bg-emerald-300 dark:text-slate-950"><Check className="h-3 w-3" />Selected</span>}</span><span className="block font-bold text-gray-900 dark:text-white">My interests</span><span className="mt-1 block text-sm text-gray-600 dark:text-slate-300">Prioritize lessons in the topics you select below.</span>
                </button>
                <button type="button" aria-pressed={mode === "RANDOM"} onClick={() => { setMode("RANDOM"); setMessage(""); }} className={`rounded-2xl border-2 p-4 text-left transition ${mode === "RANDOM" ? "border-orange-500 bg-orange-300 shadow-md ring-2 ring-orange-500/20 dark:border-orange-300 dark:bg-orange-300/10" : "border-gray-200 hover:border-orange-400 dark:border-white/10 dark:hover:border-orange-300/30"}`}>
                  <span className="mb-3 flex items-center justify-between"><span className="flex h-10 w-10 items-center justify-center rounded-xl bg-orange-200 text-orange-700 dark:bg-orange-300/15 dark:text-orange-200"><Dice5 className="h-5 w-5" /></span>{mode === "RANDOM" && <span className="inline-flex items-center gap-1 rounded-full bg-orange-700 px-2.5 py-1 text-sm font-extrabold uppercase tracking-wide text-white dark:bg-orange-300 dark:text-slate-950"><Check className="h-3 w-3" />Selected</span>}</span><span className="block font-bold text-gray-900 dark:text-white">Surprise me</span><span className="mt-1 block text-sm text-gray-600 dark:text-slate-300">Explore lessons from any topic, chosen at random.</span>
                </button>
              </div>

              <div className={`mb-4 rounded-xl border px-4 py-3 text-sm ${mode === "INTERESTS" ? "border-emerald-600 bg-emerald-400 text-emerald-950 dark:border-emerald-300/20 dark:bg-emerald-300/10 dark:text-emerald-100" : "border-orange-500 bg-orange-300 text-orange-950 dark:border-orange-300/20 dark:bg-orange-300/10 dark:text-orange-100"}`} role="status">
                <strong>{isPreferencesDirty ? "Unsaved changes:" : "Saved feed rule:"}</strong>{" "}{mode === "INTERESTS" ? <>recommendations prioritize your selected topics{interests.length ? ` (${interests.length} selected)` : " (choose at least one below)"}.</> : <>recommendations can come from any topic. Your {interests.length} selected topic{interests.length === 1 ? "" : "s"} won&apos;t filter the feed.</>}{isPreferencesDirty && " Click Save feed preferences to apply this."}
              </div>

              <div className={mode === "RANDOM" ? "opacity-75" : ""}>
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2"><div><h3 className="font-bold text-gray-900 dark:text-white">Your topics</h3><p className="mt-0.5 text-sm text-gray-700 dark:text-slate-400">Filled color + check means selected. Click a topic to toggle it.</p></div><span className="rounded-full bg-gray-100 px-3 py-1 text-sm font-bold text-gray-700 dark:bg-white/10 dark:text-slate-200">{interests.length} selected</span></div>
                {categories.length ? <div className="flex flex-wrap gap-2.5">{categories.map((category) => {
                  const selected = interests.includes(category.id);
                  const topicColor = colorHex(category.color);
                  return <button key={category.id} type="button" disabled={mode === "RANDOM"} onClick={() => toggleInterest(category.id)} aria-pressed={selected} aria-label={`${category.name}, ${selected ? "selected" : "not selected"}, ${category._count.lessons} lessons`} style={selected ? { backgroundColor: topicColor, borderColor: topicColor, color: readableTextColor(topicColor) } : undefined} className={`inline-flex items-center gap-2 rounded-full border-2 px-4 py-2.5 text-sm font-semibold transition disabled:cursor-not-allowed ${selected ? "shadow-md ring-2 ring-offset-2 ring-offset-white dark:ring-offset-slate-800" : "border-gray-300 bg-white text-gray-700 hover:border-teal-500 hover:bg-teal-100 dark:border-white/20 dark:bg-white/5 dark:text-slate-200 dark:hover:border-teal-300 dark:hover:bg-teal-300/10"}`}>
                    <span className={`flex h-4 w-4 items-center justify-center rounded-full ${selected ? "bg-white/20" : "border-2 border-gray-400 dark:border-slate-500"}`}>{selected ? <Check className="h-3 w-3" /> : <span className="h-2 w-2 rounded-full" style={{ backgroundColor: topicColor }} />}</span>{category.name}<span className={`rounded-full px-1.5 text-sm ${selected ? "bg-black/10" : "bg-gray-100 text-gray-700 dark:bg-white/10 dark:text-slate-400"}`}>{category._count.lessons}</span>
                  </button>;
                })}</div> : <p className="rounded-2xl bg-gray-50 p-5 text-sm text-gray-700 dark:bg-white/5 dark:text-slate-400">Topics will appear here as lessons are added.</p>}
                {mode === "INTERESTS" && interests.length === 0 && <p className="mt-3 text-sm text-amber-900 dark:text-amber-200">Select at least one topic, or choose Surprise me to explore your available library at random.</p>}
              </div>

              <div className="mt-8 flex flex-col-reverse items-center justify-between gap-4 border-t border-gray-100 pt-6 dark:border-white/10 sm:flex-row">
                <p className="min-h-5 text-sm text-teal-900 dark:text-teal-300" role="status" aria-live="polite">{message}</p>
                <button type="button" onClick={savePreferences} disabled={saving || loading || !isPreferencesDirty || (mode === "INTERESTS" && interests.length === 0)} className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-teal-700 px-6 py-3 font-bold text-white shadow-md transition hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-teal-300 dark:text-slate-950 dark:hover:bg-teal-200 sm:w-auto">{saving ? "Saving…" : isPreferencesDirty ? "Save feed preferences" : "Preferences saved"}<Check className="h-4 w-4" /></button>
              </div>
            </>
          )}
        </section>
        )}

        <section className="mt-6 rounded-[2rem] border border-sky-200 bg-sky-100 p-6 shadow-sm dark:border-white/10 dark:bg-slate-800 sm:p-8">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-start gap-4">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-sky-200 text-sky-800 dark:bg-sky-300/15 dark:text-sky-200">
                <Type className="h-5 w-5" />
              </span>
              <div>
                <p className="text-sm font-extrabold uppercase tracking-[.15em] text-sky-900 dark:text-sky-300">Display &amp; Accessibility</p>
                <h2 className="mt-1 text-xl font-black text-gray-900 dark:text-white">Font Size &amp; Type</h2>
                <p className="mt-1 max-w-xl text-sm text-gray-600 dark:text-slate-300">
                  Customize text size and font style across the app. Saved in this browser.
                </p>
              </div>
            </div>
            {(fontSize !== "md" || fontFamily !== "sans" || accent !== "teal" || surface !== "standard" || wallpaper !== "none" || cardPattern !== "none") && (
              <button
                type="button"
                onClick={resetFontSettings}
                className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-white/15 dark:bg-slate-900 dark:text-slate-200"
              >
                Reset to default
              </button>
            )}
          </div>

          <div className="mt-5 grid gap-5 sm:grid-cols-2">
            <div>
              <p className="mb-2 text-xs font-extrabold uppercase tracking-wider text-slate-700 dark:text-slate-300">Font Size</p>
              <div className="grid grid-cols-2 gap-2">
                {FONT_SIZE_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => updateFontSize(opt.value)}
                    className={`rounded-xl border-2 px-3 py-2.5 text-left text-xs font-bold transition ${
                      fontSize === opt.value
                        ? "border-sky-600 bg-white text-sky-900 shadow-sm dark:border-sky-300 dark:bg-sky-300/15 dark:text-sky-100"
                        : "border-white/60 bg-white/60 text-slate-700 hover:bg-white dark:border-white/10 dark:bg-slate-900/50 dark:text-slate-300"
                    }`}
                  >
                    <span className="block">{opt.label}</span>
                    <span className="text-[11px] font-normal opacity-75">{opt.sample}</span>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <p className="mb-2 text-xs font-extrabold uppercase tracking-wider text-slate-700 dark:text-slate-300">Font Type</p>
              <div className="grid grid-cols-2 gap-2">
                {FONT_FAMILY_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => updateFontFamily(opt.value)}
                    className={`rounded-xl border-2 px-3 py-2.5 text-left text-xs font-bold transition ${
                      fontFamily === opt.value
                        ? "border-sky-600 bg-white text-sky-900 shadow-sm dark:border-sky-300 dark:bg-sky-300/15 dark:text-sky-100"
                        : "border-white/60 bg-white/60 text-slate-700 hover:bg-white dark:border-white/10 dark:bg-slate-900/50 dark:text-slate-300"
                    }`}
                  >
                    <span className="block">{opt.label}</span>
                    <span className="text-[11px] font-normal opacity-75">{opt.description}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="mt-6 space-y-5 border-t border-white/40 pt-5 dark:border-white/10">
            <div>
              <p className="mb-2 text-xs font-extrabold uppercase tracking-wider text-slate-700 dark:text-slate-300">Accent Color</p>
              <div className="flex flex-wrap items-center gap-2.5">
                {ACCENT_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    title={opt.label}
                    onClick={() => updateAccent(opt.value)}
                    className={`inline-flex items-center gap-2 rounded-full border-2 px-3 py-1.5 text-xs font-bold transition ${
                      accent === opt.value
                        ? "border-slate-900 bg-white text-slate-900 shadow-sm dark:border-white dark:bg-slate-900 dark:text-white"
                        : "border-white/60 bg-white/60 text-slate-700 hover:bg-white dark:border-white/10 dark:bg-slate-900/50 dark:text-slate-300"
                    }`}
                  >
                    <span className="h-3.5 w-3.5 rounded-full border border-black/10" style={{ backgroundColor: opt.swatch }} />
                    <span>{opt.label.replace(" (Default)", "")}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="grid gap-5 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
              <div>
                <p className="mb-2 text-xs font-extrabold uppercase tracking-wider text-slate-700 dark:text-slate-300">Surface Mood</p>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {SURFACE_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => updateSurface(opt.value)}
                      className={`flex items-center gap-2.5 rounded-xl border-2 px-3 py-2 text-left text-xs font-bold transition ${
                        surface === opt.value
                          ? "border-sky-600 bg-white text-sky-900 shadow-sm dark:border-sky-300 dark:bg-sky-300/15 dark:text-sky-100"
                          : "border-white/60 bg-white/60 text-slate-700 hover:bg-white dark:border-white/10 dark:bg-slate-900/50 dark:text-slate-300"
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className="flex h-6 w-6 shrink-0 overflow-hidden rounded-lg border border-black/15 shadow-inner dark:border-white/20"
                      >
                        <span className="h-full w-1/2" style={{ backgroundColor: opt.lightSwatch }} />
                        <span className="h-full w-1/2" style={{ backgroundColor: opt.darkSwatch }} />
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate">{opt.label}</span>
                        <span className="block truncate text-[11px] font-normal opacity-75">{opt.description}</span>
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-4">
                <div>
                  <p className="mb-2 text-xs font-extrabold uppercase tracking-wider text-slate-700 dark:text-slate-300">WALLPAPER</p>
                  <div className="flex flex-wrap gap-1.5">
                    {WALLPAPER_OPTIONS.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => updateWallpaper(opt.value)}
                        className={`rounded-full border-2 px-3 py-1.5 text-xs font-bold transition ${
                          wallpaper === opt.value
                            ? "border-sky-600 bg-white text-sky-900 shadow-sm dark:border-sky-300 dark:bg-sky-300/15 dark:text-sky-100"
                            : "border-white/60 bg-white/60 text-slate-700 hover:bg-white dark:border-white/10 dark:bg-slate-900/50 dark:text-slate-300"
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <p className="mb-2 text-xs font-extrabold uppercase tracking-wider text-slate-700 dark:text-slate-300">CARD CORNER DESIGN</p>
                  <div className="flex flex-wrap gap-1.5">
                    {CARD_PATTERN_OPTIONS.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => updateCardPattern(opt.value)}
                        className={`rounded-full border-2 px-3 py-1.5 text-xs font-bold transition ${
                          cardPattern === opt.value
                            ? "border-sky-600 bg-white text-sky-900 shadow-sm dark:border-sky-300 dark:bg-sky-300/15 dark:text-sky-100"
                            : "border-white/60 bg-white/60 text-slate-700 hover:bg-white dark:border-white/10 dark:bg-slate-900/50 dark:text-slate-300"
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/40 pt-4 dark:border-white/10">
              <div className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                {appearanceDirty ? (
                  <span className="text-amber-700 dark:text-amber-300">Unsaved preview — click Save changes to keep it.</span>
                ) : appearanceMessage ? (
                  <span className="text-emerald-700 dark:text-emerald-300">{appearanceMessage}</span>
                ) : (
                  <span>Preview updates live. Click Save changes to persist in this browser.</span>
                )}
              </div>
              <div className="flex items-center gap-2">
                {appearanceDirty && (
                  <button
                    type="button"
                    onClick={discardAppearanceChanges}
                    className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-white/15 dark:bg-slate-900 dark:text-slate-200"
                  >
                    Discard
                  </button>
                )}
                <button
                  type="button"
                  onClick={saveAppearanceSettings}
                  disabled={!appearanceDirty}
                  className="rounded-xl bg-teal-700 px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-teal-500 dark:text-slate-950 dark:hover:bg-teal-400"
                >
                  Save changes
                </button>
              </div>
            </div>
          </div>
        </section>

        <section className="mt-6 rounded-[2rem] border border-amber-400 bg-amber-200 p-6 shadow-sm dark:border-white/10 dark:bg-slate-800 sm:p-9">
          <h2 className="flex flex-wrap items-center gap-3 text-xl font-black tracking-tight text-gray-900 dark:text-white">
            <span>About</span>
            <IdealeaBrand />
          </h2>

          <p className="mt-3 text-sm leading-6 text-gray-600 dark:text-slate-300">
            {SUPPORT_SUMMARY}{" "}
            <Link href="/support" className="font-semibold text-indigo-700 underline underline-offset-2 hover:text-indigo-600 dark:text-indigo-300">
              Learn more
            </Link>
            {" · "}
            <Link href="/guide" className="font-semibold text-teal-700 underline underline-offset-2 hover:text-teal-600 dark:text-teal-300">
              User Guide
            </Link>
          </p>
          <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-6 gap-y-1 text-sm text-gray-600 dark:text-slate-300">
            <dt className="font-semibold text-gray-700 dark:text-slate-200">Version</dt>
            <dd>0.1.22</dd>
            <dt className="font-semibold text-gray-700 dark:text-slate-200">Copyright</dt>
            <dd>© 2026 Tay Choon Heong Malcom, Singapore</dd>
          </dl>
        </section>
      </div>
    </main>
  );
}
