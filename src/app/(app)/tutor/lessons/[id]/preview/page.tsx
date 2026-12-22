import { notFound, redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import prisma from "@/lib/prisma";
import TutorLessonPreviewShell from "@/components/tutor/TutorLessonPreviewShell";

export const dynamic = "force-dynamic";

export default async function TutorLessonPreviewRoute({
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

  const lesson = await prisma.lesson.findFirst({
    where: isAdmin ? { id } : { id, createdById: session.user.id },
    include: {
      category: { select: { name: true, color: true } },
      source: { select: { author: true } },
      contents: {
        orderBy: { order: "asc" },
        select: { id: true, type: true, content: true, order: true },
      },
    },
  });

  if (!lesson) notFound();

  return (
    <TutorLessonPreviewShell
      lesson={{
        id: lesson.id,
        title: lesson.title,
        description: lesson.description,
        category: lesson.category,
        estimatedMinutes: lesson.estimatedMinutes,
        sourceBasis: lesson.sourceBasis,
        coverImageUrl: lesson.coverImageUrl,
        source: lesson.source,
        contents: lesson.contents,
      }}
      backLabel="Back to Lesson Management"
      backHref="/tutor/lessons/management"
      editHref={`/tutor/lessons/${lesson.id}/edit`}
    />
  );
}
