"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Coins, RotateCcw, Save, Trophy, Users } from "lucide-react";
import ThemeToggle from "@/components/ThemeToggle";

type ClassroomRow = {
  id: string;
  name: string;
  subject: string;
  _count: {
    members: number;
    studyGroups: number;
  };
};

type SettingsState = {
  leaderboardFlashCardCoins: number;
  leaderboardFlashCardBatch: number;
  leaderboardDiyQuizCoins: number;
  leaderboardLessonCoins: number;
  leaderboardPracticalExercisesCoins: number;
  leaderboardPracticalSolutionsCoins: number;
};

export default function TutorSettingsPage() {
  const [classrooms, setClassrooms] = useState<ClassroomRow[]>([]);
  const [settings, setSettings] = useState<SettingsState>({
    leaderboardFlashCardCoins: 10,
    leaderboardFlashCardBatch: 5,
    leaderboardDiyQuizCoins: 5,
    leaderboardLessonCoins: 5,
    leaderboardPracticalExercisesCoins: 5,
    leaderboardPracticalSolutionsCoins: 5,
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [resettingId, setResettingId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function resetClassroomCoins(cls: ClassroomRow) {
    const ok = window.confirm(
      `Reset ALL coins and challenge activities (flash card attempts) for "${cls.name}"?\n\nChallenge groups and members will be kept intact. This cannot be undone.`,
    );
    if (!ok) return;

    setResettingId(cls.id);
    setError("");
    setNotice("");
    try {
      const res = await fetch(`/api/tutor/classrooms/${cls.id}/reset`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "coins" }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not reset classroom.");
      setNotice(
        `Reset coins & challenge activity for "${cls.name}" (${data.deletedCoins ?? 0} coin records, ${data.deletedFlashCardAttempts ?? 0} flash card attempts cleared). Challenge groups were kept.`,
      );
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not reset classroom.");
    } finally {
      setResettingId(null);
    }
  }

  async function load() {
    try {
      setLoading(true);
      const res = await fetch("/api/tutor/settings/leaderboard", { cache: "no-store" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not load tutor settings.");
      setClassrooms(data.classrooms || []);
      if (data.settings) setSettings(data.settings);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load tutor settings.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const res = await fetch("/api/tutor/settings/leaderboard", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(settings),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not save settings.");
      setNotice(
        `Saved coin reward rules across ${data.updatedCount ?? classrooms.length} classroom${(data.updatedCount ?? classrooms.length) === 1 ? "" : "s"}.`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save settings.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <main className="min-h-screen bg-[#f5f7f2] dark:bg-[#101a1a]">
      <header className="sticky top-0 z-20 border-b border-gray-200 bg-white/85 backdrop-blur-xl dark:border-white/10 dark:bg-[#172625]/90">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
          <Link
            href="/dashboard"
            className="inline-flex shrink-0 items-center gap-2 text-sm font-semibold text-gray-600 hover:text-teal-700 dark:text-slate-300 dark:hover:text-teal-300"
          >
            <ArrowLeft className="h-4 w-4" /> <span className="hidden sm:inline">Dashboard</span>
          </Link>
          <span className="min-w-0 truncate text-sm font-bold text-gray-900 dark:text-white sm:text-base">Leaderboard and Coin Rules</span>
          <div className="shrink-0"><ThemeToggle /></div>
        </div>
      </header>

      <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
        <section className="rounded-3xl border border-teal-400 bg-gradient-to-br from-teal-100 via-white to-cyan-100 p-6 dark:border-teal-300/15 dark:from-[#153d37] dark:via-slate-800 dark:to-[#153444]">
          <p className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-[.16em] text-teal-900 dark:text-teal-300">
            <Coins className="h-4 w-4" /> Tutor Settings
          </p>
          <h1 className="mt-1 text-2xl font-black tracking-tight text-gray-900 dark:text-white sm:text-3xl">
            Leaderboard &amp; Coin Rules
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-gray-700 dark:text-slate-300">
            Configure coin rewards once and they apply automatically to every classroom under your charge.
          </p>
        </section>

        {error && (
          <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-semibold text-red-700 dark:border-red-300/20 dark:bg-red-950/40 dark:text-red-200">
            {error}
          </div>
        )}
        {notice && (
          <div className="rounded-xl border border-teal-200 bg-teal-50 p-3 text-sm font-semibold text-teal-900 dark:border-teal-300/20 dark:bg-teal-300/10 dark:text-teal-100">
            {notice}
          </div>
        )}

        {loading ? (
          <p className="py-12 text-center text-sm text-slate-500">Loading settings…</p>
        ) : (
          <>
            {/* Single shared coin rules panel for all classrooms */}
            <form
              onSubmit={save}
              className="space-y-5 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm dark:border-white/10 dark:bg-slate-800"
            >
              <div>
                <h2 className="flex items-center gap-2 text-lg font-black text-navy dark:text-white">
                  <Coins className="h-5 w-5 text-amber-500" /> Coin Reward Rules (All Your Classrooms)
                </h2>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  These settings apply across all {classrooms.length} classroom{classrooms.length === 1 ? "" : "s"} you manage. Students only earn flash card coin credit once per unique question each day to discourage repeat farming.
                </p>
              </div>

              <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
                <label className="block text-sm font-bold text-slate-800 dark:text-slate-100">
                  DIY Quiz Completion Coins
                  <input
                    type="number"
                    min={0}
                    max={1000}
                    value={settings.leaderboardDiyQuizCoins}
                    onChange={(e) =>
                      setSettings((s) => ({ ...s, leaderboardDiyQuizCoins: Number(e.target.value) }))
                    }
                    className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-normal text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white"
                  />
                  <span className="mt-1.5 block text-xs font-normal leading-relaxed text-slate-500 dark:text-slate-400">
                    Coins awarded each time a student finishes their own DIY practice quiz. Tutor-assigned quiz best scores count directly on the leaderboard.
                  </span>
                </label>

                <label className="block text-sm font-bold text-slate-800 dark:text-slate-100">
                  Correct Flash Cards Required per Reward
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={settings.leaderboardFlashCardBatch}
                    onChange={(e) =>
                      setSettings((s) => ({ ...s, leaderboardFlashCardBatch: Number(e.target.value) }))
                    }
                    className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-normal text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white"
                  />
                  <span className="mt-1.5 block text-xs font-normal leading-relaxed text-slate-500 dark:text-slate-400">
                    How many unique flash cards a student must answer correctly in a single day before earning one coin reward.
                  </span>
                </label>

                <label className="block text-sm font-bold text-slate-800 dark:text-slate-100">
                  Flash Card Reward Coins
                  <input
                    type="number"
                    min={0}
                    max={1000}
                    value={settings.leaderboardFlashCardCoins}
                    onChange={(e) =>
                      setSettings((s) => ({ ...s, leaderboardFlashCardCoins: Number(e.target.value) }))
                    }
                    className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-normal text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white"
                  />
                  <span className="mt-1.5 block text-xs font-normal leading-relaxed text-slate-500 dark:text-slate-400">
                    Number of coins awarded each time a student reaches the daily correct flash card target. Set to 0 to disable.
                  </span>
                </label>

                <label className="block text-sm font-bold text-slate-800 dark:text-slate-100">
                  Lesson Completion Coins
                  <input
                    type="number"
                    min={0}
                    max={1000}
                    value={settings.leaderboardLessonCoins}
                    onChange={(e) =>
                      setSettings((s) => ({ ...s, leaderboardLessonCoins: Number(e.target.value) }))
                    }
                    className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-normal text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white"
                  />
                  <span className="mt-1.5 block text-xs font-normal leading-relaxed text-slate-500 dark:text-slate-400">
                    Coins awarded the first time a student completes a lesson in your classroom. Set to 0 to disable.
                  </span>
                </label>

                <label className="block text-sm font-bold text-slate-800 dark:text-slate-100">
                  Practical Exercises Download Coins
                  <input
                    type="number"
                    min={0}
                    max={1000}
                    value={settings.leaderboardPracticalExercisesCoins}
                    onChange={(e) =>
                      setSettings((s) => ({ ...s, leaderboardPracticalExercisesCoins: Number(e.target.value) }))
                    }
                    className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-normal text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white"
                  />
                  <span className="mt-1.5 block text-xs font-normal leading-relaxed text-slate-500 dark:text-slate-400">
                    Coins awarded the first time a student downloads a practical&apos;s Exercises.zip. Set to 0 to disable.
                  </span>
                </label>

                <label className="block text-sm font-bold text-slate-800 dark:text-slate-100">
                  Practical Solutions Download Coins
                  <input
                    type="number"
                    min={0}
                    max={1000}
                    value={settings.leaderboardPracticalSolutionsCoins}
                    onChange={(e) =>
                      setSettings((s) => ({ ...s, leaderboardPracticalSolutionsCoins: Number(e.target.value) }))
                    }
                    className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-normal text-slate-900 dark:border-white/10 dark:bg-slate-900 dark:text-white"
                  />
                  <span className="mt-1.5 block text-xs font-normal leading-relaxed text-slate-500 dark:text-slate-400">
                    Coins awarded the first time a student downloads a released practical&apos;s Solutions.zip. Set to 0 to disable.
                  </span>
                </label>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4 dark:border-white/10">
                <p className="text-xs font-semibold text-amber-800 dark:text-amber-300">
                  Current rule: <strong>{settings.leaderboardDiyQuizCoins}</strong> coin{settings.leaderboardDiyQuizCoins === 1 ? "" : "s"} / DIY quiz · <strong>{settings.leaderboardFlashCardCoins}</strong> coin{settings.leaderboardFlashCardCoins === 1 ? "" : "s"} per <strong>{settings.leaderboardFlashCardBatch}</strong> correct card{settings.leaderboardFlashCardBatch === 1 ? "" : "s"}/day · <strong>{settings.leaderboardLessonCoins}</strong> coin{settings.leaderboardLessonCoins === 1 ? "" : "s"} / lesson · <strong>{settings.leaderboardPracticalExercisesCoins}</strong> coin{settings.leaderboardPracticalExercisesCoins === 1 ? "" : "s"} / practical exercises · <strong>{settings.leaderboardPracticalSolutionsCoins}</strong> coin{settings.leaderboardPracticalSolutionsCoins === 1 ? "" : "s"} / practical solutions
                </p>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-5 py-2.5 text-xs font-bold text-white hover:bg-teal-800 disabled:opacity-50"
                >
                  <Save className="h-3.5 w-3.5" />
                  {saving ? "Saving…" : "Save for all classrooms"}
                </button>
              </div>
            </form>

            {/* Classroom Leaderboards & Challenge Groups links */}
            <section className="space-y-3">
              <div>
                <h2 className="text-lg font-black text-navy dark:text-white">Your Classrooms</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Open a classroom to view its leaderboard rankings or manage its challenge groups.
                </p>
              </div>

              {classrooms.length === 0 ? (
                <p className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-600 dark:border-white/10 dark:bg-slate-800 dark:text-slate-300">
                  No classrooms created yet.
                </p>
              ) : (
                <div className="grid gap-3">
                  {classrooms.map((cls) => (
                    <div
                      key={cls.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-white/10 dark:bg-slate-800"
                    >
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-base font-black text-navy dark:text-white">{cls.name}</h3>
                          {cls.subject && (
                            <span className="rounded-full bg-sky-100 px-2.5 py-0.5 text-[11px] font-bold text-sky-900 dark:bg-sky-400/15 dark:text-sky-200">
                              {cls.subject}
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                          {cls._count.members} active student{cls._count.members === 1 ? "" : "s"} · {cls._count.studyGroups}/5 challenge groups
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <Link
                          href={`/tutor/classrooms/${cls.id}/groups`}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-white/15 dark:text-slate-200 dark:hover:bg-white/5"
                        >
                          <Users className="h-3.5 w-3.5" /> Challenge Groups
                        </Link>
                        <Link
                          href={`/tutor/classrooms/${cls.id}/leaderboard`}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-teal-700 px-3.5 py-2 text-xs font-bold text-teal-800 hover:bg-teal-50 dark:border-teal-300/40 dark:text-teal-200 dark:hover:bg-teal-300/10"
                        >
                          <Trophy className="h-3.5 w-3.5" /> View Leaderboard
                        </Link>
                        <button
                          type="button"
                          disabled={resettingId !== null}
                          onClick={() => void resetClassroomCoins(cls)}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400 bg-amber-50 px-3.5 py-2 text-xs font-bold text-amber-900 hover:bg-amber-100 disabled:opacity-50 dark:border-amber-400/35 dark:bg-amber-400/10 dark:text-amber-200 dark:hover:bg-amber-400/20"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          {resettingId === cls.id ? "Resetting…" : "Reset Coins & Challenges"}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </>
        )}
      </div>
    </main>
  );
}
