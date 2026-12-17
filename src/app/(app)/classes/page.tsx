// Change history
// - 2026-12-17: Added student class page showing lessons and quizzes assigned to the student's active classrooms.

import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { redirect } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, BookOpen, ClipboardList, School } from "lucide-react";
import prisma from "@/lib/prisma";
import ThemeToggle from "@/components/ThemeToggle";
import ClassroomQuizPlayer, { type ClassroomQuizQuestion } from "@/components/ClassroomQuizPlayer";

function parseQuestions(value: unknown): ClassroomQuizQuestion[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    if (!item || typeof item !== "object") return [];
    const raw = item as Record<string, unknown>;
    if (typeof raw.prompt !== "string" || !Array.isArray(raw.options) || typeof raw.correctAnswer !== "number") return [];
    const options = raw.options.filter((option): option is string => typeof option === "string");
    return [{ prompt: raw.prompt, options, correctAnswer: raw.correctAnswer }];
  });
}

export default async function ClassesPage() {
  const session = await getServerSession(authOptions);
  if (!session) redirect("/login");

  const memberships = await prisma.classroomMember.findMany({
    where: { userId: session.user.id, status: "ACTIVE" },
    include: {
      classroom: {
        include: {
          lessons: {
            include: {
              lesson: {
                select: {
                  id: true,
                  urlKey: true,
                  title: true,
                  summary: true,
                  difficulty: true,
                  category: { select: { name: true } },
                },
              },
            },
            orderBy: { assignedAt: "desc" },
          },
          quizzes: {
            include: { quiz: { select: { id: true, title: true, description: true, questions: true } } },
            orderBy: { assignedAt: "desc" },
          },
        },
      },
    },
    orderBy: { joinedAt: "desc" },
  });

  return (
    <main className="min-h-screen bg-[#f5f7f2] dark:bg-[#101a1a]">
      <header className="sticky top-0 z-20 border-b border-gray-200 bg-white/85 backdrop-blur-xl dark:border-white/10 dark:bg-[#172625]/90">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Link href="/dashboard" className="inline-flex items-center gap-2 text-sm font-semibold text-gray-600 hover:text-teal-700 dark:text-slate-300 dark:hover:text-teal-300">
            <ArrowLeft className="h-4 w-4" /> Dashboard
          </Link>
          <span className="font-bold text-gray-900 dark:text-white">My classes</span>
          <ThemeToggle />
        </div>
      </header>

      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        {memberships.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-600 dark:border-white/10 dark:bg-slate-800 dark:text-slate-300">
            You are not enrolled in any classes yet. Your teacher will add you to a classroom.
          </p>
        ) : (
          <div className="space-y-8">
            {memberships.map(({ classroom }) => (
              <section key={classroom.id} className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm dark:border-white/10 dark:bg-slate-800">
                <div className="mb-5 flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4 dark:border-white/10">
                  <div>
                    <p className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-[.14em] text-teal-700 dark:text-aqua"><School className="h-4 w-4" /> {classroom.subject}{classroom.gradeRange ? ` · ${classroom.gradeRange}` : ""}</p>
                    <h2 className="mt-1 text-2xl font-black text-navy dark:text-white">{classroom.name}</h2>
                    {classroom.description && <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{classroom.description}</p>}
                  </div>
                </div>

                <div className="grid gap-6 lg:grid-cols-2">
                  <div>
                    <h3 className="mb-3 flex items-center gap-2 text-sm font-black uppercase tracking-wide text-slate-600 dark:text-slate-300"><BookOpen className="h-4 w-4" /> Lessons</h3>
                    {classroom.lessons.length === 0 ? (
                      <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-500 dark:bg-white/5 dark:text-slate-400">No lessons assigned yet.</p>
                    ) : (
                      <ul className="space-y-2">
                        {classroom.lessons.map(({ lesson }) => (
                          <li key={lesson.id}>
                            <Link href={`/lessons/${lesson.urlKey}`} className="block rounded-xl border border-slate-200 p-4 transition hover:border-teal-400 hover:bg-teal-50 dark:border-white/10 dark:hover:border-teal-300/30 dark:hover:bg-white/5">
                              <p className="font-bold text-navy dark:text-white">{lesson.title}</p>
                              <p className="mt-0.5 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">{lesson.category.name} · {lesson.difficulty}</p>
                              {lesson.summary && <p className="mt-1 line-clamp-2 text-sm text-slate-600 dark:text-slate-300">{lesson.summary}</p>}
                            </Link>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  <div>
                    <h3 className="mb-3 flex items-center gap-2 text-sm font-black uppercase tracking-wide text-slate-600 dark:text-slate-300"><ClipboardList className="h-4 w-4" /> Quizzes</h3>
                    {classroom.quizzes.length === 0 ? (
                      <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-500 dark:bg-white/5 dark:text-slate-400">No quizzes assigned yet.</p>
                    ) : (
                      <div className="space-y-3">
                        {classroom.quizzes.map(({ quiz }) => (
                          <ClassroomQuizPlayer
                            key={quiz.id}
                            quizId={quiz.id}
                            title={quiz.title}
                            description={quiz.description}
                            questions={parseQuestions(quiz.questions)}
                          />
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </section>
            ))}
          </div>
        )}
      </div>
    </main>
  );
}
