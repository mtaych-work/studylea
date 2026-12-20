import { NextResponse } from "next/server";
import { getTutorSession } from "@/lib/tutor-classrooms";
import { generateQuestionDiagramSvg } from "@/lib/quiz-generation";

export async function POST(request: Request) {
  const session = await getTutorSession();
  if (!session) return NextResponse.json({ error: "Tutor access required." }, { status: 403 });

  try {
    const body = await request.json();
    const prompt = typeof body.prompt === "string" ? body.prompt.trim() : "";
    const topic = typeof body.topic === "string" ? body.topic.trim() : "";
    const visualSpec = typeof body.visualSpec === "string" ? body.visualSpec.trim() : "";
    const code = typeof body.code === "string" ? body.code.trim() : "";

    if (!prompt) {
      return NextResponse.json({ error: "Question text is required to generate a diagram." }, { status: 400 });
    }

    const result = await generateQuestionDiagramSvg({
      prompt,
      topic: topic || undefined,
      visualSpec: visualSpec || undefined,
      code: code || undefined,
      tutorContext: { userId: session.user.id, role: session.user.role },
    });

    if (!result) {
      return NextResponse.json(
        { error: "Could not generate a valid SVG diagram for this question." },
        { status: 502 },
      );
    }

    return NextResponse.json(result);
  } catch (err) {
    console.error("Generate question diagram error:", err);
    return NextResponse.json({ error: "Could not generate question diagram." }, { status: 500 });
  }
}
