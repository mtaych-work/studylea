import { getServerSession } from "next-auth";
import { notFound, redirect } from "next/navigation";
import { ClipboardList } from "lucide-react";
import { authOptions } from "@/lib/auth";
import prisma from "@/lib/prisma";
import { ModuleShell } from "@/components/ModuleShell";
import ClassroomQuizPlayer from "@/components/ClassroomQuizPlayer";
import StudentCustomQuizManager, {
  type AvailableBankOption,
  type SavedCustomQuizItem,
} from "@/components/StudentCustomQuizManager";
import { parseBankQuestions, resolveQuizQuestionPool } from "@/lib/quiz-serialization";

export const dynamic = "force-dynamic";

export default async function ModuleQuizzesPage({ params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions);
  if (!session) redirect("/login");

  const now = new Date();
  const membership = await prisma.classroomMember.findFirst({
    where: { classroomId: params.id, userId: session.user.id, status: "ACTIVE" },
    include: {
      classroom: {
        include: {
          quizzes: {
            where: {
              isActive: true,
              AND: [
                { OR: [{ availableFrom: null }, { availableFrom: { lte: now } }] },
                { OR: [{ availableUntil: null }, { availableUntil: { gte: now } }] },
              ],
              quiz: { status: "PUBLISHED" },
            },
            include: {
              quiz: {
                select: {
                  id: true,
                  title: true,
                  description: true,
                  questions: true,
                  questionBanks: {
                    include: {
                      questionBank: {
                        select: {
                          id: true,
                          name: true,
                          moduleCode: true,
                          questions: true,
                          questionItems: { orderBy: { sortOrder: "asc" } },
                        },
                      },
                    },
                  },
                  durationMinutes: true,
                  questionCount: true,
                },
              },
            },
            orderBy: { assignedAt: "desc" },
          },
        },
      },
    },
  });

  if (!membership) notFound();
  const { classroom } = membership;

  const [assignedBankLinks, customQuizRows] = await Promise.all([
    prisma.classroomQuestionBank.findMany({
      where: { classroomId: classroom.id, isActive: true },
      orderBy: { assignedAt: "desc" },
      select: {
        questionBank: {
          select: {
            id: true,
            name: true,
            moduleCode: true,
            questions: true,
            questionItems: { orderBy: { sortOrder: "asc" } },
          },
        },
      },
    }),
    prisma.studentCustomQuiz.findMany({
      where: { userId: session.user.id, classroomId: classroom.id },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        questionBankId: true,
        title: true,
        topics: true,
        questionCount: true,
        durationMinutes: true,
        questions: true,
      },
    }),
  ]);

  // Combine explicitly assigned active question banks + banks linked to published classroom quizzes.
  const bankMap = new Map<string, AvailableBankOption>();
  const bankNameMap = new Map<string, string>();
  const allRawBanks = [
    ...assignedBankLinks.map((link) => link.questionBank),
    ...classroom.quizzes.flatMap(({ quiz }) => quiz.questionBanks.map((link) => link.questionBank)),
  ];

  for (const bank of allRawBanks) {
    bankNameMap.set(bank.id, `[${bank.moduleCode}] ${bank.name}`);
    if (bankMap.has(bank.id)) continue;
    const activeQuestions = parseBankQuestions(bank).filter((q) => q.isActive !== false);
    if (activeQuestions.length === 0) continue;

    const topicCounts = new Map<string, number>();
    for (const q of activeQuestions) {
      const topic = q.topic.trim() || "General";
      topicCounts.set(topic, (topicCounts.get(topic) ?? 0) + 1);
    }

    bankMap.set(bank.id, {
      id: bank.id,
      name: bank.name,
      moduleCode: bank.moduleCode,
      activeCount: activeQuestions.length,
      topics: Array.from(topicCounts.entries())
        .map(([name, count]) => ({ name, count }))
        .sort((a, b) => a.name.localeCompare(b.name)),
    });
  }

  const availableBanks = Array.from(bankMap.values());

  const savedCustomQuizzes: SavedCustomQuizItem[] = customQuizRows.map((row) => ({
    id: row.id,
    questionBankId: row.questionBankId,
    bankName: row.questionBankId ? bankNameMap.get(row.questionBankId) : undefined,
    title: row.title,
    topics: Array.isArray(row.topics) ? (row.topics as string[]) : [],
    questionCount: row.questionCount,
    durationMinutes: row.durationMinutes,
    poolSize: Array.isArray(row.questions) ? row.questions.length : row.questionCount,
  }));

  const flashCardCount = await prisma.classroomFlashCard.count({
    where: {
      classroomId: classroom.id,
      isActive: true,
      flashCardDeck: { status: "PUBLISHED" },
      AND: [
        { OR: [{ availableFrom: null }, { availableFrom: { lte: now } }] },
        { OR: [{ availableUntil: null }, { availableUntil: { gte: now } }] },
      ],
    },
  });

  return (
    <ModuleShell classroom={{ ...classroom, flashCardsEnabled: flashCardCount > 0 }} active="quizzes">
      <section className="mb-6 rounded-3xl border border-teal-400 bg-gradient-to-br from-teal-800 via-emerald-700 to-cyan-800 p-6 text-white shadow-sm sm:p-8">
        <p className="inline-flex items-center gap-2 text-xs font-extrabold uppercase tracking-[.14em] text-teal-100">
          <ClipboardList className="h-4 w-4" /> Module quizzes
        </p>
        <h1 className="mt-1 text-3xl font-black tracking-tight text-white">Quizzes</h1>
        <p className="mt-1 text-sm text-white/85">
          Start any available quiz assigned to this classroom, or configure and run your own quiz from available question banks.
        </p>
      </section>

      <div className="space-y-8">
        <section aria-labelledby="assigned-quizzes-heading" className="space-y-4">
          <h2 id="assigned-quizzes-heading" className="flex items-center gap-2 text-xl font-black text-navy dark:text-white">
            <ClipboardList className="h-5 w-5" /> Available Quizzes ({classroom.quizzes.length})
          </h2>
          {classroom.quizzes.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-sm text-slate-600 dark:border-white/10 dark:bg-slate-800 dark:text-slate-300">
              No quizzes are currently available for this classroom.
            </p>
          ) : (
            <div className="space-y-3">
              {classroom.quizzes.map(({ quiz }) => (
                <ClassroomQuizPlayer
                  key={quiz.id}
                  quizId={quiz.id}
                  title={quiz.title}
                  description={quiz.description}
                  questions={resolveQuizQuestionPool(quiz)}
                  durationMinutes={quiz.durationMinutes}
                  questionCount={quiz.questionCount}
                  startHref={`/classes/${classroom.id}/quizzes/${quiz.id}`}
                />
              ))}
            </div>
          )}
        </section>

        <StudentCustomQuizManager
          classroomId={classroom.id}
          availableBanks={availableBanks}
          initialQuizzes={savedCustomQuizzes}
        />
      </div>
    </ModuleShell>
  );
}
