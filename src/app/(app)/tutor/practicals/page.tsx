import { redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import prisma from "@/lib/prisma";
import TutorPracticalsManager, {
  type TutorPracticalItem,
} from "@/components/tutor/TutorPracticalsManager";

export const dynamic = "force-dynamic";

export default async function TutorPracticalsPage() {
  const session = await getServerSession(authOptions);
  if (!session) redirect("/login");
  const role = session.user?.role?.toUpperCase();
  if (role !== "TUTOR" && role !== "ADMIN") redirect("/dashboard");

  const isAdmin = role === "ADMIN";
  const [practicals, classrooms, lessons] = await Promise.all([
    prisma.codingPractical.findMany({
      where: isAdmin ? {} : { createdById: session.user.id },
      include: {
        questions: {
          orderBy: { orderIndex: "asc" },
          select: { id: true, orderIndex: true, title: true, functionSignature: true },
        },
        classrooms: {
          include: { classroom: { select: { id: true, name: true, subject: true } } },
        },
      },
      orderBy: [{ exerciseNumber: "asc" }, { createdAt: "desc" }],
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

  const initialPracticals: TutorPracticalItem[] = practicals.map((p) => ({
    id: p.id,
    exerciseNumber: p.exerciseNumber,
    title: p.title,
    topicFolder: p.topicFolder,
    summary: p.summary,
    status: p.status,
    solutionsReleased: p.solutionsReleased,
    hasPdf: Boolean(p.readmePdfBase64),
    questionCount: p.questions.length,
    questions: p.questions,
    classrooms: p.classrooms.map((c) => ({
      id: c.classroom.id,
      name: c.classroom.name,
      subject: c.classroom.subject,
    })),
    updatedAt: p.updatedAt.toISOString(),
  }));

  return (
    <TutorPracticalsManager
      initialPracticals={initialPracticals}
      classrooms={classrooms}
      lessons={lessons}
    />
  );
}
