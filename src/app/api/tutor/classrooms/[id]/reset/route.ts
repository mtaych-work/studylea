import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getTutorSession } from "@/lib/tutor-classrooms";

type Context = { params: { id: string } };

export async function POST(request: Request, { params }: Context) {
  const session = await getTutorSession();
  if (!session) return NextResponse.json({ error: "Tutor access required." }, { status: 403 });

  const isAdmin = session.user.role === "ADMIN";
  const classroom = await prisma.classroom.findFirst({
    where: isAdmin ? { id: params.id } : { id: params.id, createdById: session.user.id },
    select: {
      id: true,
      name: true,
      lessons: { select: { lessonId: true } },
      quizzes: { select: { quizId: true } },
      members: { where: { role: "STUDENT" }, select: { userId: true } },
    },
  });
  if (!classroom) {
    return NextResponse.json({ error: "Classroom not found." }, { status: 404 });
  }

  try {
    const body = await request.json();
    const action = body.action === "coins" || body.action === "progress" ? body.action : null;
    if (!action) {
      return NextResponse.json({ error: "Action must be 'coins' or 'progress'." }, { status: 400 });
    }

    if (action === "coins") {
      const [coinsRes, fcRes] = await prisma.$transaction([
        prisma.coinTransaction.deleteMany({ where: { classroomId: classroom.id } }),
        prisma.flashCardAttempt.deleteMany({ where: { classroomId: classroom.id } }),
      ]);
      return NextResponse.json({
        ok: true,
        action: "coins",
        deletedCoins: coinsRes.count,
        deletedFlashCardAttempts: fcRes.count,
      });
    }

    // Reset student progress activity scoped to this classroom
    const studentIds = classroom.members.map((m) => m.userId);
    const lessonIds = classroom.lessons.map((l) => l.lessonId);
    const quizIds = classroom.quizzes.map((q) => q.quizId);

    if (studentIds.length === 0) {
      return NextResponse.json({
        ok: true,
        action: "progress",
        deletedProgress: 0,
        deletedLessonQuizAttempts: 0,
        deletedClassroomQuizAttempts: 0,
        deletedCustomQuizAttempts: 0,
      });
    }

    const [progressRes, lessonQuizRes, classQuizRes, customQuizRes] = await prisma.$transaction([
      lessonIds.length > 0
        ? prisma.progress.deleteMany({
            where: { userId: { in: studentIds }, lessonId: { in: lessonIds } },
          })
        : prisma.progress.deleteMany({ where: { id: "__none__" } }),
      lessonIds.length > 0
        ? prisma.quizAttempt.deleteMany({
            where: { userId: { in: studentIds }, lessonId: { in: lessonIds } },
          })
        : prisma.quizAttempt.deleteMany({ where: { id: "__none__" } }),
      quizIds.length > 0
        ? prisma.classroomQuizAttempt.deleteMany({
            where: { userId: { in: studentIds }, quizId: { in: quizIds } },
          })
        : prisma.classroomQuizAttempt.deleteMany({ where: { id: "__none__" } }),
      prisma.studentCustomQuizAttempt.deleteMany({
        where: { userId: { in: studentIds }, customQuiz: { classroomId: classroom.id } },
      }),
    ]);

    return NextResponse.json({
      ok: true,
      action: "progress",
      deletedProgress: progressRes.count,
      deletedLessonQuizAttempts: lessonQuizRes.count,
      deletedClassroomQuizAttempts: classQuizRes.count,
      deletedCustomQuizAttempts: customQuizRes.count,
    });
  } catch (error) {
    console.error("Classroom reset error:", error);
    return NextResponse.json({ error: "Could not reset classroom data." }, { status: 500 });
  }
}
