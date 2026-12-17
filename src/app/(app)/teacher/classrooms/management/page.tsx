// Change history
// - 2026-12-17: Rebuilt classroom management as a tabbed console for classrooms, lessons, and quizzes.

"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, BookOpen, ClipboardList, Users } from "lucide-react";
import ClassroomsTab from "@/components/teacher/ClassroomsTab";
import LessonsTab from "@/components/teacher/LessonsTab";
import QuizzesTab from "@/components/teacher/QuizzesTab";
import ThemeToggle from "@/components/ThemeToggle";

type Tab = "classrooms" | "lessons" | "quizzes";

export default function ClassroomManagementPage() {
  const [tab, setTab] = useState<Tab>("classrooms");

  const tabs: { id: Tab; label: string; icon: typeof Users }[] = [
    { id: "classrooms", label: "Classrooms & Students", icon: Users },
    { id: "lessons", label: "Lessons", icon: BookOpen },
    { id: "quizzes", label: "Quizzes", icon: ClipboardList },
  ];

  return (
    <main className="min-h-screen bg-[#f5f7f2] dark:bg-[#101a1a]">
      <header className="sticky top-0 z-20 border-b border-gray-200 bg-white/85 backdrop-blur-xl dark:border-white/10 dark:bg-[#172625]/90">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
          <Link href="/dashboard" className="inline-flex items-center gap-2 text-sm font-semibold text-gray-600 hover:text-teal-700 dark:text-slate-300 dark:hover:text-teal-300">
            <ArrowLeft className="h-4 w-4" /> Dashboard
          </Link>
          <span className="font-bold text-gray-900 dark:text-white">Classroom Management</span>
          <ThemeToggle />
        </div>
      </header>

      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        <section className="mb-6 rounded-3xl border border-teal-400 bg-gradient-to-br from-teal-100 via-white to-cyan-100 p-6 dark:border-teal-300/15 dark:from-[#153d37] dark:via-slate-800 dark:to-[#153444]">
          <p className="text-sm font-extrabold uppercase tracking-[.16em] text-teal-900 dark:text-teal-300">Teacher space</p>
          <h1 className="mt-1 text-3xl font-black tracking-tight text-gray-900 dark:text-white">Manage your classes</h1>
          <p className="mt-2 max-w-2xl text-sm text-gray-700 dark:text-slate-300">Create classrooms, manage students, and assign lessons and quizzes to the classes that should see them.</p>
        </section>

        <div className="mb-6 flex flex-wrap gap-2" role="tablist" aria-label="Classroom management sections">
          {tabs.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              onClick={() => setTab(id)}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold transition ${tab === id ? "bg-navy text-white shadow-sm dark:bg-teal-300 dark:text-slate-950" : "border border-slate-200 bg-white text-slate-700 hover:border-teal-300 hover:bg-teal-50 dark:border-white/10 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-white/5"}`}
            >
              <Icon className="h-4 w-4" /> {label}
            </button>
          ))}
        </div>

        {tab === "classrooms" && <ClassroomsTab />}
        {tab === "lessons" && <LessonsTab />}
        {tab === "quizzes" && <QuizzesTab />}
      </div>
    </main>
  );
}
