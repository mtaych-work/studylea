import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getActiveSession } from "@/lib/account-access";
import { brainBreakInclude, normalizeBrainBreak, serializeBrainBreak } from "@/lib/brain-breaks";

async function adminSession() {
  const session = await getActiveSession();
  return session?.user.role === "ADMIN" ? session : null;
}

export async function GET() {
  if (!(await adminSession())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const [rows, categories, lessons] = await Promise.all([
    prisma.brainBreak.findMany({
      include: brainBreakInclude,
      orderBy: [{ category: { name: "asc" } }, { createdAt: "desc" }],
    }),
    prisma.category.findMany({ select: { id: true, name: true }, orderBy: [{ order: "asc" }, { name: "asc" }] }),
    prisma.lesson.findMany({
      where: { isPublished: true },
      select: { id: true, title: true },
      orderBy: [{ title: "asc" }],
    }),
  ]);
  return NextResponse.json({ challenges: rows.map(serializeBrainBreak), categories, lessons });
}

export async function POST(req: Request) {
  if (!(await adminSession())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const body = await req.json();
    const input = normalizeBrainBreak(body);
    if (!input) return NextResponse.json({ error: "Enter a question, 2–6 non-empty options, and a valid correct answer" }, { status: 400 });
    const categoryId = typeof body.categoryId === "string" ? body.categoryId : "";
    const category = categoryId ? await prisma.category.findUnique({ where: { id: categoryId }, select: { id: true } }) : null;
    if (!category) return NextResponse.json({ error: "Choose a valid category" }, { status: 400 });
    const row = await prisma.brainBreak.create({
      data: { question: input.question, options: JSON.stringify(input.options), correctAnswer: input.correctAnswer, source: "manual", categoryId },
      include: brainBreakInclude,
    });
    return NextResponse.json({ challenge: serializeBrainBreak(row) }, { status: 201 });
  } catch (error) {
    console.error("Create brain break error:", error);
    return NextResponse.json({ error: "Could not create the challenge" }, { status: 500 });
  }
}
