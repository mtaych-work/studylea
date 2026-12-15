// Change history
// - 2026-12-15: Added the shared lesson reader with role-specific quiz controls.

import { getServerSession } from "next-auth";
import { notFound, redirect } from "next/navigation";
import { authOptions } from "@/lib/auth";
import prisma from "@/lib/prisma";
import QuizPanel from "@/components/QuizPanel";
import CreateQuizPanel from "@/components/CreateQuizPanel";

export default async function LessonPage({ params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions);
  if (!session) redirect("/login");

  const lesson = await prisma.lesson.findUnique({
    where: { id: params.id },
    include: { quizzes: true, createdBy: { select: { name: true } } }
  });
  if (!lesson) notFound();
  if (!lesson.isPublished && !(session.user.role === "TEACHER" && lesson.createdById === session.user.id)) notFound();

  return (
    <main className="min-h-screen px-6 py-8">
      <article className="mx-auto max-w-4xl rounded-3xl bg-white p-6 shadow-xl sm:p-10">
        <p className="text-sm font-black uppercase tracking-widest text-aqua">{lesson.subject} · {lesson.difficulty}</p>
        <h1 className="mt-3 text-4xl font-black text-navy">{lesson.title}</h1>
        <p className="mt-3 text-lg text-slate-600">{lesson.summary}</p>
        <p className="mt-2 text-sm text-slate-400">Prepared by {lesson.createdBy.name}</p>
        <div className="mt-8 whitespace-pre-wrap leading-8 text-slate-700">{lesson.content}</div>

        {session.user.role === "STUDENT" && (
          <div className="mt-8">
            {lesson.quizzes.map((quiz) => <QuizPanel key={quiz.id} quiz={quiz} lessonId={lesson.id} />)}
            {!lesson.quizzes.length && <p className="rounded-2xl bg-slate-100 p-5 text-slate-600">No quiz is available for this lesson yet.</p>}
          </div>
        )}

        {session.user.role === "TEACHER" && lesson.createdById === session.user.id && (
          <CreateQuizPanel lessonId={lesson.id} />
        )}
      </article>
    </main>
  );
}
