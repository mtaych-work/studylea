import { redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import prisma from "@/lib/prisma";
import TutorLessonManagementPage from "@/components/tutor/TutorLessonManagementPage";

export const dynamic = "force-dynamic";

export default async function TutorLessonsPage() {
  const session = await getServerSession(authOptions);
  if (!session) redirect("/login");
  const role = session.user?.role?.toUpperCase();
  if (role !== "TUTOR" && role !== "ADMIN") redirect("/dashboard");

  const isAdmin = role === "ADMIN";
  const [classrooms, lessons] = await Promise.all([
    prisma.classroom.findMany({
      where: isAdmin ? {} : { createdById: session.user.id },
      select: { id: true, name: true, subject: true },
      orderBy: { createdAt: "desc" },
    }),
    prisma.lesson.findMany({
      where: isAdmin ? {} : { createdById: session.user.id },
      select: { id: true, title: true, category: { select: { name: true } } },
      orderBy: { createdAt: "desc" },
    }),
  ]);

  return (
    <TutorLessonManagementPage
      classrooms={classrooms}
      sourceLessons={lessons.map((l) => ({
        id: l.id,
        title: l.title,
        categoryName: l.category.name,
      }))}
    />
  );
}
