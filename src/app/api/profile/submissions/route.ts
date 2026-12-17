import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getActiveSession } from "@/lib/account-access";

export async function GET() {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const submissions = await prisma.courseSubmission.findMany({
    where: { userId: session.user.id },
    select: { id: true, categoryName: true, sourceSummary: true, lessonCount: true, status: true, createdAt: true, reviewedAt: true },
    orderBy: { createdAt: "desc" },
    take: 20,
  });
  return NextResponse.json({ submissions });
}
