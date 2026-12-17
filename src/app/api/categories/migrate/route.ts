import { getActiveSession } from "@/lib/account-access";
import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { moveChallengesIfCategoryEmptied } from "@/lib/challenge-moves";

export async function POST(req: Request) {
  const session = await getActiveSession();
  if (!session || session.user.role !== "ADMIN") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await req.json();
    const { sourceCategoryId, targetCategoryId } = body;
    if (typeof sourceCategoryId !== "string" || typeof targetCategoryId !== "string" || !sourceCategoryId || !targetCategoryId) {
      return NextResponse.json({ error: "Choose both a source and destination category" }, { status: 400 });
    }
    if (sourceCategoryId === targetCategoryId) {
      return NextResponse.json({ error: "Choose two different categories" }, { status: 400 });
    }

    const [source, target] = await Promise.all([
      prisma.category.findUnique({ where: { id: sourceCategoryId }, select: { id: true } }),
      prisma.category.findUnique({ where: { id: targetCategoryId }, select: { id: true } }),
    ]);
    if (!source || !target) {
      return NextResponse.json({ error: "A selected category no longer exists. Refresh and try again." }, { status: 404 });
    }

    const moved = await prisma.$transaction(async (tx) => {
      const result = await tx.lesson.updateMany({
        where: { categoryId: source.id },
        data: { categoryId: target.id },
      });
      await moveChallengesIfCategoryEmptied(tx, source.id, target.id);
      return result.count;
    });
    return NextResponse.json({ moved });
  } catch (error) {
    console.error("Migrate lessons error:", error);
    return NextResponse.json({ error: "Could not move lessons" }, { status: 500 });
  }
}
