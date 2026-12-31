// Change history
// - 2026-12-17: Created shared module shell and module spaces cards so every module page has consistent navigation and quick links.

import Link from "next/link";
import type { ReactNode } from "react";
import { Activity, ArrowLeft, Bookmark, BookOpen, ClipboardList, Code2, Layers, Route, School, Trophy, Users } from "lucide-react";
import ThemeToggle from "@/components/ThemeToggle";
import CoinBadge from "@/components/CoinBadge";
import MobileClassroomNav from "@/components/MobileClassroomNav";

/** Identifies which module space is currently open for navigation highlighting. */
export type ModuleSpaceKey = "overview" | "learn" | "quizzes" | "flashcards" | "practicals" | "leaderboard" | "groups" | "paths" | "saved" | "activity" | "course-request";

/** Minimal classroom fields needed by the module shell. */
export type ModuleShellClassroom = {
  id: string;
  name: string;
  subject: string;
  flashCardsEnabled?: boolean;
};

const MODULE_TABS: Array<{ key: ModuleSpaceKey; label: string; segment: string }> = [
  { key: "overview", label: "Overview", segment: "" },
  { key: "learn", label: "Lessons", segment: "/learn" },
  { key: "quizzes", label: "Quizzes", segment: "/quizzes" },
  { key: "flashcards", label: "Flash Cards", segment: "/flashcards" },
  { key: "practicals", label: "Practicals", segment: "/practicals" },
  { key: "leaderboard", label: "Leaderboard", segment: "/leaderboard" },
  { key: "groups", label: "Groups", segment: "/groups" },
  { key: "paths", label: "Paths", segment: "/paths" },
  { key: "saved", label: "Saved", segment: "/saved" },
  { key: "activity", label: "Activity", segment: "/activity" },
];

/** Builds the href for one module space inside a specific module. */
export function moduleSpaceHref(classroomId: string, key: ModuleSpaceKey): string {
  const tab = MODULE_TABS.find((item) => item.key === key);
  return `/classes/${classroomId}${tab?.segment ?? ""}`;
}

/**
 * Shared page shell for student module pages. It renders the top header,
 * module navigation tabs, and the contained page body.
 */
export function ModuleShell({
  classroom,
  active,
  children,
}: {
  classroom: ModuleShellClassroom;
  active: ModuleSpaceKey;
  children: ReactNode;
}) {
  const backHref = active === "overview" ? "/dashboard" : `/classes/${classroom.id}`;
  const backLabel = active === "overview" ? "Dashboard" : "Classroom";
  const visibleTabs = MODULE_TABS.filter((tab) => tab.key !== "flashcards" || classroom.flashCardsEnabled === true);
  const mobileNavItems = visibleTabs.map((tab) => ({
    key: tab.key,
    label: tab.label,
    href: moduleSpaceHref(classroom.id, tab.key),
    selected: active === tab.key,
  }));

  return (
    <main className="min-h-screen bg-[#f5f7f2] dark:bg-[#101a1a]">
      <header className="sticky top-0 z-20 border-b border-gray-200 bg-white/85 backdrop-blur-xl dark:border-white/10 dark:bg-[#172625]/90">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 py-2 sm:px-6">
          <div className="flex min-w-0 items-center gap-3 sm:contents">
            <Link
              href={backHref}
              className="inline-flex shrink-0 items-center gap-2 text-sm font-semibold text-gray-600 transition hover:text-teal-700 dark:text-slate-300 dark:hover:text-teal-300"
            >
              <ArrowLeft className="h-4 w-4" /> <span className="hidden sm:inline">{backLabel}</span>
            </Link>
            <span className="flex min-w-0 items-center gap-2 truncate text-sm font-bold text-gray-900 dark:text-white sm:text-base">
              <School className="h-4 w-4 shrink-0 text-teal-700 dark:text-teal-300" />
              <span className="truncate">{classroom.name}</span>
            </span>
          </div>
          <div className="shrink-0"><ThemeToggle /></div>
        </div>
        <MobileClassroomNav items={mobileNavItems} />
        <nav
          aria-label="My Spaces"
          className="mx-auto hidden max-w-6xl flex-wrap items-center gap-1 border-t border-gray-100 px-4 py-2 dark:border-white/5 sm:px-6 md:flex"
        >
          {visibleTabs.map((tab) => {
            const selected = active === tab.key;
            return (
              <Link
                key={tab.key}
                href={moduleSpaceHref(classroom.id, tab.key)}
                aria-current={selected ? "page" : undefined}
                className={`shrink-0 whitespace-nowrap rounded-full px-2.5 py-1.5 text-[13px] font-bold transition ${
                  selected
                    ? "bg-teal-700 text-white dark:bg-teal-300 dark:text-slate-950"
                    : "text-gray-600 hover:bg-teal-100 hover:text-teal-800 dark:text-slate-300 dark:hover:bg-teal-300/10 dark:hover:text-teal-200"
                }`}
              >
                {tab.label}
              </Link>
            );
          })}
        </nav>
      </header>
      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">{children}</div>
    </main>
  );
}

/**
 * Replicates the student dashboard's other spaces inside one module.
 * Counts are scoped to the selected module so each card reflects module-only data.
 */
export function ModuleSpacesCards({
  classroomId,
  counts,
}: {
  classroomId: string;
  counts: {
    lessons: number;
    quizzes?: number;
    paths: number;
    saved: number;
    completed: number;
    flashCardsEnabled?: boolean;
    coinRules?: {
      flashCardCoins: number;
      flashCardBatch: number;
      diyQuizCoins: number;
      lessonCoins?: number;
    };
  };
}) {
  const quizCount = counts.quizzes ?? 0;
  const fcCoins = counts.coinRules?.flashCardCoins ?? 10;
  const fcBatch = counts.coinRules?.flashCardBatch ?? 5;
  const diyCoins = counts.coinRules?.diyQuizCoins ?? 5;
  const lessonCoins = counts.coinRules?.lessonCoins ?? 5;

  const quizAndFlashCardSpaces = [
    {
      href: moduleSpaceHref(classroomId, "quizzes"),
      title: "Quizzes",
      detail: "Take assigned classroom quizzes or run your own practice quiz.",
      count: `${quizCount} ${quizCount === 1 ? "quiz" : "quizzes"}`,
      icon: ClipboardList,
      style: "amber",
      coinDescription: `Your best score on each tutor-assigned quiz counts directly toward your Leaderboard total score.\n\nComplete a DIY practice quiz to earn ${diyCoins} coin${diyCoins === 1 ? "" : "s"} each time.`,
    },
    ...(counts.flashCardsEnabled === true
      ? [
          {
            href: moduleSpaceHref(classroomId, "flashcards"),
            title: "Flash Cards",
            detail: "Practice with flip cards drawn from this module's question banks.",
            count: "Flip & recall",
            icon: Layers,
            style: "sky",
            coinDescription: `Earn ${fcCoins} coin${fcCoins === 1 ? "" : "s"} for every ${fcBatch} unique flash card${fcBatch === 1 ? "" : "s"} you answer correctly per day.`,
          },
        ]
      : []),
  ];

  const challengeSpaces = [
    {
      href: moduleSpaceHref(classroomId, "leaderboard"),
      title: "Leaderboard",
      detail: "View the Top 5 students and Top 5 groups rankings and charts.",
      count: "Coins & rankings",
      icon: Trophy,
      style: "emerald",
    },
    {
      href: moduleSpaceHref(classroomId, "groups"),
      title: "Challenge Groups",
      detail: "Create your challenge group (max 1 per student, 5 per class) and manage members.",
      count: "Team competition",
      icon: Users,
      style: "indigo",
    },
  ];

  const mySpaces = [
    {
      href: moduleSpaceHref(classroomId, "learn"),
      title: "Explore lessons",
      detail: "Browse the lessons assigned to this module.",
      count: `${counts.lessons} ${counts.lessons === 1 ? "lesson" : "lessons"}`,
      icon: BookOpen,
      style: "sky",
      coinDescription: `Earn ${lessonCoins} coin${lessonCoins === 1 ? "" : "s"} the first time you complete each lesson in this classroom.`,
    },
    {
      href: moduleSpaceHref(classroomId, "paths"),
      title: "Learning path",
      detail: "Follow this module's lessons step by step.",
      count: `${counts.paths} ${counts.paths === 1 ? "topic" : "topics"}`,
      icon: Route,
      style: "indigo",
    },
    {
      href: moduleSpaceHref(classroomId, "saved"),
      title: "Saved lessons",
      detail: "Return to module lessons you bookmarked.",
      count: `${counts.saved} saved`,
      icon: Bookmark,
      style: "rose",
    },
    {
      href: moduleSpaceHref(classroomId, "activity"),
      title: "My activity",
      detail: "See your progress and quiz scores in this module.",
      count: `${counts.completed} of ${counts.lessons} completed`,
      icon: Activity,
      style: "emerald",
    },
  ];

  function renderSpaceCard(
    space: (typeof mySpaces)[number] & { coinDescription?: string },
  ) {
    const Icon = space.icon;
    const tone =
      space.style === "sky"
        ? "bg-sky-200 text-sky-800 dark:bg-sky-300/15 dark:text-sky-200"
        : space.style === "amber"
          ? "bg-amber-200 text-amber-800 dark:bg-amber-300/15 dark:text-amber-200"
          : space.style === "indigo"
            ? "bg-indigo-200 text-indigo-800 dark:bg-indigo-300/15 dark:text-indigo-200"
            : space.style === "violet"
              ? "bg-violet-200 text-violet-800 dark:bg-violet-300/15 dark:text-violet-200"
              : space.style === "rose"
                ? "bg-rose-200 text-rose-800 dark:bg-rose-300/15 dark:text-rose-200"
                : "bg-emerald-200 text-emerald-800 dark:bg-emerald-300/15 dark:text-emerald-200";
    const surface =
      space.style === "sky"
        ? "border-sky-400 bg-sky-200"
        : space.style === "amber"
          ? "border-amber-400 bg-amber-200"
          : space.style === "indigo"
            ? "border-indigo-400 bg-indigo-200"
            : space.style === "violet"
              ? "border-violet-400 bg-violet-200"
              : space.style === "rose"
                ? "border-rose-400 bg-rose-200"
                : "border-emerald-400 bg-emerald-200";
    return (
      <Link
        key={space.href}
        href={space.href}
        className={`group flex min-h-36 items-start gap-4 rounded-2xl border ${surface} p-5 shadow-sm transition hover:-translate-y-1 hover:border-teal-400 hover:shadow-lg dark:border-white/10 dark:bg-slate-800 dark:hover:border-teal-300/30 sm:p-6`}
      >
        <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ${tone}`}>
          <Icon className="h-6 w-6" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-center justify-between gap-2">
            <span className="text-lg font-extrabold text-gray-900 dark:text-white">{space.title}</span>
            <span aria-hidden="true" className="text-gray-700 transition group-hover:translate-x-1 group-hover:text-teal-700 dark:text-slate-500 dark:group-hover:text-teal-300">→</span>
          </span>
          <span className="mt-1 block text-base leading-6 text-gray-800 dark:text-slate-300">{space.detail}</span>
          <span className="mt-3 flex flex-wrap items-center gap-2 text-sm font-bold text-gray-700 dark:text-slate-400">
            <span>{space.count}</span>
            {space.coinDescription && (
              <CoinBadge
                title={`Earn Coins in ${space.title}`}
                description={space.coinDescription}
              />
            )}
          </span>
        </span>
      </Link>
    );
  }

  return (
    <div className="mb-8 space-y-10">
      <section aria-labelledby="module-quiz-spaces-heading">
        <div className="mb-4">
          <h2 id="module-quiz-spaces-heading" className="text-xl font-bold text-gray-900 dark:text-white">Quiz &amp; Flash Card Spaces</h2>
          <p className="mt-1 text-base text-gray-700 dark:text-slate-400">Access assigned quizzes or practice with flash cards in this classroom.</p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          {quizAndFlashCardSpaces.map(renderSpaceCard)}
        </div>
      </section>

      <section aria-labelledby="module-challenges-heading">
        <div className="mb-4">
          <h2 id="module-challenges-heading" className="text-xl font-bold text-gray-900 dark:text-white">Challenges</h2>
          <p className="mt-1 text-base text-gray-700 dark:text-slate-400">Compete on the classroom leaderboard and form challenge groups.</p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          {challengeSpaces.map(renderSpaceCard)}
        </div>
      </section>

      <section aria-labelledby="module-spaces-heading">
        <div className="mb-4">
          <h2 id="module-spaces-heading" className="text-xl font-bold text-gray-900 dark:text-white">My Spaces</h2>
          <p className="mt-1 text-base text-gray-700 dark:text-slate-400">Choose what you&apos;d like to do inside this module.</p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          {mySpaces.map(renderSpaceCard)}
          <Link
            href={moduleSpaceHref(classroomId, "practicals")}
            className="group flex min-h-40 items-start gap-4 rounded-2xl border border-teal-400 bg-teal-200/70 p-5 shadow-sm transition hover:-translate-y-1 hover:border-teal-500 hover:shadow-lg dark:border-white/10 dark:bg-slate-800 dark:hover:border-teal-300/30 sm:p-6"
          >
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-teal-300/70 text-teal-900 dark:bg-teal-400/20 dark:text-teal-200">
              <Code2 className="h-6 w-6" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="flex items-center justify-between gap-2">
                <span className="text-lg font-extrabold text-gray-900 dark:text-white">Coding Practicals</span>
                <span aria-hidden="true" className="text-gray-700 transition group-hover:translate-x-1 group-hover:text-teal-700 dark:text-slate-500 dark:group-hover:text-teal-300">→</span>
              </span>
              <span className="mt-1 block text-base leading-6 text-gray-800 dark:text-slate-300">
                Download practical coding exercises, run local tests with run.js, and view released solutions.
              </span>
              <span className="mt-3 block text-sm font-bold text-gray-700 dark:text-slate-400">Exercises &amp; Solutions</span>
            </span>
          </Link>
        </div>
      </section>
    </div>
  );
}
