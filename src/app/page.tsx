// Change history
// - 2026-12-30: Updated landing page marketing key points to reflect current StudyLea capabilities and standardized brand wordmark to StudyLea.
// - 2026-12-18: Updated marketing messaging and feature showcase for StudyLea classrooms, lessons, and quizzes.
// - 2026-12-15: Created the public StudyLea landing page.

import Link from "next/link";
import {
  BarChart3,
  BookOpen,
  Database,
  Download,
  Layers,
  ShieldCheck,
  Sparkles,
  Trophy,
} from "lucide-react";
import ThemeToggle from "@/components/ThemeToggle";
import IdealeaBrand from "@/components/IdealeaBrand";

const FEATURES = [
  {
    icon: BookOpen,
    title: "Interactive Lesson Studio",
    description:
      "Build modular lessons with Markdown templates, syntax-highlighted code blocks, tables, inline flash cards, quick quizzes, HTML, PDFs, and PowerPoint slide decks — with per-attachment download controls and clean PDF printing.",
  },
  {
    icon: Database,
    title: "AI Multi-Format Question Banks",
    description:
      "Create or AI-generate questions across 6 formats: single/multi MCQ, inline table fill-in-the-blanks, color-coded matching, short answer, and code tracing — with duplicate detection and JSON export/import.",
  },
  {
    icon: Download,
    title: "Timed & Offline Quiz Apps",
    description:
      "Assign randomized, timed classroom quizzes with auto-grading and question-by-question breakdowns — or export standalone HTML quiz apps that run offline with zero internet required.",
  },
  {
    icon: Layers,
    title: "Timed Flash Cards & DIY Practice",
    description:
      "Run 1–60 minute randomized flash card sessions with code-block support, and let students build their own topic-based DIY practice quizzes at their own pace.",
  },
  {
    icon: Trophy,
    title: "Leaderboards, Coins & Groups",
    description:
      "Motivate learners with Top 5 Individual and Group leaderboards across Week, Month, and All Time, tutor-configured coin reward rules, and team Challenge Groups.",
  },
  {
    icon: BarChart3,
    title: "Progress Reports & Personal Themes",
    description:
      "Track published lessons, quizzes, flash cards, and coins from classroom overview to individual student reports. Every user’s Accent Color, Surface Mood, Wallpaper, and font settings follow their account.",
  },
];

const ROLES = [
  {
    badge: "For Tutors",
    points: [
      "Author lessons, slide decks, and multi-format question banks (with private or shared LLMs)",
      "Export standalone offline interactive HTML quiz apps",
      "Monitor class & student progress reports and recover items from Trash Bin",
    ],
  },
  {
    badge: "For Students",
    points: [
      "Explore classroom lessons, bookmark favorites, and export crisp PDF notes",
      "Take timed tutor quizzes, DIY practice quizzes, and timed flash card runs",
      "Earn coins, form Challenge Groups, and climb leaderboards",
    ],
  },
  {
    badge: "For Administrators",
    points: [
      "Provision tutor and student accounts centrally (no open self-registration)",
      "Import rosters via CSV and configure default temporary passwords",
      "Manage deletion records with snapshot restore and CLI first-admin recovery",
    ],
  },
];

export default function HomePage() {
  return (
    <main className="min-h-screen bg-[#f5f7f2] text-slate-900 dark:bg-[#101a1a] dark:text-white">
      <nav className="mx-auto flex max-w-6xl items-center justify-between px-6 py-5">
        <div className="text-2xl font-bold dark:text-teal-300">
          <Link href="/" className="flex items-center gap-3" aria-label="StudyLea home">
            <IdealeaBrand />
          </Link>
        </div>
        <div className="flex items-center gap-3">
          <Link
            href="/guide"
            className="hidden rounded-xl px-3 py-2 text-sm font-bold text-slate-700 transition hover:bg-slate-100 hover:text-teal-700 dark:text-slate-200 dark:hover:bg-white/10 dark:hover:text-teal-300 sm:inline-flex"
          >
            User Guide
          </Link>
          <ThemeToggle />
          <Link
            href="/login"
            className="rounded-xl bg-teal-700 px-4 py-2 text-sm font-bold text-white transition hover:bg-teal-800 dark:bg-teal-500 dark:text-slate-950 dark:hover:bg-teal-400"
          >
            Sign in
          </Link>
        </div>
      </nav>

      <section className="mx-auto grid max-w-6xl items-center gap-10 px-6 py-12 md:grid-cols-2 md:py-16">
        <div>
          <p className="inline-flex items-center gap-1.5 text-xs font-black uppercase tracking-[0.2em] text-teal-700 dark:text-aqua">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            Classroom learning &amp; assessment
          </p>
          <h1 className="mt-3 text-4xl font-black leading-tight sm:text-5xl dark:text-white">
            <span className="text-slate-900 dark:text-white">Study</span>
            <span className="text-teal-600 dark:text-teal-300">Lea</span>: Interactive lessons, smart quizzes, and clear progress.
          </h1>
          <p className="mt-5 max-w-xl text-lg leading-relaxed text-slate-600 dark:text-slate-300">
            An all-in-one classroom platform for tutors and students. Author rich lessons with code and slides, build
            AI-assisted question banks, run timed or offline HTML quizzes, practice with flash cards, and track every
            milestone with leaderboards and progress reports.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link
              href="/login"
              className="rounded-xl bg-teal-700 px-6 py-3 font-bold text-white shadow-sm transition hover:bg-teal-800 dark:bg-teal-500 dark:text-slate-950 dark:hover:bg-teal-400"
            >
              Sign in
            </Link>
            <Link
              href="/guide"
              className="rounded-xl border border-teal-300 bg-teal-50 px-6 py-3 font-bold text-teal-800 transition hover:bg-teal-100 dark:border-teal-400/25 dark:bg-teal-400/10 dark:text-teal-200 dark:hover:bg-teal-400/20"
            >
              User Guide
            </Link>
          </div>
        </div>

        <div className="rounded-[2rem] bg-navy p-7 text-white shadow-xl dark:border dark:border-white/10">
          <div className="space-y-4 rounded-2xl bg-white p-6 text-navy dark:bg-slate-900 dark:text-white">
            <div className="flex items-center justify-between gap-2">
              <span className="rounded-full bg-teal-100 px-3 py-1 text-xs font-extrabold uppercase tracking-wider text-teal-800 dark:bg-teal-400/15 dark:text-teal-300">
                Classroom Workspace
              </span>
              <span className="text-xs font-bold text-slate-500 dark:text-slate-400">Online &amp; Offline</span>
            </div>
            <h2 className="text-2xl font-black">Everything in one place</h2>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              Modular lessons, code-ready flash cards, timed assessments, standalone offline quiz exports, coins, and
              student analytics — ready on desktop and mobile.
            </p>
            <div className="space-y-2 pt-1">
              <div className="flex items-center justify-between text-xs font-bold text-slate-600 dark:text-slate-300">
                <span>Published Classroom Progress</span>
                <span>92%</span>
              </div>
              <div className="h-3 rounded-full bg-slate-100 dark:bg-slate-800">
                <div className="h-3 w-[92%] rounded-full bg-teal-600 dark:bg-aqua" />
              </div>
            </div>
            <div className="grid grid-cols-3 gap-2 pt-2 text-center text-xs font-bold">
              <div className="rounded-xl bg-slate-50 p-2.5 text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                6 Quiz Formats
              </div>
              <div className="rounded-xl bg-slate-50 p-2.5 text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                Offline Export
              </div>
              <div className="rounded-xl bg-slate-50 p-2.5 text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                Flash Cards
              </div>
              <div className="rounded-xl bg-slate-50 p-2.5 text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                Leaderboards
              </div>
              <div className="rounded-xl bg-slate-50 p-2.5 text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                PDF Notes
              </div>
              <div className="rounded-xl bg-slate-50 p-2.5 text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                AI Studio
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-6 pb-14">
        <div className="mb-8 text-center">
          <p className="text-xs font-black uppercase tracking-[0.2em] text-teal-700 dark:text-aqua">Key Capabilities</p>
          <h2 className="mt-2 text-3xl font-black tracking-tight text-slate-900 dark:text-white">
            Built for real classrooms and self-paced mastery
          </h2>
        </div>
        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map(({ icon: Icon, title, description }) => (
            <div
              key={title}
              className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition hover:border-teal-300 dark:border-white/10 dark:bg-slate-800/80 dark:hover:border-teal-400/30"
            >
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-teal-100 text-teal-700 dark:bg-teal-400/15 dark:text-teal-300">
                <Icon className="h-5 w-5" aria-hidden="true" />
              </span>
              <h3 className="mt-4 text-lg font-black text-slate-900 dark:text-white">{title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">{description}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-6 pb-16">
        <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm dark:border-white/10 dark:bg-slate-800/80 sm:p-8">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="inline-flex items-center gap-1.5 text-xs font-black uppercase tracking-[0.18em] text-teal-700 dark:text-aqua">
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                Role-based workspace
              </p>
              <h2 className="mt-1 text-2xl font-black text-slate-900 dark:text-white">
                Tailored tools for every role
              </h2>
            </div>
          </div>
          <div className="grid gap-5 md:grid-cols-3">
            {ROLES.map((role) => (
              <div
                key={role.badge}
                className="rounded-2xl border border-slate-200 bg-slate-50 p-5 dark:border-white/10 dark:bg-slate-900/60"
              >
                <span className="inline-flex rounded-full bg-teal-100 px-3 py-1 text-xs font-extrabold uppercase tracking-wider text-teal-800 dark:bg-teal-400/15 dark:text-teal-300">
                  {role.badge}
                </span>
                <ul className="mt-4 space-y-2 text-sm text-slate-700 dark:text-slate-300">
                  {role.points.map((point) => (
                    <li key={point} className="flex items-start gap-2">
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-teal-600 dark:bg-teal-300" aria-hidden="true" />
                      <span>{point}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </section>

      <footer className="border-t border-slate-200 px-6 py-6 text-center text-sm dark:border-white/10 dark:text-slate-400">
        <div className="flex flex-col items-center justify-center gap-2 sm:flex-row sm:gap-4">
          <span className="font-extrabold">
            <span className="text-slate-900 dark:text-white">Study</span>
            <span className="text-teal-600 dark:text-teal-300">Lea</span>
          </span>
          <span className="text-slate-600 dark:text-slate-300">
            Classroom learning and assessment platform for tutors and students
          </span>
        </div>
        <div className="mt-2 inline-flex flex-wrap justify-center gap-4">
          <Link href="/guide" className="underline hover:text-teal-700 dark:text-slate-400 dark:hover:text-teal-300">User Guide</Link>
          <Link href="/terms" className="underline hover:text-teal-700 dark:text-slate-400 dark:hover:text-teal-300">Terms of Use</Link>
          <Link href="/privacy" className="underline hover:text-teal-700 dark:text-slate-400 dark:hover:text-teal-300">Privacy Policy</Link>
          <Link href="/support" className="underline hover:text-teal-700 dark:text-slate-400 dark:hover:text-teal-300">Support</Link>
        </div>
      </footer>
    </main>
  );
}
