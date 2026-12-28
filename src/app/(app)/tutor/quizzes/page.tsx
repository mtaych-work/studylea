import Link from "next/link";
import { redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { ArrowLeft } from "lucide-react";
import { authOptions } from "@/lib/auth";
import QuizzesTab from "@/components/tutor/QuizzesTab";
import ThemeToggle from "@/components/ThemeToggle";

export default async function TutorQuizzesPage() {
  const session = await getServerSession(authOptions);
  if (!session) redirect("/login");
  const role = session.user?.role?.toUpperCase();
  if (role !== "TUTOR" && role !== "ADMIN") redirect("/dashboard");

  return (
    <main className="min-h-screen bg-[#f5f7f2] dark:bg-[#101a1a]">
      <header className="sticky top-0 z-20 border-b border-gray-200 bg-white/85 backdrop-blur-xl dark:border-white/10 dark:bg-[#172625]/90">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
          <Link href="/dashboard" className="inline-flex shrink-0 items-center gap-2 text-sm font-semibold text-gray-600 hover:text-teal-700 dark:text-slate-300 dark:hover:text-teal-300">
            <ArrowLeft className="h-4 w-4" /> <span className="hidden sm:inline">Dashboard</span>
          </Link>
          <span className="min-w-0 truncate text-sm font-bold text-gray-900 dark:text-white sm:text-base">Question Banks, Quizzes and FlashCards</span>
          <div className="shrink-0"><ThemeToggle /></div>
        </div>
      </header>

      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        <section className="mb-6 rounded-3xl border border-teal-400 bg-gradient-to-br from-teal-100 via-white to-cyan-100 p-6 dark:border-teal-300/15 dark:from-[#153d37] dark:via-slate-800 dark:to-[#153444]">
          <p className="text-sm font-extrabold uppercase tracking-[.16em] text-teal-900 dark:text-teal-300">Tutor space</p>
          <h1 className="mt-1 text-2xl font-black tracking-tight text-gray-900 dark:text-white sm:text-3xl">Question Banks, Quizzes and FlashCards</h1>
          <p className="mt-2 max-w-2xl text-sm text-gray-700 dark:text-slate-300">
            Manage question banks by module code, generate multi-format questions with AI, preview student view, and assign quizzes and flash cards to classrooms.
          </p>
        </section>

        <QuizzesTab canExportQuiz={role === "TUTOR"} />
      </div>
    </main>
  );
}
