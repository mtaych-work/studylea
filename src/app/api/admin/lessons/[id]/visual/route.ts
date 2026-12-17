import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { handleAdminImageRequest } from "@/lib/admin-image-route";
import { generateLessonVisual, planLessonVisual, takeawaysFromContent } from "@/lib/lesson-visual";
import { parseImagePrompt } from "@/lib/builtin-design";

/** Optional `paragraphs` in the body let the enhance review dialog illustrate the proposed text instead of the saved text. */
function readProposedParagraphs(body: unknown): string[] {
  if (!body || typeof body !== "object") return [];
  const value = (body as Record<string, unknown>).paragraphs;
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string" && item.trim().length > 0).map((item) => item.trim()) : [];
}

export async function POST(req: Request, { params }: { params: { id: string } }) {
  return handleAdminImageRequest("Lesson visual generation", async () => {
    const body = await req.json().catch(() => null);
    const proposed = readProposedParagraphs(body);
    const prompt = parseImagePrompt(body?.prompt);
    const lesson = await prisma.lesson.findUnique({
      where: { id: params.id },
      include: { category: { select: { name: true } }, contents: { orderBy: { order: "asc" } } },
    });
    if (!lesson) return NextResponse.json({ error: "Lesson not found" }, { status: 404 });

    const paragraphs = proposed.length ? proposed : lesson.contents.filter((item) => item.type === "text").map((item) => item.content).filter(Boolean);
    const existingText = paragraphs.length ? paragraphs : lesson.content ? [lesson.content] : [];
    const input = { title: lesson.title, categoryName: lesson.category.name, description: lesson.description, paragraphs: existingText, takeaways: takeawaysFromContent(lesson.contents.find((item) => item.type === "takeaways")?.content), prompt };

    // Draft mode only writes the statement, so the admin can review and edit it before drawing.
    if (body?.draft === true) {
      const statement = await planLessonVisual(input);
      if (!statement) return NextResponse.json({ error: "The model did not propose a visual for this lesson." }, { status: 422 });
      // Drafts from proposed enhancement text are not saved, since that text is not on the lesson yet.
      if (!proposed.length) await prisma.lesson.update({ where: { id: params.id }, data: { visualPromptDraft: statement } });
      return NextResponse.json({ statement });
    }
    const result = await generateLessonVisual(input);
    if ("error" in result) return NextResponse.json({ error: result.error }, { status: result.status });
    return NextResponse.json({ svg: result.svg, statement: result.statement });
  });
}
