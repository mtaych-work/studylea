import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import prisma from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const url = new URL(req.url);
  const classroomId = url.searchParams.get("classroomId");
  if (!classroomId) {
    return NextResponse.json({ error: "classroomId is required." }, { status: 400 });
  }

  const membership = await prisma.classroomMember.findFirst({
    where: { classroomId, userId: session.user.id },
    select: { status: true },
  });
  const isStaff = session.user.role?.toUpperCase() === "ADMIN" || session.user.role?.toUpperCase() === "TUTOR";
  if (!isStaff && (!membership || membership.status !== "ACTIVE")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const rows = await prisma.classroomCodingPractical.findMany({
    where: {
      classroomId,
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
  });

  return NextResponse.json({
    practicals: rows.map(({ practical }) => ({
      id: practical.id,
      exerciseNumber: practical.exerciseNumber,
      title: practical.title,
      topicFolder: practical.topicFolder,
      summary: practical.summary,
      readmeMarkdown: practical.readmeMarkdown,
      hasPdf: Boolean(practical.readmePdfBase64),
      solutionsReleased: practical.solutionsReleased,
      solutionsReleasedAt: practical.solutionsReleasedAt,
      questionCount: practical.questions.length,
      questions: practical.questions.map((q) => ({
        ...q,
        solutionCode: practical.solutionsReleased ? q.solutionCode : undefined,
      })),
    })),
  });
}
