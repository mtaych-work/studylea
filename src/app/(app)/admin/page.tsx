/**
 * Change history:
 * - 2026-12-18: Migrated Class Management, User Management, Deletion Records, Built-in Designs, LLM Configuration, Settings, Shared Links, and Trash to the Admin Dashboard; moved Admin's My Spaces cards here.
 */
import Link from "next/link";
import { redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import prisma from "@/lib/prisma";
import { Activity, ArrowLeft, ArrowRight, Bookmark, BookOpen, Brain, ClipboardList, Route, Sparkles } from "lucide-react";
import IdealeaBrand from "@/components/IdealeaBrand";

export default async function AdminPage() {
  const session = await getServerSession(authOptions);

  if (!session || session.user.role?.toUpperCase() !== "ADMIN") {
    redirect("/dashboard");
  }

  const [totalLessons, completedLessons, totalPaths] = await Promise.all([
    prisma.lesson.count({ where: { isPublished: true } }),
    prisma.progress.count({ where: { userId: session.user.id, completed: true } }),
    prisma.category.count({ where: { lessons: { some: { isPublished: true } } } }),
  ]);
  const progressPercent = totalLessons ? Math.round((completedLessons / totalLessons) * 100) : 0;

  const sections = [
    {
      href: "/admin/content",
      title: "Content Management",
      description: "Edit categories and manage published lessons in the library.",
      icon: BookOpen,
      color: "bg-cyan-200 text-cyan-800 dark:bg-cyan-300/15 dark:text-cyan-200",
    },
    {
      href: "/admin/generation",
      title: "Content Generation",
      description: "Generate courses, review drafts, and approve lessons before publishing.",
      icon: Sparkles,
      color: "bg-violet-200 text-violet-800 dark:bg-violet-300/15 dark:text-violet-200",
    },
    {
      href: "/admin/quizzes",
      title: "Class Quizzes",
      description: "Review tutor-generated quizzes, top up question banks, set time limits, and publish or edit quizzes.",
      icon: ClipboardList,
      color: "bg-violet-200 text-violet-800 dark:bg-violet-300/15 dark:text-violet-200",
    },
    {
      href: "/admin/brain-breaks",
      title: "Brain Breaks",
      description: "View, generate, edit, and delete the quick challenges shown to learners after lessons.",
      icon: Brain,
      color: "bg-teal-200 text-teal-800 dark:bg-teal-300/15 dark:text-teal-200",
    },
  ];

  const mySpaces = [
    { href: "/learn", title: "Explore lessons", detail: "Browse your personal feed and the full lesson library.", count: `${totalLessons} lessons`, icon: BookOpen, style: "sky" },
    { href: "/paths", title: "Learning paths", detail: "Follow a topic in order and track how far you’ve come.", count: `${totalPaths} topics`, icon: Route, style: "indigo" },
    { href: "/saved", title: "Saved lessons", detail: "Return to ideas you bookmarked while reading.", count: "Your personal shelf", icon: Bookmark, style: "rose" },
    { href: "/activity", title: "My activity", detail: "See completed lessons and pick up where you left off.", count: `${completedLessons} completed · ${progressPercent}%`, icon: Activity, style: "emerald" },
  ];

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-[#101a1a]">
      <nav className="bg-white border-b border-gray-200 dark:bg-[#172625] dark:border-white/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between gap-3 h-16 items-center">
            <Link href="/dashboard" aria-label="StudyLea home" className="flex min-w-0 items-center gap-2 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"><IdealeaBrand /></Link>
            <Link href="/dashboard" aria-label="Back to dashboard" className="inline-flex h-10 shrink-0 items-center gap-2 rounded-xl border border-gray-200 bg-white/70 px-3.5 text-sm font-semibold text-gray-600 shadow-sm transition hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700 dark:border-white/10 dark:bg-white/5 dark:text-slate-300 dark:hover:border-indigo-300/30 dark:hover:bg-indigo-300/10 dark:hover:text-indigo-200">
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span className="hidden sm:inline">Back to Dashboard</span>
            </Link>
          </div>
        </div>
      </nav>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-10">
        <div>
          <h1 className="text-3xl font-bold text-gray-900 dark:text-white">Admin</h1>
          <p className="text-gray-600 mt-1 mb-6 dark:text-slate-300">Manage content, generation, quizzes, and access your learning spaces.</p>

          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            {sections.map((s) => (
              <Link
                key={s.href}
                href={s.href}
                className="group rounded-3xl border border-sky-400 bg-sky-200 p-6 shadow-sm transition hover:-translate-y-1 hover:border-teal-300 hover:shadow-lg dark:border-white/10 dark:bg-slate-800 dark:hover:border-teal-300/30"
              >
                <div className={`mb-4 flex h-12 w-12 items-center justify-center rounded-2xl ${s.color}`}><s.icon className="h-6 w-6" /></div>
                <h2 className="text-lg font-semibold text-gray-900 dark:text-white">{s.title}</h2>
                <p className="text-sm text-gray-600 mt-1 dark:text-slate-300">{s.description}</p>
              </Link>
            ))}
          </div>
        </div>

        <section aria-labelledby="admin-my-spaces-heading">
          <div className="mb-4">
            <h2 id="admin-my-spaces-heading" className="text-xl font-bold text-gray-900 dark:text-white">My Spaces</h2>
            <p className="mt-1 text-base text-gray-700 dark:text-slate-400">Explore lessons, learning paths, saved lessons, and your activity.</p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            {mySpaces.map((area) => {
              const Icon = area.icon;
              const tone =
                area.style === "sky"
                  ? "bg-sky-200 text-sky-800 dark:bg-sky-300/15 dark:text-sky-200"
                  : area.style === "indigo"
                    ? "bg-indigo-200 text-indigo-800 dark:bg-indigo-300/15 dark:text-indigo-200"
                    : area.style === "rose"
                      ? "bg-rose-200 text-rose-800 dark:bg-rose-300/15 dark:text-rose-200"
                      : "bg-emerald-200 text-emerald-800 dark:bg-emerald-300/15 dark:text-emerald-200";
              const surface =
                area.style === "sky"
                  ? "border-sky-400 bg-sky-200"
                  : area.style === "indigo"
                    ? "border-indigo-400 bg-indigo-200"
                    : area.style === "rose"
                      ? "border-rose-400 bg-rose-200"
                      : "border-emerald-400 bg-emerald-200";
              return (
                <Link
                  key={area.href}
                  href={area.href}
                  className={`group flex min-h-40 items-start gap-4 rounded-2xl border ${surface} p-5 shadow-sm transition hover:-translate-y-1 hover:border-teal-400 hover:shadow-lg dark:border-white/10 dark:bg-slate-800 dark:hover:border-teal-300/30 sm:p-6`}
                >
                  <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ${tone}`}>
                    <Icon className="h-6 w-6" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center justify-between gap-2">
                      <span className="text-lg font-extrabold text-gray-900 dark:text-white">{area.title}</span>
                      <ArrowRight className="h-4 w-4 shrink-0 text-gray-700 transition group-hover:translate-x-1 group-hover:text-teal-700 dark:text-slate-500 dark:group-hover:text-teal-300" />
                    </span>
                    <span className="mt-1 block text-base leading-6 text-gray-800 dark:text-slate-300">{area.detail}</span>
                    <span className="mt-3 block text-sm font-bold text-gray-700 dark:text-slate-400">{area.count}</span>
                  </span>
                </Link>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}
