import { notFound, redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import prisma from "@/lib/prisma";
import StudentPracticalsView, {
  type StudentPracticalItem,
} from "@/components/student/StudentPracticalsView";

export const dynamic = "force-dynamic";

export default async function ClassroomPracticalsPage({ params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) redirect("/login");

  const classroom = await prisma.classroom.findUnique({
    where: { id: params.id },
    select: { id: true, name: true, subject: true },
  });
  if (!classroom) notFound();

  const role = session.user.role?.toUpperCase();
  if (role !== "ADMIN" && role !== "TUTOR") {
    const member = await prisma.classroomMember.findFirst({
      where: { classroomId: classroom.id, userId: session.user.id },
      select: { status: true },
    });
    if (!member || member.status !== "ACTIVE") redirect("/dashboard");
  }

  const now = new Date();
  const [rows, flashCardCount] = await Promise.all([
    prisma.classroomCodingPractical.findMany({
      where: {
        classroomId: classroom.id,
        isActive: true,
        practical: { status: "PUBLISHED" },
      },
      include: {
        practical: {
          include: {
            questions: {
              orderBy: { orderIndex: "asc" },
              select: {
                id: true,
                orderIndex: true,
                title: true,
                prompt: true,
                functionSignature: true,
                hints: true,
                examples: true,
                explanation: true,
                starterCode: true,
                solutionCode: true,
              },
            },
          },
        },
      },
      orderBy: { practical: { exerciseNumber: "asc" } },
    }),
    prisma.classroomFlashCard.count({
      where: {
        classroomId: classroom.id,
        isActive: true,
        flashCardDeck: { status: "PUBLISHED" },
        AND: [
          { OR: [{ availableFrom: null }, { availableFrom: { lte: now } }] },
          { OR: [{ availableUntil: null }, { availableUntil: { gte: now } }] },
        ],
      },
    }),
  ]);

  const practicals: StudentPracticalItem[] = rows.map(({ practical }) => ({
    id: practical.id,
    exerciseNumber: practical.exerciseNumber,
    title: practical.title,
    topicFolder: practical.topicFolder,
    summary: practical.summary,
    hasPdf: Boolean(practical.readmePdfBase64),
    solutionsReleased: practical.solutionsReleased,
    questions: practical.questions.map((q) => ({
      id: q.id,
      orderIndex: q.orderIndex,
      title: q.title,
      prompt: q.prompt,
      functionSignature: q.functionSignature,
      hints: q.hints,
      examples: q.examples,
      explanation: q.explanation,
      solutionCode: practical.solutionsReleased ? q.solutionCode : null,
    })),
  }));

  return (
    <StudentPracticalsView
      classroom={{ ...classroom, flashCardsEnabled: flashCardCount > 0 }}
      practicals={practicals}
    />
  );
}
