import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { parseDraft } from "@/lib/learner-draft";
import { generateLessonVisual } from "@/lib/lesson-visual";
import { handleAdminImageRequest } from "@/lib/admin-image-route";

export async function POST(req: Request, { params }: { params: { id: string; index: string } }) {
  return handleAdminImageRequest("Learner lesson visual generation", async () => {
    const index = Number(params.index);
    const submission = await prisma.courseSubmission.findUnique({ where: { id: params.id } });
    if (!submission || submission.status !== "PENDING") return NextResponse.json({ error: "Pending learner submission not found" }, { status: 404 });
    const draft = parseDraft(submission.draftContent);
    if (!draft || !Number.isInteger(index) || index < 0 || index >= draft.lessons.length) return NextResponse.json({ error: "This lesson is no longer awaiting review." }, { status: 409 });

    const lesson = draft.lessons[index];
    const body = await req.json().catch(() => null) as { paragraphs?: unknown } | null;
    const proposed = Array.isArray(body?.paragraphs) ? body.paragraphs.filter((item): item is string => typeof item === "string") : [];
    const result = await generateLessonVisual({
      title: lesson.title,
      categoryName: draft.category.name,
      description: lesson.description ?? null,
      paragraphs: proposed.length ? proposed : lesson.paragraphs,
      takeaways: lesson.keyTakeaways,
    });
    if ("error" in result) return NextResponse.json({ error: result.error }, { status: result.status });
    return NextResponse.json({ svg: result.svg });
  });
}
