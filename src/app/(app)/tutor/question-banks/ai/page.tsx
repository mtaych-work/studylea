import { redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import prisma from "@/lib/prisma";
import AIGenerateBankPage from "@/components/tutor/AIGenerateBankPage";

export default async function TutorQuestionBankAIPage({
  searchParams,
}: {
  searchParams?: Promise<{ bankId?: string }>;
}) {
  const session = await getServerSession(authOptions);
  if (!session) redirect("/login");
  const role = session.user?.role?.toUpperCase();
  if (role !== "TUTOR" && role !== "ADMIN") redirect("/dashboard");

  const resolvedParams = searchParams ? await searchParams : {};
  const initialBankId = typeof resolvedParams?.bankId === "string" ? resolvedParams.bankId : "";
  const isAdmin = role === "ADMIN";

  const [banks, classrooms, lessons] = await Promise.all([
    prisma.questionBank.findMany({
      where: isAdmin ? {} : { createdById: session.user.id },
      select: {
        id: true,
        name: true,
        moduleCode: true,
        questionItems: { select: { topic: true } },
      },
      orderBy: [{ moduleCode: "asc" }, { name: "asc" }],
    }),
    prisma.classroom.findMany({
      where: isAdmin ? {} : { createdById: session.user.id },
      select: { subject: true },
    }),
    prisma.lesson.findMany({
      where: isAdmin ? {} : { createdById: session.user.id },
      select: { id: true, title: true, category: { select: { name: true } } },
      orderBy: { createdAt: "desc" },
    }),
  ]);

  const moduleCodes = Array.from(
    new Set([
      ...classrooms.map((c) => c.subject?.trim()).filter(Boolean),
      ...banks.map((b) => b.moduleCode?.trim()).filter(Boolean),
    ] as string[]),
  ).sort((a, b) => a.localeCompare(b));

  const serializedBanks = banks.map((b) => ({
    id: b.id,
    name: b.name,
    moduleCode: b.moduleCode,
    topics: Array.from(
      new Set(b.questionItems.map((i) => i.topic.trim()).filter(Boolean)),
    ).sort((a, bName) => a.localeCompare(bName)),
  }));

  return (
    <AIGenerateBankPage
      initialBankId={initialBankId}
      banks={serializedBanks}
      moduleCodes={moduleCodes}
      lessons={lessons}
    />
  );
}
