import { NextResponse } from "next/server";
import { jsonrepair } from "jsonrepair";
import prisma from "@/lib/prisma";
import { getTutorSession } from "@/lib/tutor-classrooms";
import { callTutorLLM, resolveTutorLLMConfig } from "@/lib/tutor-llm";
import {
  buildSingleCodingQuestionPrompt,
  sanitizeTopicFolder,
} from "@/lib/coding-practicals";

export const dynamic = "force-dynamic";

function extractJsonObject(raw: string): Record<string, unknown> {
  const cleaned = raw.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  const slice = start >= 0 && end > start ? cleaned.slice(start, end + 1) : cleaned;
  try {
    return JSON.parse(slice) as Record<string, unknown>;
  } catch {
    return JSON.parse(jsonrepair(slice)) as Record<string, unknown>;
  }
}

export async function POST(req: Request) {
  const session = await getTutorSession();
  if (!session) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const body = await req.json().catch(() => null);
  const topic = typeof body?.topic === "string" ? body.topic.trim() : "";
  if (!topic) {
    return NextResponse.json({ error: "Please provide a topic for the coding practical." }, { status: 400 });
  }

  const totalQuestions = Math.max(1, Math.min(5, Number(body?.totalQuestions ?? body?.questionCount) || 5));
  const questionIndex = Math.max(1, Math.min(totalQuestions, Number(body?.questionIndex) || 1));
  const difficulty = typeof body?.difficulty === "string" && body.difficulty.trim() ? body.difficulty.trim() : "Intermediate";
  const instructions = typeof body?.instructions === "string" ? body.instructions.trim() : "";
  const existingTitles: string[] = Array.isArray(body?.existingTitles)
    ? body.existingTitles.filter((x: unknown): x is string => typeof x === "string" && x.trim().length > 0)
    : [];
  const lessonIds: string[] = Array.isArray(body?.lessonIds)
    ? body.lessonIds.filter((x: unknown): x is string => typeof x === "string" && x.trim().length > 0)
    : [];

  let lessonContext = "";
  if (lessonIds.length > 0) {
    const lessons = await prisma.lesson.findMany({
      where: { id: { in: lessonIds } },
      select: { title: true, summary: true, content: true },
    });
    lessonContext = lessons
      .map((l) => `### ${l.title}\n${l.summary ?? ""}\n${l.content.slice(0, 3500)}`)
      .join("\n\n");
  }

  try {
    await resolveTutorLLMConfig(session.user.id, session.user.role, "text");
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "No LLM provider is configured for your account." },
      { status: 400 },
    );
  }

  const prompt = buildSingleCodingQuestionPrompt({
    topic,
    questionIndex,
    totalQuestions,
    difficulty,
    instructions,
    lessonContext,
    existingTitles,
  });

  try {
    const raw = await callTutorLLM(
      session.user.id,
      session.user.role,
      "You are an expert computer science instructor who writes clear, well-tested JavaScript coding practicals. Always respond with strict valid JSON only.",
      prompt,
      8192,
      { role: "text", stage: `coding_practical_q${questionIndex}` },
    );

    const parsed = extractJsonObject(raw);
    const qObj = (
      parsed.question && typeof parsed.question === "object"
        ? parsed.question
        : Array.isArray(parsed.questions) && parsed.questions[0]
          ? parsed.questions[0]
          : null
    ) as Record<string, unknown> | null;

    if (!qObj) {
      throw new Error(`The AI did not return a valid question for q${questionIndex}.`);
    }

    const title = typeof parsed.title === "string" && parsed.title.trim() ? parsed.title.trim() : topic;
    const topicFolder = sanitizeTopicFolder(
      typeof parsed.topicFolder === "string" && parsed.topicFolder.trim() ? parsed.topicFolder : title,
    );

    return NextResponse.json({
      title,
      topicFolder,
      summary: typeof parsed.summary === "string" ? parsed.summary : `Coding practical exercises for ${topic}.`,
      question: {
        orderIndex: questionIndex,
        title: typeof qObj.title === "string" && qObj.title.trim() ? qObj.title.trim() : `Question ${questionIndex}`,
        prompt: typeof qObj.prompt === "string" ? qObj.prompt : "",
        functionSignature: typeof qObj.functionSignature === "string" ? qObj.functionSignature : "",
        hints: typeof qObj.hints === "string" ? qObj.hints : "",
        examples: typeof qObj.examples === "string" ? qObj.examples : "",
        explanation: typeof qObj.explanation === "string" ? qObj.explanation : "",
        starterCode: typeof qObj.starterCode === "string" ? qObj.starterCode : "",
        solutionCode: typeof qObj.solutionCode === "string" ? qObj.solutionCode : "",
        testcasesCode:
          typeof qObj.testcasesCode === "string" && qObj.testcasesCode.trim()
            ? qObj.testcasesCode
            : "module.exports = {\n    testcases: []\n};\n",
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : `Failed to generate question ${questionIndex}.` },
      { status: 500 },
    );
  }
}
