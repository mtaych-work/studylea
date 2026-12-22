import { redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import prisma from "@/lib/prisma";
import TutorLessonsContentManager, { type TutorManagedLesson } from "@/components/tutor/TutorLessonsContentManager";

export const dynamic = "force-dynamic";

export default async function TutorLessonsManagementPage() {
  const session = await getServerSession(authOptions);
  if (!session) redirect("/login");
  const role = session.user?.role?.toUpperCase();
  if (role !== "TUTOR" && role !== "ADMIN") redirect("/dashboard");

  const isAdmin = role === "ADMIN";
  const [lessons, classrooms, categories] = await Promise.all([
    prisma.lesson.findMany({
      where: isAdmin ? {} : { createdById: session.user.id },
      include: {
        category: { select: { id: true, name: true, color: true } },
        classrooms: { include: { classroom: { select: { id: true, name: true } } } },
      },
      orderBy: { createdAt: "desc" },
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

  const initialLessons: TutorManagedLesson[] = lessons.map((l) => ({
    id: l.id,
    urlKey: l.urlKey,
    title: l.title,
    summary: l.summary ?? "",
    description: l.description ?? "",
    content: l.content,
    difficulty: l.difficulty,
    isPublished: l.isPublished,
    categoryId: l.category.id,
    categoryName: l.category.name,
    categoryColor: l.category.color ?? null,
    coverImageUrl: l.coverImageUrl ?? null,
    classrooms: l.classrooms.map((c) => c.classroom),
    updatedAt: l.updatedAt.toISOString(),
  }));

  return (
    <TutorLessonsContentManager
      initialLessons={initialLessons}
      classrooms={classrooms}
      categories={categories}
    />
  );
}
