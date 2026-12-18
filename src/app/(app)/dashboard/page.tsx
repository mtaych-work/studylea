/*
 * Change history
 * - 2026-12-17: Hidden the dashboard "Your spaces" cards for students because explore lessons, learning paths, saved lessons, activity, and course requests now live inside each module.
 * - 2026-12-13: Lesson links use the lesson urlKey instead of the internal id, so IDs are not shown in the address bar.
 * - 2026-12-17: Role-based spaces; tutors reach Classroom Management from the areas card (no navbar shortcut); restored server component for reliable sign-in.
 * - 2026-12-17: Added a student dashboard "My Modules" section listing active registered modules (classrooms) as clickable cards that open the module detail page; removed the separate student classes shortcut card.
 */
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { redirect } from "next/navigation";
import Link from "next/link";
import prisma from "@/lib/prisma";
import ThemeToggle from "@/components/ThemeToggle";
import IdealeaBrand from "@/components/IdealeaBrand";
import { Activity, ArrowRight, BookOpen, Bookmark, ClipboardList, Route, School, ShieldCheck, Sparkles, User } from "lucide-react";

export default async function DashboardPage() {
  const session = await getServerSession(authOptions);
  if (!session) redirect("/login");

  const isTutor = session.user?.role?.toUpperCase() === "TUTOR";
    const isStudent = session.user?.role?.toUpperCase() === "STUDENT";

  // Load dashboard summary data. For students, also load active module memberships
  // (classrooms) with lesson and published-quiz counts so each module card shows its size.
  const [user, totalLessons, completedLessons, totalPaths, classroomCount, quizCount, questionBankCount, studentModules] = await Promise.all([
    prisma.user.findUnique({
      where: { id: session.user.id },
      include: { progress: { include: { lesson: true }, orderBy: { createdAt: "desc" }, take: 10 } },
    }),
    prisma.lesson.count({ where: { isPublished: true } }),
    prisma.progress.count({ where: { userId: session.user.id, completed: true } }),
    prisma.category.count({ where: { lessons: { some: { isPublished: true } } } }),
    isTutor ? prisma.classroom.count({ where: { createdById: session.user.id } }) : Promise.resolve(0),
    isTutor ? prisma.quiz.count({ where: { createdById: session.user.id } }) : Promise.resolve(0),
    isTutor ? prisma.questionBank.count({ where: { createdById: session.user.id } }) : Promise.resolve(0),
    // Only active memberships are returned, so blocked or removed students do not see that module.
    isStudent
      ? prisma.classroomMember.findMany({
          where: { userId: session.user.id, status: "ACTIVE" },
          include: {
            classroom: {
              include: {
                quizzes: {
                  where: {
                    isActive: true,
                    AND: [
                      { OR: [{ availableFrom: null }, { availableFrom: { lte: new Date() } }] },
                      { OR: [{ availableUntil: null }, { availableUntil: { gte: new Date() } }] },
                    ],
                    quiz: { status: "PUBLISHED" },
                  },
                  select: { id: true },
                },
                _count: {
                  select: {
                    // Classroom.lessons is ClassroomLesson[] (join table); filter by the related Lesson's isPublished.
                    lessons: {
                      where: {
                        lesson: { isPublished: true },
                      },
                    },
                  },
                },
              },
            },
          },
          orderBy: { joinedAt: "desc" },
        })
      : Promise.resolve([]),
  ]);
  const continueItem = user?.progress.find((item) => !item.completed) ?? user?.progress[0] ?? null;
  const studentClassrooms = studentModules.map((membership) => membership.classroom);
  const progressPercent = totalLessons ? Math.round((completedLessons / totalLessons) * 100) : 0;
  const isAdmin = session.user?.role === "ADMIN";

  const areas = [
    { href: "/learn", title: "Explore lessons", detail: "Browse your personal feed and the full lesson library.", count: `${totalLessons} lessons`, icon: BookOpen, style: "sky" },
    { href: "/paths", title: "Learning paths", detail: "Follow a topic in order and track how far you’ve come.", count: `${totalPaths} topics`, icon: Route, style: "indigo" },
    { href: "/saved", title: "Saved lessons", detail: "Return to ideas you bookmarked while reading.", count: "Your personal shelf", icon: Bookmark, style: "rose" },
    { href: "/activity", title: "My activity", detail: "See completed lessons and pick up where you left off.", count: `${completedLessons} completed · ${progressPercent}%`, icon: Activity, style: "emerald" },
    ...(!isAdmin ? [{ href: "/course-request", title: "Suggest a course", detail: "Request a course on a topic you want to learn.", count: "Up to two requests every 24 hours", icon: Sparkles, style: "violet" }] : []),
    ...(isTutor ? [
      { href: "/tutor/classrooms/management", title: "Classroom Management", detail: "Manage your classes and lessons.", count: `${classroomCount} ${classroomCount === 1 ? "class" : "classes"}`, icon: BookOpen, style: "aqua" },
      { href: "/tutor/quizzes", title: "Quiz & Question Management", detail: "Manage question banks by module code, generate questions, and assign quizzes.", count: `${quizCount} ${quizCount === 1 ? "quiz" : "quizzes"} · ${questionBankCount} ${questionBankCount === 1 ? "bank" : "banks"}`, icon: ClipboardList, style: "indigo" },
    ] : []),
  ];

  return (
    <main className="min-h-screen bg-[#f5f7f2] dark:bg-[#101a1a]">
      <nav className="sticky top-0 z-20 border-b border-gray-200 bg-white/85 backdrop-blur-xl dark:border-white/10 dark:bg-[#172625]/90">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
          <Link href="/dashboard" className="flex min-w-0 items-center gap-2" aria-label="Idealea home"><IdealeaBrand /></Link>
          <div className="flex shrink-0 items-center gap-2 sm:gap-4"><ThemeToggle />{isAdmin && <Link href="/admin" aria-label="Admin" className="inline-flex h-10 items-center gap-2 rounded-xl border border-gray-200 bg-white/70 px-3.5 text-sm font-semibold text-teal-700 shadow-sm transition hover:border-teal-300 hover:bg-teal-100 hover:text-teal-800 dark:border-white/10 dark:bg-white/5 dark:text-teal-300 dark:hover:border-teal-300/30 dark:hover:bg-teal-300/10 dark:hover:text-teal-200"><ShieldCheck className="h-4 w-4" aria-hidden="true" /><span className="hidden sm:inline">Admin</span></Link>}<Link href="/profile" aria-label="Profile" className="inline-flex h-10 items-center gap-2 rounded-xl border border-gray-200 bg-white/70 px-3.5 text-sm font-semibold text-gray-600 shadow-sm transition hover:border-teal-300 hover:bg-teal-100 hover:text-teal-700 dark:border-white/10 dark:bg-white/5 dark:text-slate-300 dark:hover:border-teal-300/30 dark:hover:bg-teal-300/10 dark:hover:text-teal-200"><User className="h-4 w-4" aria-hidden="true" /><span className="hidden sm:inline">Profile</span></Link></div>
        </div>
      </nav>

      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-12">
        <section className="relative mb-8 overflow-hidden rounded-[2rem] bg-gradient-to-br from-teal-800 via-emerald-700 to-cyan-800 p-7 text-white shadow-xl dark:from-[#124d47] dark:via-[#176b61] dark:to-[#155477] sm:p-10">
          <div className="absolute -right-10 -top-20 h-64 w-64 rounded-full border-[35px] border-white/10" />
          <div className="relative"><p className="text-sm font-extrabold uppercase tracking-[.18em] text-teal-100">Your learning space</p><h1 className="mt-2 text-3xl font-black tracking-tight sm:text-4xl">What would you like to explore?</h1><p className="mt-2 max-w-xl text-sm text-white/80">Welcome back, {user?.name || "Learner"}. Choose a space and keep good ideas close.</p></div>
        </section>

        {continueItem && <Link href={`/lessons/${continueItem.lesson.urlKey}`} className="mb-8 flex flex-col justify-between gap-4 rounded-2xl border border-teal-400 bg-teal-200 p-5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md dark:border-teal-300/15 dark:bg-slate-800 sm:flex-row sm:items-center sm:p-6">
          <div className="flex items-start gap-3"><span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-200 text-teal-800 dark:bg-teal-300/15 dark:text-teal-200"><Sparkles className="h-5 w-5" /></span><div><p className="text-sm font-extrabold uppercase tracking-wide text-teal-900 dark:text-teal-300">Pick up where you left off</p><h2 className="mt-1 text-lg font-bold text-gray-900 dark:text-white">{continueItem.lesson.title}</h2><p className="mt-1 text-base text-gray-700 dark:text-slate-400">{continueItem.completed ? "Revisit a recent idea" : "Continue your lesson"}</p></div></div>
          <span className="inline-flex items-center justify-center gap-2 rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-bold text-white dark:bg-teal-300 dark:text-slate-950">Continue <ArrowRight className="h-4 w-4" /></span>
        </Link>}

        {isStudent && (
          <section className="mb-8" aria-labelledby="my-modules-heading">
            <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
              <div>
                <h2 id="my-modules-heading" className="text-xl font-bold text-gray-900 dark:text-white">My modules</h2>
                <p className="mt-1 text-base text-gray-700 dark:text-slate-400">Open a module to see its lessons, quizzes, and resources.</p>
              </div>
              {studentClassrooms.length > 0 && (
                <Link href="/classes" className="inline-flex items-center gap-1.5 text-sm font-bold text-teal-700 hover:underline dark:text-teal-300">
                  View all modules <ArrowRight className="h-4 w-4" />
                </Link>
              )}
            </div>
            {studentClassrooms.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-sm text-slate-600 dark:border-white/10 dark:bg-slate-800 dark:text-slate-300">
                You are not registered in any modules yet. Your tutor will add you to a module.
              </p>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2">
                {studentClassrooms.map((classroom) => {
                  const quizCount = classroom.quizzes.length;
                  const lessonCount = classroom._count.lessons;
                  return (
                    <Link
                      key={classroom.id}
                      href={`/classes/${classroom.id}`}
                      className="group flex min-h-40 flex-col justify-between rounded-2xl border border-emerald-400 bg-emerald-200 p-5 shadow-sm transition hover:-translate-y-1 hover:border-teal-400 hover:shadow-lg dark:border-white/10 dark:bg-slate-800 dark:hover:border-teal-300/30 sm:p-6"
                    >
                      <span className="block">
                        <span className="flex items-start justify-between gap-3">
                          <span className="flex min-w-0 items-start gap-3">
                            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-200 text-emerald-800 dark:bg-emerald-300/15 dark:text-emerald-200">
                              <School className="h-5 w-5" />
                            </span>
                            <span className="min-w-0">
                              <span className="block text-xs font-extrabold uppercase tracking-[.12em] text-teal-800 dark:text-aqua">Module Code: {classroom.subject}</span>
                              <span className="mt-0.5 block text-lg font-extrabold text-gray-900 dark:text-white">{classroom.name}</span>
                            </span>
                          </span>
                          <ArrowRight className="h-4 w-4 shrink-0 text-gray-700 transition group-hover:translate-x-1 group-hover:text-teal-700 dark:text-slate-500 dark:group-hover:text-teal-300" />
                        </span>
                        {classroom.description && (
                          <span className="mt-2 block line-clamp-2 text-sm leading-6 text-gray-800 dark:text-slate-300">{classroom.description}</span>
                        )}
                      </span>
                      <span className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm font-bold text-gray-700 dark:text-slate-400">
                        <span>{lessonCount} {lessonCount === 1 ? "lesson" : "lessons"}</span>
                        <span>{quizCount} {quizCount === 1 ? "quiz" : "quizzes"}</span>
                      </span>
                    </Link>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {!isStudent && (
          <>
            <div className="mb-4"><h2 className="text-xl font-bold text-gray-900 dark:text-white">Your spaces</h2><p className="mt-1 text-base text-gray-700 dark:text-slate-400">Choose what you'd like to do.</p></div>
            <div className="grid gap-4 sm:grid-cols-2">
              {areas.map((area) => {
                const Icon = area.icon;
                const tone = area.style === "sky" ? "bg-sky-200 text-sky-800 dark:bg-sky-300/15 dark:text-sky-200" : area.style === "indigo" ? "bg-indigo-200 text-indigo-800 dark:bg-indigo-300/15 dark:text-indigo-200" : area.style === "violet" ? "bg-violet-200 text-violet-800 dark:bg-violet-300/15 dark:text-violet-200" : area.style === "rose" ? "bg-rose-200 text-rose-800 dark:bg-rose-300/15 dark:text-rose-200" : area.style === "aqua" ? "bg-aqua/20 text-teal-800 dark:bg-aqua/15 dark:text-aqua" : "bg-emerald-200 text-emerald-800 dark:bg-emerald-300/15 dark:text-emerald-200";
                const surface = area.style === "sky" ? "border-sky-400 bg-sky-200" : area.style === "indigo" ? "border-indigo-400 bg-indigo-200" : area.style === "violet" ? "border-violet-400 bg-violet-200" : area.style === "rose" ? "border-rose-400 bg-rose-200" : area.style === "aqua" ? "border-aqua/70 bg-aqua/15" : "border-emerald-400 bg-emerald-200";
                return <Link key={area.href} href={area.href} className={`group flex min-h-40 items-start gap-4 rounded-2xl border ${surface} p-5 shadow-sm transition hover:-translate-y-1 hover:border-teal-400 hover:shadow-lg dark:border-white/10 dark:bg-slate-800 dark:hover:border-teal-300/30 sm:p-6`}>
                  <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ${tone}`}><Icon className="h-6 w-6" /></span>
                  <span className="min-w-0 flex-1"><span className="flex items-center justify-between gap-2"><span className="text-lg font-extrabold text-gray-900 dark:text-white">{area.title}</span><ArrowRight className="h-4 w-4 shrink-0 text-gray-700 transition group-hover:translate-x-1 group-hover:text-teal-700 dark:text-slate-500 dark:group-hover:text-teal-300" /></span><span className="mt-1 block text-base leading-6 text-gray-800 dark:text-slate-300">{area.detail}</span><span className="mt-3 block text-sm font-bold text-gray-700 dark:text-slate-400">{area.count}</span></span>
                </Link>;
              })}
            </div>
          </>
        )}
      </div>
    </main>
  );
}

