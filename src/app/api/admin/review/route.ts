/*
 * Change history
 * - 2026-12-12: Prisma relation renamed from book to source (table Source); lesson.source is read for the author.
 * - 2026-12-12: Pending lessons include their linked Book's author, so the review queue can show it.
 */

import { getActiveSession } from "@/lib/account-access";
import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";

export async function GET() {
  const session = await getActiveSession();
  if (!session || session.user.role !== "ADMIN") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const lessons = await prisma.lesson.findMany({
    where: { isPublished: false },
    include: {
      category: { select: { id: true, name: true, color: true } },
      source: { select: { author: true } },
      contents: { orderBy: { order: "asc" } },
    },
    orderBy: { createdAt: "desc" },
  });
  return NextResponse.json({ lessons });
}
