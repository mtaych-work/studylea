// Change history
// - 2026-12-23: Passed tutor-configured cards-per-run and run time-limit settings into the flash card edit form.
import { notFound, redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import prisma from "@/lib/prisma";
import { parseBankQuestions } from "@/lib/quiz-serialization";
import TutorFlashCardEditPage from "@/components/tutor/TutorFlashCardEditPage";

export default async function TutorFlashCardEditRoute({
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

  const [deck, banks, classrooms] = await Promise.all([
    prisma.flashCardDeck.findFirst({
      where: isAdmin ? { id } : { id, createdById: session.user.id },
      include: {
        questionBanks: { select: { questionBankId: true } },
        classrooms: {
          select: {
            classroomId: true,
            isActive: true,
            availableFrom: true,
            availableUntil: true,
          },
        },
      },
    }),
    prisma.questionBank.findMany({
      where: isAdmin ? {} : { createdById: session.user.id },
      select: {
        id: true,
        name: true,
        moduleCode: true,
        status: true,
        questions: true,
        questionItems: { orderBy: { sortOrder: "asc" } },
      },
      orderBy: [{ moduleCode: "asc" }, { name: "asc" }],
    }),
    prisma.classroom.findMany({
      where: isAdmin ? {} : { createdById: session.user.id },
      select: { id: true, name: true, subject: true },
      orderBy: { createdAt: "desc" },
    }),
  ]);

  if (!deck) notFound();

  const assignmentsMap: Record<string, { isActive: boolean; availableFrom: string; availableUntil: string }> = {};
  for (const a of deck.classrooms) {
    assignmentsMap[a.classroomId] = {
      isActive: a.isActive,
      availableFrom: a.availableFrom ? a.availableFrom.toISOString() : "",
      availableUntil: a.availableUntil ? a.availableUntil.toISOString() : "",
    };
  }

  const topics = Array.isArray(deck.topics)
    ? deck.topics.filter((t): t is string => typeof t === "string")
    : [];

  return (
    <TutorFlashCardEditPage
      initialDeck={{
        id: deck.id,
        title: deck.title,
        description: deck.description ?? "",
        status: deck.status === "DRAFT" ? "DRAFT" : "PUBLISHED",
        topics,
        timeLimitMinutes: deck.timeLimitMinutes,
        questionBankIds: deck.questionBanks.map((b) => b.questionBankId),
        classroomAssignments: assignmentsMap,
      }}
      banks={banks.map((b) => ({
        id: b.id,
        name: b.name,
        moduleCode: b.moduleCode,
        status: b.status === "DRAFT" ? "DRAFT" : "PUBLISHED",
        questions: parseBankQuestions(b),
      }))}
      classrooms={classrooms}
    />
  );
}
