import { getActiveSession } from "@/lib/account-access";
import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";

export async function POST(req: Request) {
  const session = await getActiveSession();
  if (!session || session.user.role !== "ADMIN") return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const body = await req.json();
    const keepId = typeof body.keepId === "string" ? body.keepId : "";
    const removeId = typeof body.removeId === "string" ? body.removeId : "";
    if (!keepId || !removeId || keepId === removeId) {
      return NextResponse.json({ error: "Choose two different lessons to merge." }, { status: 400 });
    }

    const [keep, remove] = await Promise.all([
      prisma.lesson.findUnique({ where: { id: keepId }, select: { id: true, contents: { where: { type: "source" }, select: { id: true } } } }),
      prisma.lesson.findUnique({ where: { id: removeId }, select: { id: true, contents: { where: { type: "source" }, select: { content: true } } } }),
    ]);
    if (!keep || !remove) return NextResponse.json({ error: "Lesson not found" }, { status: 404 });

    await prisma.$transaction(async (tx) => {
      const removedProgress = await tx.progress.findMany({ where: { lessonId: removeId }, select: { userId: true, completed: true, completedAt: true } });
      for (const row of removedProgress) {
        const existing = await tx.progress.findUnique({ where: { userId_lessonId: { userId: row.userId, lessonId: keepId } }, select: { completed: true, completedAt: true } });
        if (!existing) {
          await tx.progress.create({ data: { userId: row.userId, lessonId: keepId, completed: row.completed, completedAt: row.completedAt } });
        } else if (row.completed && !existing.completed) {
          await tx.progress.update({ where: { userId_lessonId: { userId: row.userId, lessonId: keepId } }, data: { completed: true, completedAt: row.completedAt } });
        }
      }
      await tx.quizAttempt.updateMany({ where: { lessonId: removeId }, data: { lessonId: keepId } });

      const removedSource = remove.contents[0]?.content;
      if (keep.contents.length === 0 && removedSource) {
        await tx.lessonContent.create({ data: { lessonId: keepId, type: "source", content: removedSource, order: -1 } });
      }
      await tx.lesson.delete({ where: { id: removeId } });
    });
    return NextResponse.json({ success: true, keptId: keepId });
  } catch (error) {
    console.error("Merge lessons error:", error);
    return NextResponse.json({ error: "Could not merge the lessons" }, { status: 500 });
  }
}
