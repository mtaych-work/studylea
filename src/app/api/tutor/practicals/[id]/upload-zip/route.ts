import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getTutorSession } from "@/lib/tutor-classrooms";
import { parsePracticalZip } from "@/lib/coding-practicals";

export const dynamic = "force-dynamic";

export async function POST(req: Request, { params }: { params: { id: string } }) {
  const session = await getTutorSession();
  if (!session) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const existing = await prisma.codingPractical.findUnique({
    where: { id: params.id },
    include: { questions: { orderBy: { orderIndex: "asc" } } },
  });
  if (!existing) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const isAdmin = session.user.role?.toUpperCase() === "ADMIN";
  if (!isAdmin && existing.createdById !== session.user.id) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const formData = await req.formData().catch(() => null);
  if (!formData) return NextResponse.json({ error: "Expected multipart/form-data." }, { status: 400 });

  const file = formData.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "Please choose a .zip file." }, { status: 400 });
  }
  if (!file.name.toLowerCase().endsWith(".zip")) {
    return NextResponse.json({ error: "Only .zip files are supported." }, { status: 400 });
  }
  if (file.size > 100 * 1024 * 1024) {
    return NextResponse.json({ error: "ZIP file exceeds the 100 MB limit." }, { status: 400 });
  }

  const rawTarget = String(formData.get("target") ?? "both").toLowerCase();
  const target: "exercises" | "solutions" | "both" =
    rawTarget === "exercises" || rawTarget === "solutions" ? rawTarget : "both";

  try {
    const buffer = Buffer.from(await file.arrayBuffer());
    const parsed = await parsePracticalZip(buffer);

    const existingByIndex = new Map(existing.questions.map((q) => [q.orderIndex, q]));

    await prisma.$transaction(async (tx) => {
      if (target === "both") {
        await tx.codingPracticalQuestion.deleteMany({ where: { practicalId: existing.id } });
        await tx.codingPracticalQuestion.createMany({
          data: parsed.questions.map((q) => ({
            practicalId: existing.id,
            orderIndex: q.orderIndex,
            title: q.title,
            prompt: q.prompt,
            functionSignature: q.functionSignature,
            hints: q.hints,
            examples: q.examples,
            explanation: q.explanation,
            starterCode: q.starterCode,
            solutionCode: q.solutionCode,
            testcasesCode: q.testcasesCode,
          })),
        });
        await tx.codingPractical.update({
          where: { id: existing.id },
          data: {
            topicFolder: parsed.topicFolder || existing.topicFolder,
            ...(parsed.readmePdfBase64 ? { readmePdfBase64: parsed.readmePdfBase64 } : {}),
            ...(parsed.packageJsonContent ? { packageJsonContent: parsed.packageJsonContent } : {}),
            ...(parsed.runnerScriptContent ? { runnerScriptContent: parsed.runnerScriptContent } : {}),
          },
        });
      } else if (target === "exercises") {
        for (const q of parsed.questions) {
          const prev = existingByIndex.get(q.orderIndex);
          if (prev) {
            await tx.codingPracticalQuestion.update({
              where: { id: prev.id },
              data: {
                starterCode: q.starterCode,
                testcasesCode: q.testcasesCode,
              },
            });
          } else {
            await tx.codingPracticalQuestion.create({
              data: {
                practicalId: existing.id,
                orderIndex: q.orderIndex,
                title: q.title,
                prompt: q.prompt,
                functionSignature: q.functionSignature,
                hints: q.hints,
                examples: q.examples,
                explanation: q.explanation,
                starterCode: q.starterCode,
                solutionCode: q.solutionCode,
                testcasesCode: q.testcasesCode,
              },
            });
          }
        }
        await tx.codingPractical.update({
          where: { id: existing.id },
          data: {
            ...(parsed.readmePdfBase64 ? { readmePdfBase64: parsed.readmePdfBase64 } : {}),
            ...(parsed.packageJsonContent ? { packageJsonContent: parsed.packageJsonContent } : {}),
            ...(parsed.runnerScriptContent ? { runnerScriptContent: parsed.runnerScriptContent } : {}),
          },
        });
      } else {
        // target === "solutions": update only solutionCode, keep existing starterCode & testcases
        for (const q of parsed.questions) {
          const prev = existingByIndex.get(q.orderIndex);
          if (prev) {
            await tx.codingPracticalQuestion.update({
              where: { id: prev.id },
              data: { solutionCode: q.solutionCode },
            });
          } else {
            await tx.codingPracticalQuestion.create({
              data: {
                practicalId: existing.id,
                orderIndex: q.orderIndex,
                title: q.title,
                prompt: q.prompt,
                functionSignature: q.functionSignature,
                hints: q.hints,
                examples: q.examples,
                explanation: q.explanation,
                starterCode: q.starterCode,
                solutionCode: q.solutionCode,
                testcasesCode: q.testcasesCode,
              },
            });
          }
        }
      }
    });

    const updated = await prisma.codingPractical.findUnique({
      where: { id: existing.id },
      include: {
        questions: {
          orderBy: { orderIndex: "asc" },
          select: { id: true, orderIndex: true, title: true, functionSignature: true },
        },
      },
    });

    return NextResponse.json({
      ok: true,
      target,
      questionCount: updated?.questions.length ?? 0,
      questions: updated?.questions ?? [],
      topicFolder: updated?.topicFolder ?? existing.topicFolder,
      hasPdf: Boolean(updated?.readmePdfBase64),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Could not process the uploaded ZIP file." },
      { status: 400 },
    );
  }
}
