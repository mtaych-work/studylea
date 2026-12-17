import { getActiveSession } from "@/lib/account-access";
import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { callActiveLLM } from "@/lib/llm";

export async function POST(req: Request) {
  const session = await getActiveSession();

  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { prompt, lessonId } = await req.json();

    if (!prompt) {
      return NextResponse.json({ error: "Prompt is required" }, { status: 400 });
    }

    const systemPrompt = `You are a microlearning content generator for an app called Idealea. Generate concise, engaging, easy-to-understand learning content in JSON format with fields: title, description, estimatedMinutes, and contents (array of { type: "text" | "illustration", content: string, order: number }). Keep lessons short (2-5 minutes read), use vibrant language, and make concepts intuitive. An illustration is optional: include one only when a specific visual would clarify the material, and omit it when it would be decorative or redundant. User prompt: ${prompt}`;

    const responseText = await callActiveLLM(systemPrompt, prompt, 1500);

    // Try to parse JSON from the LLM response
    type ParsedLesson = {
      title?: string;
      description?: string;
      estimatedMinutes?: number;
      contents?: { type?: string; content?: string; order?: number }[];
    };
    let parsed: ParsedLesson | null = null;
    try {
      const jsonStart = responseText.indexOf("{");
      const jsonEnd = responseText.lastIndexOf("}");
      if (jsonStart !== -1 && jsonEnd !== -1) {
        parsed = JSON.parse(responseText.slice(jsonStart, jsonEnd + 1));
      }
    } catch {
      parsed = null;
    }

    if (!parsed) {
      // Fallback: wrap raw text as a single text content block
      parsed = {
        title: "Generated Lesson",
        description: "AI-generated microlearning content",
        estimatedMinutes: 3,
        contents: [{ type: "text", content: responseText, order: 1 }],
      };
    }

    // Optionally save as a new lesson
    let lesson = null;
    if (lessonId) {
      lesson = await prisma.lesson.update({
        where: { id: lessonId },
        data: {
          title: parsed.title || "Generated Lesson",
          description: parsed.description || null,
          estimatedMinutes: parsed.estimatedMinutes || 3,
          contents: {
            deleteMany: {},
            create: (parsed.contents || []).map((c, i) => ({
              type: c.type || "text",
              content: c.content || "",
              order: i + 1,
            })),
          },
        },
        include: { contents: true },
      });
    }

    return NextResponse.json({
      content: parsed,
      lesson,
    });
  } catch (error) {
    console.error("Generate error:", error);
    const message = error instanceof Error ? error.message : "Failed to generate content";
    return NextResponse.json(
      { error: message },
      { status: 500 }
    );
  }
}
