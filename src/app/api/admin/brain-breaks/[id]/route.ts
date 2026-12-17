import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getActiveSession } from "@/lib/account-access";
import { brainBreakInclude, normalizeBrainBreak, serializeBrainBreak } from "@/lib/brain-breaks";

async function adminSession() {
  const session = await getActiveSession();
  return session?.user.role === "ADMIN" ? session : null;
}

export async function PATCH(req: Request, { params }: { params: { id: string } }) {
  if (!(await adminSession())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const body = await req.json();
    const input = normalizeBrainBreak(body);
    if (!input) return NextResponse.json({ error: "Enter a question, 2–6 non-empty options, and a valid correct answer" }, { status: 400 });
    const categoryId = typeof body.categoryId === "string" ? body.categoryId : "";
    const category = categoryId ? await prisma.category.findUnique({ where: { id: categoryId }, select: { id: true } }) : null;
    if (!category) return NextResponse.json({ error: "Choose a valid category" }, { status: 400 });
    const row = await prisma.brainBreak.update({
      where: { id: params.id },
      data: { question: input.question, options: JSON.stringify(input.options), correctAnswer: input.correctAnswer, categoryId },
      include: brainBreakInclude,
    });
    return NextResponse.json({ challenge: serializeBrainBreak(row) });
  } catch (error) {
    console.error("Update brain break error:", error);
    return NextResponse.json({ error: "Could not update the challenge" }, { status: 500 });
  }
}

export async function DELETE(_req: Request, { params }: { params: { id: string } }) {
  if (!(await adminSession())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    await prisma.brainBreak.delete({ where: { id: params.id } });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Delete brain break error:", error);
    return NextResponse.json({ error: "Could not delete the challenge" }, { status: 500 });
  }
}
