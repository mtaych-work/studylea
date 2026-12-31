import { notFound, redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import prisma from "@/lib/prisma";
import TutorEditPracticalPage from "@/components/tutor/TutorEditPracticalPage";

export const dynamic = "force-dynamic";

export default async function EditTutorPracticalRoute({ params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions);
  if (!session) redirect("/login");
  const role = session.user?.role?.toUpperCase();
  if (role !== "TUTOR" && role !== "ADMIN") redirect("/dashboard");

  const isAdmin = role === "ADMIN";
  const [practical, classrooms, lessons] = await Promise.all([
    prisma.codingPractical.findUnique({
      where: { id: params.id },
      include: {
        questions: {
          orderBy: { orderIndex: "asc" },
          select: { id: true, orderIndex: true, title: true, functionSignature: true },
        },
        classrooms: { select: { classroomId: true } },
      },
    }),
    prisma.classroom.findMany({
      where: isAdmin ? {} : { createdById: session.user.id },
      select: { id: true, name: true, subject: true },
      orderBy: { createdAt: "desc" },
    }),
    prisma.lesson.findMany({
      where: isAdmin ? {} : { createdById: session.user.id },
      select: { id: true, title: true, isPublished: true },
      orderBy: { title: "asc" },
    }),
  ]);

  if (!practical) notFound();
  if (!isAdmin && practical.createdById !== session.user.id) redirect("/tutor/practicals");

  return (
    <TutorEditPracticalPage
      initial={{
        id: practical.id,
        exerciseNumber: practical.exerciseNumber,
        title: practical.title,
        topicFolder: practical.topicFolder,
        summary: practical.summary ?? "",
        status: practical.status === "PUBLISHED" ? "PUBLISHED" : "DRAFT",
        solutionsReleased: practical.solutionsReleased,
        hasPdf: Boolean(practical.readmePdfBase64),
        classroomIds: practical.classrooms.map((c) => c.classroomId),
        questions: practical.questions,
      }}
      classrooms={classrooms}
      lessons={lessons}
    />
  );
}
