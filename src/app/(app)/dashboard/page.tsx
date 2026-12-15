// Change history
// - 2026-12-15: Added role-specific StudyLea dashboard entry points.

import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "@/lib/auth";
import prisma from "@/lib/prisma";
import Link from "next/link";

export default async function DashboardPage() {
  const session = await getServerSession(authOptions);
  if (!session) redirect("/login");

  if (session.user.role === "TEACHER") {
    const lessons = await prisma.lesson.findMany({
      where: { createdById: session.user.id },
      include: { quizzes: true },
      orderBy: { createdAt: "desc" }
    });
    return (
      <main className="min-h-screen px-6 py-8">
        <div className="mx-auto max-w-5xl">
          <header className="flex items-center justify-between">
            <div><p className="text-sm font-bold text-aqua">TEACHER SPACE</p><h1 className="text-3xl font-black text-navy">Welcome, {session.user.name}</h1></div>
            <Link href="/teacher/lessons" className="rounded-xl bg-navy px-4 py-3 font-black text-white">Create lesson</Link>
          </header>
          <section className="mt-8 grid gap-4 md:grid-cols-3">
            <div className="rounded-2xl bg-white p-5 shadow"><p className="text-sm font-bold text-slate-500">Lessons</p><p className="mt-2 text-4xl font-black">{lessons.length}</p></div>
            <div className="rounded-2xl bg-white p-5 shadow"><p className="text-sm font-bold text-slate-500">Published</p><p className="mt-2 text-4xl font-black">{lessons.filter((lesson) => lesson.isPublished).length}</p></div>
            <div className="rounded-2xl bg-white p-5 shadow"><p className="text-sm font-bold text-slate-500">Quizzes</p><p className="mt-2 text-4xl font-black">{lessons.reduce((count, lesson) => count + lesson.quizzes.length, 0)}</p></div>
          </section>
          <section className="mt-8 rounded-2xl bg-white p-6 shadow">
            <h2 className="text-xl font-black">Recent lessons</h2>
            <div className="mt-4 space-y-3">
              {lessons.map((lesson) => (
                <Link key={lesson.id} href={`/lessons/${lesson.id}`} className="flex items-center justify-between rounded-xl border border-slate-200 p-4">
                  <div><p className="font-black">{lesson.title}</p><p className="text-sm text-slate-500">{lesson.subject} · {lesson.difficulty}</p></div>
                  <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold">{lesson.isPublished ? "Published" : "Draft"}</span>
                </Link>
              ))}
              {!lessons.length && <p className="text-slate-500">Create your first lesson to get started.</p>}
            </div>
          </section>
        </div>
      </main>
    );
  }

  const [lessons, progress] = await Promise.all([
    prisma.lesson.findMany({ where: { isPublished: true }, include: { quizzes: true }, orderBy: { createdAt: "desc" } }),
    prisma.lessonProgress.findMany({ where: { userId: session.user.id }, include: { lesson: true } })
  ]);
  const completed = progress.filter((item) => item.completed).length;

  return (
    <main className="min-h-screen px-6 py-8">
      <div className="mx-auto max-w-5xl">
        <header><p className="text-sm font-bold text-aqua">STUDENT SPACE</p><h1 className="text-3xl font-black text-navy">Welcome, {session.user.name}</h1></header>
        <section className="mt-8 grid gap-4 md:grid-cols-3">
          <div className="rounded-2xl bg-navy p-5 text-white"><p className="text-sm font-bold text-aqua">Available lessons</p><p className="mt-2 text-4xl font-black">{lessons.length}</p></div>
          <div className="rounded-2xl bg-white p-5 shadow"><p className="text-sm font-bold text-slate-500">Completed</p><p className="mt-2 text-4xl font-black">{completed}</p></div>
          <div className="rounded-2xl bg-white p-5 shadow"><p className="text-sm font-bold text-slate-500">Progress</p><p className="mt-2 text-4xl font-black">{lessons.length ? Math.round(completed / lessons.length * 100) : 0}%</p></div>
        </section>
        <section className="mt-8">
          <h2 className="text-xl font-black">Lessons</h2>
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            {lessons.map((lesson) => (
              <Link key={lesson.id} href={`/lessons/${lesson.id}`} className="rounded-2xl bg-white p-5 shadow transition hover:-translate-y-1">
                <p className="text-xs font-black uppercase tracking-widest text-aqua">{lesson.subject}</p>
                <h3 className="mt-2 text-xl font-black">{lesson.title}</h3>
                <p className="mt-2 text-sm text-slate-600">{lesson.summary}</p>
                <p className="mt-4 text-sm font-bold">{lesson.quizzes.length} quiz{lesson.quizzes.length === 1 ? "" : "zes"}</p>
              </Link>
            ))}
            {!lessons.length && <p className="text-slate-500">No published lessons yet.</p>}
          </div>
        </section>
      </div>
    </main>
  );
}
