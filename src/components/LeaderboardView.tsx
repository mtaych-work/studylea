"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Coins, Crown, Settings, Trophy, Users } from "lucide-react";
import type {
  ClassroomLeaderboardData,
  IndividualLeaderboardEntry,
  LeaderboardTimeframe,
} from "@/lib/leaderboard";

type ApiResponse = ClassroomLeaderboardData & {
  viewerRole: "STUDENT" | "TUTOR" | "ADMIN";
  viewerUserId: string;
  myEntry: IndividualLeaderboardEntry | null;
};

const TIMEFRAMES: Array<{ key: LeaderboardTimeframe; label: string }> = [
  { key: "week", label: "This Week" },
  { key: "month", label: "This Month" },
  { key: "all", label: "All Time" },
];

function rankBadge(rank: number) {
  if (rank === 1) return "bg-amber-400 text-amber-950";
  if (rank === 2) return "bg-slate-300 text-slate-900";
  if (rank === 3) return "bg-orange-300 text-orange-950";
  return "bg-slate-100 text-slate-700 dark:bg-white/10 dark:text-slate-200";
}

function barColor(rank: number) {
  if (rank === 1) return "bg-gradient-to-r from-amber-400 to-yellow-500";
  if (rank === 2) return "bg-gradient-to-r from-slate-300 to-slate-400";
  if (rank === 3) return "bg-gradient-to-r from-orange-300 to-amber-500";
  return "bg-gradient-to-r from-teal-500 to-cyan-500";
}

export default function LeaderboardView({
  classroomId,
  groupsHref,
}: {
  classroomId: string;
  groupsHref?: string;
}) {
  const [timeframe, setTimeframe] = useState<LeaderboardTimeframe>("all");
  const [tab, setTab] = useState<"individual" | "groups">("individual");
  const [data, setData] = useState<ApiResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async (tf: LeaderboardTimeframe) => {
    try {
      setLoading(true);
      const lbRes = await fetch(`/api/classes/${classroomId}/leaderboard?timeframe=${tf}`, {
        cache: "no-store",
      });
      const lbJson = await lbRes.json().catch(() => ({}));
      if (!lbRes.ok) throw new Error(lbJson.error || "Could not load leaderboard.");
      setData(lbJson as ApiResponse);
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load leaderboard.");
    } finally {
      setLoading(false);
    }
  }, [classroomId]);

  useEffect(() => {
    void load(timeframe);
  }, [load, timeframe]);

  if (loading && !data) {
    return <p className="py-12 text-center text-sm text-slate-500">Loading leaderboard…</p>;
  }

  if (!data) {
    return (
      <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-sm font-semibold text-red-700 dark:border-red-400/20 dark:bg-red-950/30 dark:text-red-200">
        {error || "Leaderboard unavailable."}
      </div>
    );
  }

  const isTutorOrAdmin = data.viewerRole === "TUTOR" || data.viewerRole === "ADMIN";
  const resolvedGroupsHref =
    groupsHref ??
    (isTutorOrAdmin
      ? `/tutor/classrooms/${classroomId}/groups`
      : `/classes/${classroomId}/groups`);
  const maxIndividualScore = Math.max(1, ...data.individualTop5.map((e) => e.totalScore));
  const maxGroupAvg = Math.max(1, ...data.groupsTop5.map((g) => g.avgScore));

  return (
    <div className="space-y-6">
      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-semibold text-red-700 dark:border-red-300/20 dark:bg-red-950/40 dark:text-red-200">
          {error}
        </div>
      )}

      {/* Header controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {TIMEFRAMES.map((tf) => (
            <button
              key={tf.key}
              type="button"
              onClick={() => setTimeframe(tf.key)}
              className={`rounded-full px-4 py-1.5 text-xs font-bold transition ${
                timeframe === tf.key
                  ? "bg-teal-700 text-white dark:bg-teal-300 dark:text-slate-950"
                  : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-white/10 dark:bg-slate-800 dark:text-slate-200"
              }`}
            >
              {tf.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
          <span className="rounded-full bg-amber-100 px-3 py-1 font-bold text-amber-900 dark:bg-amber-400/15 dark:text-amber-200">
            <Coins className="mr-1 inline h-3.5 w-3.5" />
            {data.settings.flashCardCoins} coins / {data.settings.flashCardBatch} flash cards · {data.settings.diyQuizCoins} / DIY quiz
          </span>
          <Link
            href={resolvedGroupsHref}
            className="inline-flex items-center gap-1 rounded-full border border-teal-700 bg-white px-3 py-1 font-bold text-teal-800 hover:bg-teal-50 dark:border-teal-300/40 dark:bg-slate-800 dark:text-teal-200"
          >
            <Users className="h-3.5 w-3.5" /> Challenge Groups ({data.groupsAll.length}/{data.maxGroups})
          </Link>
          {isTutorOrAdmin && (
            <Link
              href="/tutor/settings"
              className="inline-flex items-center gap-1 rounded-full border border-slate-300 bg-white px-3 py-1 font-bold text-slate-700 hover:bg-slate-50 dark:border-white/15 dark:bg-slate-800 dark:text-slate-200"
            >
              <Settings className="h-3.5 w-3.5" /> Configure
            </Link>
          )}
        </div>
      </div>

      {/* Personal Stats Banner (Students only) */}
      {data.viewerRole === "STUDENT" && data.myEntry && (
        <section className="grid grid-cols-2 gap-3 rounded-3xl border border-teal-400 bg-gradient-to-br from-teal-100 via-white to-cyan-100 p-4 shadow-sm dark:border-teal-300/20 dark:from-[#153d37] dark:via-slate-800 dark:to-[#153444] sm:grid-cols-4 sm:p-5">
          <div>
            <p className="text-[11px] font-extrabold uppercase tracking-wider text-teal-800 dark:text-teal-300">Your Rank</p>
            <p className="mt-1 text-3xl font-black text-navy dark:text-white">#{data.myEntry.rank}</p>
            <p className="text-xs text-slate-600 dark:text-slate-300">of {data.totalActiveStudents} students</p>
          </div>
          <div>
            <p className="text-[11px] font-extrabold uppercase tracking-wider text-teal-800 dark:text-teal-300">Total Score</p>
            <p className="mt-1 text-3xl font-black text-navy dark:text-white">{data.myEntry.totalScore}</p>
            <p className="text-xs text-slate-600 dark:text-slate-300">Coins + Quiz Best</p>
          </div>
          <div>
            <p className="text-[11px] font-extrabold uppercase tracking-wider text-amber-800 dark:text-amber-300">Coins</p>
            <p className="mt-1 text-3xl font-black text-navy dark:text-white">{data.myEntry.coins}</p>
            <p className="text-xs text-slate-600 dark:text-slate-300">{data.myEntry.correctFlashCards} correct cards</p>
          </div>
          <div>
            <p className="text-[11px] font-extrabold uppercase tracking-wider text-indigo-800 dark:text-indigo-300">Quiz Best Sum</p>
            <p className="mt-1 text-3xl font-black text-navy dark:text-white">{data.myEntry.quizBestScore}</p>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              Group: {data.myEntry.groupName || "None"}
            </p>
          </div>
        </section>
      )}

      {/* Individual vs Group Tab Switcher */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setTab("individual")}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-bold transition ${
            tab === "individual"
              ? "bg-teal-700 text-white"
              : "border border-slate-200 bg-white text-slate-700 dark:border-white/10 dark:bg-slate-800 dark:text-slate-200"
          }`}
        >
          <Trophy className="h-4 w-4" /> Top 5 Students
        </button>
        <button
          type="button"
          onClick={() => setTab("groups")}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-bold transition ${
            tab === "groups"
              ? "bg-teal-700 text-white"
              : "border border-slate-200 bg-white text-slate-700 dark:border-white/10 dark:bg-slate-800 dark:text-slate-200"
          }`}
        >
          <Users className="h-4 w-4" /> Top 5 Groups
        </button>
      </div>

      {/* INDIVIDUAL LEADERBOARD */}
      {tab === "individual" && (
        <section className="space-y-4 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm dark:border-white/10 dark:bg-slate-800">
          <div>
            <h2 className="text-xl font-black text-navy dark:text-white">Individual Leaderboard (Top 5)</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Ranked by total score (Coins + Best Tutor-Assigned Quiz Scores).
            </p>
          </div>

          {data.individualTop5.length === 0 ? (
            <p className="rounded-xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500 dark:border-white/10 dark:text-slate-400">
              No student scores recorded yet for this period.
            </p>
          ) : (
            <div className="space-y-3">
              {data.individualTop5.map((entry) => {
                const widthPct = Math.max(4, Math.round((entry.totalScore / maxIndividualScore) * 100));
                const isMe = entry.userId === data.viewerUserId;
                return (
                  <div
                    key={entry.userId}
                    className={`rounded-2xl border p-4 ${
                      isMe
                        ? "border-teal-500 bg-teal-50/60 dark:border-teal-400/50 dark:bg-teal-400/10"
                        : "border-slate-200 dark:border-white/10"
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-3">
                        <span className={`flex h-8 w-8 items-center justify-center rounded-full text-xs font-black ${rankBadge(entry.rank)}`}>
                          {entry.rank}
                        </span>
                        <div>
                          <p className="font-black text-slate-900 dark:text-white">
                            {entry.name && entry.name !== entry.studentId
                              ? `${entry.name} (${entry.studentId})`
                              : entry.studentId}
                            {isMe && <span className="ml-2 text-xs font-bold text-teal-700 dark:text-teal-300">(You)</span>}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            {entry.coins} coins · {entry.quizBestScore} quiz pts · {entry.correctFlashCards} correct cards
                          </p>
                        </div>
                      </div>
                      <p className="text-xl font-black text-navy dark:text-white">{entry.totalScore} pts</p>
                    </div>
                    <div className="mt-3 h-3 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-900">
                      <div
                        className={`h-full rounded-full transition-all duration-500 ${barColor(entry.rank)}`}
                        style={{ width: `${entry.totalScore > 0 ? widthPct : 0}%` }}
                      />
                    </div>
                  </div>
                );
              })}

              {data.viewerRole === "STUDENT" && data.myEntry && data.myEntry.rank > 5 && (
                <div className="mt-4 rounded-2xl border border-dashed border-teal-400 bg-teal-50/40 px-4 py-3 text-xs font-bold text-teal-900 dark:border-teal-400/40 dark:bg-teal-400/10 dark:text-teal-100">
                  Your position: #{data.myEntry.rank} ({data.myEntry.name && data.myEntry.name !== data.myEntry.studentId ? `${data.myEntry.name} (${data.myEntry.studentId})` : data.myEntry.studentId}) — {data.myEntry.totalScore} pts ({data.myEntry.coins} coins + {data.myEntry.quizBestScore} quiz pts)
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {/* GROUP LEADERBOARD (Read-only rankings & chart) */}
      {tab === "groups" && (
        <section className="space-y-4 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm dark:border-white/10 dark:bg-slate-800">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-xl font-black text-navy dark:text-white">Group Leaderboard (Top 5)</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Ranked by <strong>average score per member</strong>.
              </p>
            </div>
            <Link
              href={resolvedGroupsHref}
              className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-3.5 py-2 text-xs font-bold text-white hover:bg-teal-800"
            >
              <Users className="h-3.5 w-3.5" /> Open Challenge Groups
            </Link>
          </div>

          {data.groupsTop5.length === 0 ? (
            <p className="rounded-xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500 dark:border-white/10 dark:text-slate-400">
              No challenge groups yet. Go to <strong>Challenge Groups</strong> to create one.
            </p>
          ) : (
            <div className="space-y-3">
              {data.groupsTop5.map((group) => {
                const widthPct = Math.max(4, Math.round((group.avgScore / maxGroupAvg) * 100));
                const isMember = group.members.some((m) => m.userId === data.viewerUserId);
                return (
                  <div
                    key={group.id}
                    className={`rounded-2xl border p-4 ${
                      isMember
                        ? "border-teal-500 bg-teal-50/50 dark:border-teal-400/50 dark:bg-teal-400/10"
                        : "border-slate-200 dark:border-white/10"
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="flex items-start gap-3">
                        <span className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-black ${rankBadge(group.rank)}`}>
                          {group.rank}
                        </span>
                        <div>
                          <p className="flex flex-wrap items-center gap-2 font-black text-slate-900 dark:text-white">
                            <span>{group.name}</span>
                            {isMember && (
                              <span className="rounded-full bg-teal-200 px-2 py-0.5 text-[10px] font-bold text-teal-900 dark:bg-teal-400/20 dark:text-teal-200">
                                Your group
                              </span>
                            )}
                          </p>
                          <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
                            {group.memberCount}/{data.maxGroupSize} members · Total: {group.totalScore} pts
                          </p>
                          <div className="mt-2 flex flex-wrap gap-1.5">
                            {group.members.map((m) => (
                              <span
                                key={m.userId}
                                className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700 dark:bg-white/10 dark:text-slate-200"
                              >
                                {m.role === "LEADER" && <Crown className="h-3 w-3 text-amber-500" />}
                                {m.studentId} ({m.totalScore})
                              </span>
                            ))}
                          </div>
                        </div>
                      </div>
                      <p className="text-xl font-black text-navy dark:text-white">{group.avgScore} avg</p>
                    </div>
                    <div className="mt-3 h-3 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-900">
                      <div
                        className={`h-full rounded-full transition-all duration-500 ${barColor(group.rank)}`}
                        style={{ width: `${group.avgScore > 0 ? widthPct : 0}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
