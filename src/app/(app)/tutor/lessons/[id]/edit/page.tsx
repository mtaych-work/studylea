import { notFound, redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import prisma from "@/lib/prisma";
import TutorLessonEditPage from "@/components/tutor/TutorLessonEditPage";
import type { LessonSlideItem } from "@/lib/pptx-export";
import { buildPanelsFromLessonContents } from "@/lib/lesson-panels";

export const dynamic = "force-dynamic";

export default async function TutorLessonEditRoute({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await getServerSession(authOptions);
  if (!session) redirect("/login");
  const role = session.user?.role?.toUpperCase();
  if (role !== "TUTOR" && role !== "ADMIN") redirect("/dashboard");

  const { id } = await params;
  const isAdmin = role === "ADMIN";

  const [lesson, classrooms, categories] = await Promise.all([
    prisma.lesson.findFirst({
      where: isAdmin ? { id } : { id, createdById: session.user.id },
      include: {
        category: { select: { name: true } },
        classrooms: { select: { classroomId: true } },
        contents: { orderBy: { order: "asc" }, select: { type: true, content: true } },
      },
    }),
    prisma.classroom.findMany({
      where: isAdmin ? {} : { createdById: session.user.id },
      select: { id: true, name: true, subject: true },
      orderBy: { createdAt: "desc" },
    }),
    prisma.category.findMany({
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
  ]);

  if (!lesson) notFound();

  const slidesRow = lesson.contents.find((c) => c.type === "slides")?.content;
  let slides: LessonSlideItem[] = [];
  if (slidesRow) {
    try {
      const parsed = JSON.parse(slidesRow);
      if (Array.isArray(parsed)) slides = parsed;
    } catch { /* ignore */ }
  }

  const panels = buildPanelsFromLessonContents(
    lesson.contents.map((c, idx) => ({ id: `panel-${idx}`, type: c.type, content: c.content })),
    lesson.content,
  );

  return (
    <TutorLessonEditPage
      initialLesson={{
        id: lesson.id,
        urlKey: lesson.urlKey,
        title: lesson.title,
        subject: lesson.category.name,
        summary: lesson.summary ?? "",
        content: lesson.content,
        difficulty: lesson.difficulty,
        isPublished: lesson.isPublished,
        coverImageUrl: lesson.coverImageUrl ?? null,
        classroomIds: lesson.classrooms.map((c) => c.classroomId),
        slides,
        panels,
      }}
      classrooms={classrooms}
      categories={categories}
    />
  );
}
