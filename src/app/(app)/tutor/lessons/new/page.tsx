import { redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import prisma from "@/lib/prisma";
import TutorLessonEditPage from "@/components/tutor/TutorLessonEditPage";

export const dynamic = "force-dynamic";
export const metadata = { title: "New Lesson | Studylea" };

export default async function TutorNewLessonPage() {
  const session = await getServerSession(authOptions);
  if (!session) redirect("/login");
  const role = session.user?.role?.toUpperCase();
  if (role !== "TUTOR" && role !== "ADMIN") redirect("/dashboard");

  const isAdmin = role === "ADMIN";
  const [classrooms, categories] = await Promise.all([
    prisma.classroom.findMany({
      where: isAdmin ? {} : { createdById: session.user.id },
      select: { id: true, name: true, subject: true },
      orderBy: { name: "asc" },
    }),
    prisma.category.findMany({
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
  ]);

  return (
    <TutorLessonEditPage
      mode="create"
      initialLesson={{
        id: "new",
        urlKey: "",
        title: "",
        subject: classrooms[0]?.subject || categories[0]?.name || "",
        summary: "",
        content: "",
        difficulty: "beginner",
        isPublished: false,
        classroomIds: [],
        slides: [],
        panels: [],
      }}
      classrooms={classrooms}
      categories={categories}
    />
  );
}
