/*
 * Change history
 * - 2026-12-23: Scoped dashboard lesson counts, continue card, and progress totals to the signed-in role's visible lessons.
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
import { visibleLessonsWhereForSession } from "@/lib/tutor-classrooms";
import { Activity, ArrowRight, BarChart3, BookOpen, Bookmark, Bot, ClipboardList, Code2, Heart, HelpCircle, Layers, Palette, Route, School, Share2, Sparkles, Trash2, Trophy, User, Users } from "lucide-react";

export default async function DashboardPage() {
  const session = await getServerSession(authOptions);
  if (!session) redirect("/login");

  const role = session.user?.role?.toUpperCase();
  const isTutor = role === "TUTOR";
  const isStudent = role === "STUDENT";
  const isAdmin = role === "ADMIN";
  const lessonWhere = visibleLessonsWhereForSession(session);

  // Load dashboard summary data. For students, also load active module memberships
  // (classrooms) with lesson and published-quiz counts so each module card shows its size.
  const [user, totalLessons, completedLessons, totalPaths, classroomCount, tutorLessonCount, quizCount, questionBankCount, studentModules] = await Promise.all([
    prisma.user.findUnique({
      where: { id: session.user.id },
      include: { progress: { where: { lesson: lessonWhere }, include: { lesson: true }, orderBy: { createdAt: "desc" }, take: 10 } },
    }),
    prisma.lesson.count({ where: lessonWhere }),
    prisma.progress.count({ where: { userId: session.user.id, completed: true, lesson: lessonWhere } }),
    prisma.category.count({ where: { lessons: { some: lessonWhere } } }),
    isTutor ? prisma.classroom.count({ where: { createdById: session.user.id } }) : Promise.resolve(0),
    isTutor ? prisma.lesson.count({ where: { createdById: session.user.id } }) : Promise.resolve(0),
    isTutor ? prisma.quiz.count({ where: { createdById: session.user.id } }) : Promise.resolve(0),
    isTutor ? prisma.questionBank.count({ where: { createdById: session.user.id } }) : Promise.resolve(0),
    // Only active memberships are returned, so blocked or removed students do not see that module.
    isStudent
      ? prisma.classroomMember.findMany({
          where: { userId: session.user.id, status: "ACTIVE" },
          include: {
            classroom: {
              include: {
                flashCards: {
                  where: {
                    isActive: true,
                    AND: [
                      { OR: [{ availableFrom: null }, { availableFrom: { lte: new Date() } }] },
                      { OR: [{ availableUntil: null }, { availableUntil: { gte: new Date() } }] },
                    ],
                    flashCardDeck: { status: "PUBLISHED" },
                  },
                  select: { id: true },
                },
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
                codingPracticals: {
                  where: {
                    isActive: true,
                    practical: { status: "PUBLISHED" },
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

  const studentTotalQuizzes = studentClassrooms.reduce((sum, c) => sum + c.quizzes.length, 0);
  const flashCardClassrooms = studentClassrooms.filter((c) => c.flashCards.length > 0);
  const studentQuizSpaces = [
    {
      href: studentClassrooms.length === 1 ? `/classes/${studentClassrooms[0].id}/quizzes` : "/classes",
      title: "Quizzes",
      detail: "Start tutor-assigned quizzes or configure and run your own custom quiz.",
      count: `${studentTotalQuizzes} ${studentTotalQuizzes === 1 ? "quiz" : "quizzes"} available`,
      icon: ClipboardList,
      style: "indigo",
    },
    ...(flashCardClassrooms.length > 0
      ? [
          {
            href: flashCardClassrooms.length === 1 ? `/classes/${flashCardClassrooms[0].id}/flashcards` : "/flashcards",
            title: "Flash Cards",
            detail: "Practice with flip cards drawn from your enabled classroom question banks.",
            count: `${flashCardClassrooms.length} ${flashCardClassrooms.length === 1 ? "classroom" : "classrooms"} enabled`,
            icon: Layers,
            style: "sky",
          },
        ]
      : []),
  ];

  const mySpaces = [
    { href: "/learn", title: "Explore lessons", detail: "Browse your personal feed and the full lesson library.", count: `${totalLessons} lessons`, icon: BookOpen, style: "sky" },
    { href: "/paths", title: "Learning paths", detail: "Follow a topic in order and track how far you’ve come.", count: `${totalPaths} topics`, icon: Route, style: "indigo" },
    { href: "/saved", title: "Saved lessons", detail: "Return to lessons you bookmarked while reading.", count: "Your personal shelf", icon: Bookmark, style: "rose" },
    { href: "/activity", title: "My activity", detail: "See completed lessons and pick up where you left off.", count: `${completedLessons} completed · ${progressPercent}%`, icon: Activity, style: "emerald" },
  ];

  const adminSpaces = isAdmin
    ? [
        { href: "/admin/settings", title: "Settings", detail: "Configure the login page contribution blurb, lesson sharing limits, and landing page URL.", count: "Platform settings", icon: Heart, style: "indigo" },
        { href: "/admin/llm-config", title: "LLM Configuration", detail: "Set the provider, endpoint, model, and API key used for content generation.", count: "AI providers", icon: Bot, style: "violet" },
        { href: "/admin/users", title: "User Management", detail: "Create accounts, edit user details, change passwords, and manage roles.", count: "Accounts & roles", icon: Users, style: "emerald" },
        { href: "/admin/classes", title: "Class Management", detail: "Create classes and manage each class's Student List: import, add, edit, remove, or re-assign students.", count: "Classes & students", icon: Users, style: "aqua" },
        { href: "/admin/shared-links", title: "Shared Links", detail: "See which lessons are shared and by whom, track view counts, and disable or enable links.", count: "Public share links", icon: Share2, style: "teal" },
        { href: "/admin/deletion-logs", title: "Deletion Records", detail: "Review account deletion records and remove selected ones.", count: "Audit records", icon: ClipboardList, style: "sky" },
      ]
    : isTutor
      ? [
          { href: "/tutor/classrooms/management", title: "Classroom Management", detail: "Manage your classrooms and student lists.", count: `${classroomCount} ${classroomCount === 1 ? "class" : "classes"}`, icon: School, style: "aqua" },
          { href: "/tutor/lessons/management", title: "Lesson Management", detail: "Manage published and draft lessons, categories, and classroom assignments.", count: `${tutorLessonCount} ${tutorLessonCount === 1 ? "lesson" : "lessons"}`, icon: BookOpen, style: "emerald" },
          { href: "/tutor/quizzes", title: "Question Banks, Quizzes and FlashCards", detail: "Manage question banks by module code, generate questions, and assign quizzes and flash cards.", count: `${quizCount} ${quizCount === 1 ? "quiz" : "quizzes"} · ${questionBankCount} ${questionBankCount === 1 ? "bank" : "banks"}`, icon: ClipboardList, style: "indigo" },
          { href: "/tutor/practicals", title: "Coding Practicals", detail: "Generate JavaScript coding exercises via AI or upload ZIP packs, control solution release, and export Exercises/Solutions.", count: "Practical sets", icon: Code2, style: "teal" },
          { href: "/tutor/progress", title: "Progress Reports", detail: "View consolidated progress per classroom and drill down into individual student reports.", count: `${classroomCount} ${classroomCount === 1 ? "classroom" : "classrooms"}`, icon: BarChart3, style: "sky" },
          { href: "/tutor/settings", title: "Leaderboard and Coin Rules", detail: "Configure coin rewards for flash cards and DIY quizzes, and view/manage classroom leaderboards and groups.", count: "Coins & Top 5", icon: Trophy, style: "emerald" },
          { href: "/tutor/llm-config", title: "LLM Configuration", detail: "Configure your private AI providers and choose between My Models and shared System Models.", count: "Private & shared LLMs", icon: Bot, style: "violet" },
          { href: "/tutor/trash", title: "Trash Bin", detail: "Restore deleted lessons, quizzes, flash card decks, and question banks, or confirm permanent deletion.", count: "Deleted items", icon: Trash2, style: "rose" },
        ]
      : [];

  function renderAreaCard(area: (typeof mySpaces)[number]) {
    const Icon = area.icon;
    const tone = area.style === "sky" ? "bg-sky-200 text-sky-800 dark:bg-sky-300/15 dark:text-sky-200" : area.style === "indigo" ? "bg-indigo-200 text-indigo-800 dark:bg-indigo-300/15 dark:text-indigo-200" : area.style === "violet" ? "bg-violet-200 text-violet-800 dark:bg-violet-300/15 dark:text-violet-200" : area.style === "rose" ? "bg-rose-200 text-rose-800 dark:bg-rose-300/15 dark:text-rose-200" : area.style === "aqua" ? "bg-aqua/20 text-teal-800 dark:bg-aqua/15 dark:text-aqua" : "bg-emerald-200 text-emerald-800 dark:bg-emerald-300/15 dark:text-emerald-200";
    const surface = area.style === "sky" ? "border-sky-400 bg-sky-200" : area.style === "indigo" ? "border-indigo-400 bg-indigo-200" : area.style === "violet" ? "border-violet-400 bg-violet-200" : area.style === "rose" ? "border-rose-400 bg-rose-200" : area.style === "aqua" ? "border-aqua/70 bg-aqua/15" : "border-emerald-400 bg-emerald-200";
    return (
      <Link key={area.href} href={area.href} className={`group flex min-h-40 items-start gap-4 rounded-2xl border ${surface} p-5 shadow-sm transition hover:-translate-y-1 hover:border-teal-400 hover:shadow-lg dark:border-white/10 dark:bg-slate-800 dark:hover:border-teal-300/30 sm:p-6`}>
        <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ${tone}`}><Icon className="h-6 w-6" /></span>
        <span className="min-w-0 flex-1"><span className="flex items-center justify-between gap-2"><span className="text-lg font-extrabold text-gray-900 dark:text-white">{area.title}</span><ArrowRight className="h-4 w-4 shrink-0 text-gray-700 transition group-hover:translate-x-1 group-hover:text-teal-700 dark:text-slate-500 dark:group-hover:text-teal-300" /></span><span className="mt-1 block text-base leading-6 text-gray-800 dark:text-slate-300">{area.detail}</span><span className="mt-3 block text-sm font-bold text-gray-700 dark:text-slate-400">{area.count}</span></span>
      </Link>
    );
  }

  return (
    <main className="min-h-screen bg-[#f5f7f2] dark:bg-[#101a1a]">
      <nav className="sticky top-0 z-20 border-b border-gray-200 bg-white/85 backdrop-blur-xl dark:border-white/10 dark:bg-[#172625]/90">
        <div className="mx-auto flex h-[64px] max-w-7xl items-center justify-between gap-[8px] px-[12px] sm:gap-[12px] sm:px-[24px] lg:px-[32px]">
          <Link href="/dashboard" className="flex min-w-0 items-center gap-[8px]" aria-label="StudyLea home"><IdealeaBrand /></Link>
          <div className="flex shrink-0 items-center gap-[6px] sm:gap-[10px]"><Link href="/guide" aria-label="User Guide" className="inline-flex h-[40px] items-center justify-center gap-[8px] rounded-xl border border-gray-200 bg-white/70 px-[10px] text-[14px] font-semibold text-gray-600 shadow-sm transition hover:border-teal-300 hover:bg-teal-100 hover:text-teal-700 dark:border-white/10 dark:bg-white/5 dark:text-slate-300 dark:hover:border-teal-300/30 dark:hover:bg-teal-300/10 dark:hover:text-teal-200 sm:px-[14px]"><HelpCircle className="h-[18px] w-[18px]" aria-hidden="true" /><span className="hidden sm:inline">Guide</span></Link><ThemeToggle /><Link href="/profile" aria-label="Profile" className="inline-flex h-[40px] items-center justify-center gap-[8px] rounded-xl border border-gray-200 bg-white/70 px-[10px] text-[14px] font-semibold text-gray-600 shadow-sm transition hover:border-teal-300 hover:bg-teal-100 hover:text-teal-700 dark:border-white/10 dark:bg-white/5 dark:text-slate-300 dark:hover:border-teal-300/30 dark:hover:bg-teal-300/10 dark:hover:text-teal-200 sm:px-[14px]"><User className="h-[18px] w-[18px]" aria-hidden="true" /><span className="hidden sm:inline">Profile</span></Link></div>
        </div>
      </nav>

      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-12">
        <section className="relative mb-8 overflow-hidden rounded-[2rem] bg-gradient-to-br from-teal-800 via-emerald-700 to-cyan-800 p-7 text-white shadow-xl dark:from-[#124d47] dark:via-[#176b61] dark:to-[#155477] sm:p-10">
          <div className="relative"><p className="text-sm font-extrabold uppercase tracking-[.18em] text-teal-100">Your learning space</p><h1 className="mt-2 text-2xl font-black tracking-tight sm:text-4xl">What would you like to explore?</h1><p className="mt-2 max-w-xl text-sm text-white/80">Welcome back, {user?.name || "Learner"}.</p></div>
        </section>

        {!isStudent && continueItem && <Link href={`/lessons/${continueItem.lesson.urlKey}`} className="mb-8 flex flex-col justify-between gap-4 rounded-2xl border border-teal-400 bg-teal-200 p-5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md dark:border-teal-300/15 dark:bg-slate-800 sm:flex-row sm:items-center sm:p-6">
          <div className="flex items-start gap-3"><span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-200 text-teal-800 dark:bg-teal-300/15 dark:text-teal-200"><Sparkles className="h-5 w-5" /></span><div><p className="text-sm font-extrabold uppercase tracking-wide text-teal-900 dark:text-teal-300">Pick up where you left off</p><h2 className="mt-1 text-lg font-bold text-gray-900 dark:text-white">{continueItem.lesson.title}</h2><p className="mt-1 text-base text-gray-700 dark:text-slate-400">{continueItem.completed ? "Revisit a recent lesson" : "Continue your lesson"}</p></div></div>
          <span className="inline-flex items-center justify-center gap-2 rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-bold text-white dark:bg-teal-300 dark:text-slate-950">Continue <ArrowRight className="h-4 w-4" /></span>
        </Link>}

        {isStudent && (
          <div className="space-y-10">
            <section aria-labelledby="my-classrooms-heading">
              <div className="mb-4">
                <h2 id="my-classrooms-heading" className="text-xl font-bold text-gray-900 dark:text-white">My Classrooms</h2>
                <p className="mt-1 text-base text-gray-700 dark:text-slate-400">Select a classroom to access its lessons, quizzes, flash cards, and practicals.</p>
              </div>
              {studentClassrooms.length === 0 ? (
                <p className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-sm text-slate-600 dark:border-white/10 dark:bg-slate-800 dark:text-slate-300">
                  You have not been assigned to any classrooms yet. Please contact your tutor or administrator.
                </p>
              ) : (
                <div className="grid gap-4 sm:grid-cols-2">
                  {studentClassrooms.map((cls) => {
                    const lessonCount = cls._count?.lessons ?? 0;
                    const quizCount = cls.quizzes.length;
                    return (
                      <Link
                        key={cls.id}
                        href={`/classes/${cls.id}`}
                        className="group flex min-h-36 items-start gap-4 rounded-2xl border border-teal-400 bg-gradient-to-br from-teal-100 via-white to-cyan-100 p-5 shadow-sm transition hover:-translate-y-1 hover:border-teal-500 hover:shadow-lg dark:border-teal-300/20 dark:from-[#153d37] dark:via-slate-800 dark:to-[#153444] sm:p-6"
                      >
                        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-teal-200 text-teal-800 dark:bg-teal-300/15 dark:text-teal-200">
                          <School className="h-6 w-6" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="flex items-center justify-between gap-2">
                            <span className="truncate text-lg font-extrabold text-gray-900 dark:text-white">{cls.name}</span>
                            <ArrowRight className="h-4 w-4 shrink-0 text-gray-700 transition group-hover:translate-x-1 group-hover:text-teal-700 dark:text-slate-400 dark:group-hover:text-teal-300" />
                          </span>
                          {cls.subject.trim() && (
                            <span className="mt-0.5 block text-xs font-extrabold uppercase tracking-wider text-teal-800 dark:text-teal-300">
                              {cls.subject}
                            </span>
                          )}
                          {cls.description && (
                            <span className="mt-1 block line-clamp-2 text-sm text-gray-700 dark:text-slate-300">
                              {cls.description}
                            </span>
                          )}
                          <span className="mt-3 flex flex-wrap items-center gap-2 text-[11px] font-bold">
                            <span className="rounded-full bg-sky-200 px-2.5 py-0.5 text-sky-900 dark:bg-sky-400/20 dark:text-sky-200">
                              {lessonCount} {lessonCount === 1 ? "lesson" : "lessons"}
                            </span>
                            <span className="rounded-full bg-sky-200 px-2.5 py-0.5 text-sky-900 dark:bg-sky-400/20 dark:text-sky-200">
                              {quizCount} {quizCount === 1 ? "quiz" : "quizzes"}
                            </span>
                            {cls.flashCards.length > 0 && (
                              <span className="rounded-full bg-sky-200 px-2.5 py-0.5 text-sky-900 dark:bg-sky-400/20 dark:text-sky-200">
                                {cls.flashCards.length} flash {cls.flashCards.length === 1 ? "card" : "cards"}
                              </span>
                            )}
                            {cls.codingPracticals.length > 0 && (
                              <span className="rounded-full bg-sky-200 px-2.5 py-0.5 text-sky-900 dark:bg-sky-400/20 dark:text-sky-200">
                                {cls.codingPracticals.length} {cls.codingPracticals.length === 1 ? "practical" : "practicals"}
                              </span>
                            )}
                          </span>
                        </span>
                      </Link>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        )}

        {!isStudent && (
          <div className="space-y-10">
            {adminSpaces.length > 0 && (
              <section aria-labelledby="admin-spaces-heading">
                <div className="mb-4">
                  <h2 id="admin-spaces-heading" className="text-xl font-bold text-gray-900 dark:text-white">Admin Spaces</h2>
                  <p className="mt-1 text-base text-gray-700 dark:text-slate-400">
                    {isAdmin ? "Manage classes, users, platform settings, and administration." : "Manage your classrooms, lessons, and quizzes."}
                  </p>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  {adminSpaces.map(renderAreaCard)}
                </div>
              </section>
            )}

            {!isAdmin && (
              <section aria-labelledby="my-spaces-heading">
                <div className="mb-4">
                  <h2 id="my-spaces-heading" className="text-xl font-bold text-gray-900 dark:text-white">My Spaces</h2>
                  <p className="mt-1 text-base text-gray-700 dark:text-slate-400">Explore lessons, learning paths, and your activity.</p>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  {mySpaces.map(renderAreaCard)}
                </div>
              </section>
            )}
          </div>
        )}
      </div>
    </main>
  );
}

