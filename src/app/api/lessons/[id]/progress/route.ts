// Change history
// - 2026-12-15: Added student lesson-progress updates.

import { getServerSession } from "next-auth";
import { NextResponse } from "next/server";
import { authOptions } from "@/lib/auth";
import prisma from "@/lib/prisma";

export async function POST(request: Request, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions);
  if (!session) return NextResponse.json({ error: "Login required." }, { status: 401 });
  const body = await request.json();
  await prisma.lessonProgress.upsert({
    where: { lessonId_userId: { lessonId: params.id, userId: session.user.id } },
    update: { completed: body.completed === true },
    create: { lessonId: params.id, userId: session.user.id, completed: body.completed === true }
  });
  return NextResponse.json({ ok: true });
}
