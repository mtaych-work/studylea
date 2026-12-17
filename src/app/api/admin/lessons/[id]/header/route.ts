import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { handleAdminImageRequest } from "@/lib/admin-image-route";
import { drawLessonHeader, lessonHeaderBrief, parseImagePrompt, planLessonHeader } from "@/lib/builtin-design";

export async function POST(req: Request, { params }: { params: { id: string } }) {
  return handleAdminImageRequest("Lesson header generation", async () => {
    const lesson = await prisma.lesson.findUnique({
      where: { id: params.id },
      include: {
        category: { select: { name: true } },
        contents: { where: { type: { in: ["source", "takeaways", "text"] } }, select: { type: true, content: true }, orderBy: { order: "asc" } },
      },
    });
    if (!lesson) return NextResponse.json({ error: "Lesson not found" }, { status: 404 });

    const source = lesson.contents.find((item) => item.type === "source")?.content ?? null;
    const takeaways = lesson.contents.find((item) => item.type === "takeaways")?.content ?? "[]";
    const excerpt = lesson.contents.filter((item) => item.type === "text").map((item) => item.content).join("\n\n");
    const brief = lessonHeaderBrief({ title: lesson.title, categoryName: lesson.category.name, description: lesson.description, source, takeaways, excerpt });
    const body = await req.json().catch(() => null);
    const statement = parseImagePrompt(body?.prompt);

    // Draft mode only writes the statement, so the admin can review and edit it before drawing.
    if (body?.draft === true) {
      const drafted = await planLessonHeader(brief);
      await prisma.lesson.update({ where: { id: params.id }, data: { headerPromptDraft: drafted } });
      return NextResponse.json({ statement: drafted });
    }

    const drawingStatement = statement || await planLessonHeader(brief);
    const svg = await drawLessonHeader(brief, drawingStatement);
    if (svg) return NextResponse.json({ svg, statement: drawingStatement });
    return NextResponse.json({ error: "The generated header did not pass the safety checks. Try again." }, { status: 422 });
  });
}
