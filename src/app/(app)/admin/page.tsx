/**
 * Change history:
 * - 2026-12-17: Replaced the Student Management card with Class Management linking to /admin/classes (add classes and manage each class's Student List).
 * - 2026-12-17: Added a Student Management card linking to /admin/students for creating/importing students and assigning them to classrooms.
 * - Changed: replaced the Contribution Blurb card with a single Settings card linking to /admin/settings.
 * - Changed: added a Shared Links card linking to /admin/shared-links.
 */
import Link from "next/link";
import { redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { ArrowLeft, Brain, BookOpen, Bot, ClipboardList, Heart, Palette, Share2, Sparkles, Trash2, Users } from "lucide-react";
import IdealeaBrand from "@/components/IdealeaBrand";

export default async function AdminPage() {
  const session = await getServerSession(authOptions);

  if (!session || session.user.role?.toUpperCase() !== "ADMIN") {
    redirect("/dashboard");
  }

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
      href: "/admin/classes",
      title: "Class Management",
      description: "Create classes and manage each class's Student List: import, add, edit, remove, or re-assign students.",
      icon: Users,
      color: "bg-teal-200 text-teal-800 dark:bg-teal-300/15 dark:text-teal-200",
    },
    {
      href: "/admin/users",
      title: "User Management",
      description: "Create accounts, edit user details, change passwords, and manage roles.",
      icon: Users,
      color: "bg-emerald-200 text-emerald-800 dark:bg-emerald-300/15 dark:text-emerald-200",
    },
    {
      href: "/admin/deletion-logs",
      title: "Deletion Records",
      description: "Review account deletion records and remove selected ones.",
      icon: ClipboardList,
      color: "bg-slate-200 text-slate-800 dark:bg-slate-300/15 dark:text-slate-200",
    },
    {
      href: "/admin/brain-breaks",
      title: "Brain Breaks",
      description: "View, generate, edit, and delete the quick challenges shown to learners after lessons.",
      icon: Brain,
      color: "bg-teal-200 text-teal-800 dark:bg-teal-300/15 dark:text-teal-200",
    },
    {
      href: "/admin/builtin-designs",
      title: "Built-in Designs",
      description: "Generate, regenerate, and delete the card header designs offered in the lesson editor.",
      icon: Palette,
      color: "bg-pink-200 text-pink-800 dark:bg-pink-300/15 dark:text-pink-200",
    },
    {
      href: "/admin/llm-config",
      title: "LLM Configuration",
      description: "Set the provider, endpoint, model, and API key used for content generation.",
      icon: Bot,
      color: "bg-amber-200 text-amber-800 dark:bg-amber-300/15 dark:text-amber-200",
    },
    {
      href: "/admin/settings",
      title: "Settings",
      description: "Configure the login page contribution blurb, and lesson sharing limits and link lifetime.",
      icon: Heart,
      color: "bg-orange-200 text-orange-800 dark:bg-orange-300/15 dark:text-orange-200",
    },
    {
      href: "/admin/shared-links",
      title: "Shared Links",
      description: "See which lessons are shared and by whom, track view counts, and disable or enable links.",
      icon: Share2,
      color: "bg-teal-200 text-teal-800 dark:bg-teal-300/15 dark:text-teal-200",
    },
    {
      href: "/admin/trash",
      title: "Trash",
      description: "Restore rejected draft lessons or delete them permanently. Trashed lessons are purged after a set period.",
      icon: Trash2,
      color: "bg-red-200 text-red-800 dark:bg-red-300/15 dark:text-red-200",
    },
  ];

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-[#101a1a]">
      <nav className="bg-white border-b border-gray-200 dark:bg-[#172625] dark:border-white/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between gap-3 h-16 items-center">
            <Link href="/dashboard" aria-label="Idealea home" className="flex min-w-0 items-center gap-2 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"><IdealeaBrand /></Link>
            <Link href="/dashboard" aria-label="Back to dashboard" className="inline-flex h-10 shrink-0 items-center gap-2 rounded-xl border border-gray-200 bg-white/70 px-3.5 text-sm font-semibold text-gray-600 shadow-sm transition hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700 dark:border-white/10 dark:bg-white/5 dark:text-slate-300 dark:hover:border-indigo-300/30 dark:hover:bg-indigo-300/10 dark:hover:text-indigo-200">
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span className="hidden sm:inline">Back to Dashboard</span>
            </Link>
          </div>
        </div>
      </nav>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <h1 className="text-3xl font-bold text-gray-900 dark:text-white">Admin</h1>
        <p className="text-gray-600 mt-1 mb-8 dark:text-slate-300">Manage the learning library, publishing workflow, and accounts.</p>

        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          {sections.map((s) => (
            <Link
              key={s.href}
              href={s.href}
              className="group rounded-3xl border border-sky-400 bg-sky-200 p-6 shadow-sm transition hover:-translate-y-1 hover:border-teal-300 hover:shadow-lg dark:border-white/10 dark:bg-slate-800 dark:hover:border-teal-300/30"
            >
              <div className={`mb-4 flex h-12 w-12 items-center justify-center rounded-2xl ${s.color}`}><s.icon className="h-6 w-6" /></div>
              <h2 className="text-lg font-semibold text-gray-900 dark:text-white">{s.title}</h2>
              <p className="text-sm text-gray-600 mt-1">{s.description}</p>
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}
