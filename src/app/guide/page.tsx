import Link from "next/link";
import { BookOpen } from "lucide-react";
import PublicPageHeader from "@/components/PublicPageHeader";
import UserGuideTabs from "@/components/UserGuideTabs";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "User Guide | Studylea",
  description: "Step-by-step user guide manuals for Students, Tutors, and Administrators on Studylea.",
};

export default function UserGuidePage() {
  return (
    <main className="min-h-screen bg-[#f5f7f2] text-slate-900 dark:bg-[#101a1a] dark:text-white">
      <PublicPageHeader />

      <div className="mx-auto max-w-6xl space-y-8 px-4 py-10 sm:px-6">
        <section className="rounded-3xl border border-teal-400 bg-gradient-to-br from-teal-100 via-white to-cyan-100 p-6 shadow-sm dark:border-teal-300/15 dark:from-[#153d37] dark:via-slate-800 dark:to-[#153444] sm:p-10">
          <p className="inline-flex items-center gap-2 text-xs font-extrabold uppercase tracking-[0.18em] text-teal-800 dark:text-teal-300">
            <BookOpen className="h-4 w-4" /> User Guide &amp; Manuals
          </p>
          <h1 className="mt-2 text-3xl font-black tracking-tight text-slate-900 dark:text-white sm:text-4xl">
            Getting started with Studylea
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-700 dark:text-slate-300 sm:text-base">
            No login required. Choose your role below to read a complete step-by-step guide covering classrooms, lessons, quizzes, flash cards, leaderboards, and platform settings.
          </p>
        </section>

        <UserGuideTabs />

        <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 text-sm dark:border-white/10 dark:bg-slate-800">
          <p className="text-slate-600 dark:text-slate-300">
            Still have questions or need technical assistance?
          </p>
          <div className="flex flex-wrap gap-3">
            <Link href="/support" className="font-bold text-teal-700 underline underline-offset-2 hover:text-teal-600 dark:text-teal-300">
              Visit Support
            </Link>
            <Link href="/terms" className="font-bold text-slate-600 underline underline-offset-2 hover:text-slate-900 dark:text-slate-300">
              Terms of Use
            </Link>
            <Link href="/privacy" className="font-bold text-slate-600 underline underline-offset-2 hover:text-slate-900 dark:text-slate-300">
              Privacy Policy
            </Link>
          </div>
        </div>
      </div>
    </main>
  );
}
