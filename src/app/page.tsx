// Change history
// - 2026-12-18: Updated marketing messaging and feature showcase for StudyLea classrooms, lessons, and quizzes.
// - 2026-12-15: Created the public StudyLea landing page.

import Link from "next/link";
import ThemeToggle from "@/components/ThemeToggle";
import IdealeaBrand from "@/components/IdealeaBrand";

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
            className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-bold text-slate-800 transition hover:bg-slate-50 dark:border-white/15 dark:bg-slate-800 dark:text-white dark:hover:bg-slate-700"
          >
            Log in
          </Link>
          <Link
            href="/register"
            className="rounded-xl bg-teal-700 px-4 py-2 text-sm font-bold text-white transition hover:bg-teal-800 dark:bg-teal-500 dark:text-slate-950 dark:hover:bg-teal-400"
          >
            Register
          </Link>
        </div>
      </nav>

      <section className="mx-auto grid max-w-6xl items-center gap-10 px-6 py-14 md:grid-cols-2 md:py-20">
        <div>
          <p className="text-xs font-black uppercase tracking-[0.2em] text-teal-700 dark:text-aqua">
            Classroom learning &amp; assessment
          </p>
          <h1 className="mt-3 text-4xl font-black leading-tight sm:text-5xl dark:text-white">
            <span className="text-teal-500 dark:text-teal-300">study</span>
            <span className="text-teal-800 dark:text-teal-500">lea</span>: Structured lessons, smart question banks, and clear progress.
          </h1>
          <p className="mt-5 max-w-xl text-lg leading-relaxed text-slate-600 dark:text-slate-300">
            Built for tutors and students. Author interactive lessons with slide decks and code examples, build
            multi-format question banks with AI, and run timed classroom or self-practice quizzes with instant feedback.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link
              href="/register"
              className="rounded-xl bg-teal-700 px-6 py-3 font-bold text-white shadow-sm transition hover:bg-teal-800 dark:bg-teal-500 dark:text-slate-950 dark:hover:bg-teal-400"
            >
              Get started
            </Link>
            <Link
              href="/login"
              className="rounded-xl border border-slate-300 bg-white px-6 py-3 font-bold text-slate-800 transition hover:bg-slate-50 dark:border-white/15 dark:bg-slate-800 dark:text-white dark:hover:bg-slate-700"
            >
              Sign in
            </Link>
            <Link
              href="/support"
              className="rounded-xl border border-teal-300 bg-teal-50 px-6 py-3 font-bold text-teal-800 transition hover:bg-teal-100 dark:border-teal-400/25 dark:bg-teal-400/10 dark:text-teal-200 dark:hover:bg-teal-400/20"
            >
              Support
            </Link>
          </div>
        </div>

        <div className="rounded-[2rem] bg-navy p-7 text-white shadow-xl dark:border dark:border-white/10">
          <div className="space-y-4 rounded-2xl bg-white p-6 text-navy dark:bg-slate-900 dark:text-white">
            <div className="flex items-center justify-between gap-2">
              <span className="rounded-full bg-teal-100 px-3 py-1 text-xs font-extrabold uppercase tracking-wider text-teal-800 dark:bg-teal-400/15 dark:text-teal-300">
                Classroom Workspace
              </span>
              <span className="text-xs font-bold text-slate-500 dark:text-slate-400">Tutors &amp; Students</span>
            </div>
            <h2 className="text-2xl font-black">Data Structures &amp; Algorithms</h2>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              Interactive lessons, downloadable slide decks, syntax-highlighted code walkthroughs, and timed topic quizzes.
            </p>
            <div className="space-y-2 pt-1">
              <div className="flex items-center justify-between text-xs font-bold text-slate-600 dark:text-slate-300">
                <span>Quiz Readiness &amp; Activity</span>
                <span>85%</span>
              </div>
              <div className="h-3 rounded-full bg-slate-100 dark:bg-slate-800">
                <div className="h-3 w-[85%] rounded-full bg-teal-600 dark:bg-aqua" />
              </div>
            </div>
            <div className="grid grid-cols-3 gap-2 pt-2 text-center text-xs font-bold">
              <div className="rounded-xl bg-slate-50 p-2.5 text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                Slides &amp; PPTX
              </div>
              <div className="rounded-xl bg-slate-50 p-2.5 text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                6 Quiz Formats
              </div>
              <div className="rounded-xl bg-slate-50 p-2.5 text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                Instant Review
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-6 pb-16">
        <div className="grid gap-5 md:grid-cols-3">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-white/10 dark:bg-slate-800/80">
            <h3 className="text-lg font-black text-slate-900 dark:text-white">Tutor Lesson &amp; Slide Studio</h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              Draft lessons manually or with AI from your notes and files, complete with interactive slide decks, PowerPoint export, and formatted code blocks.
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-white/10 dark:bg-slate-800/80">
            <h3 className="text-lg font-black text-slate-900 dark:text-white">Multi-Format Question Banks</h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              Organize questions by module and topic across MCQ, fill-in-the-blanks, matching, short answer, and code review &amp; tracing formats.
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-white/10 dark:bg-slate-800/80">
            <h3 className="text-lg font-black text-slate-900 dark:text-white">Classroom &amp; Self-Practice Quizzes</h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              Tutors assign timed quizzes to classrooms while students can also build custom topic-based practice quizzes and review every result in My Activity.
            </p>
          </div>
        </div>
      </section>

      <footer className="border-t border-slate-200 px-6 py-6 text-center text-sm dark:border-white/10 dark:text-slate-400">
        <div className="flex flex-col items-center justify-center gap-2 sm:flex-row sm:gap-4">
          <span className="font-bold text-slate-900 dark:text-white">StudyLea</span>
          <span className="text-slate-600 dark:text-slate-300">Classroom learning and assessment platform for tutors and students</span>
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
