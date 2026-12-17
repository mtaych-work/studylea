import { NextResponse } from "next/server";
import { getActiveSession } from "@/lib/account-access";
import { MAX_GENERATE_COUNT, generateBrainBreaksForLesson } from "@/lib/brain-breaks";

export async function POST(req: Request) {
  const session = await getActiveSession();
  if (session?.user.role !== "ADMIN") return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const body = await req.json();
    const lessonId = typeof body.lessonId === "string" ? body.lessonId : "";
    if (!lessonId) return NextResponse.json({ error: "Choose a lesson to generate challenges from" }, { status: 400 });
    const count = Math.min(Math.max(Math.floor(Number(body.count) || 10), 1), MAX_GENERATE_COUNT);
    const challenges = await generateBrainBreaksForLesson(lessonId, count);
    return NextResponse.json({ challenges }, { status: 201 });
  } catch (error) {
    console.error("Generate brain breaks error:", error);
    const message = error instanceof Error && error.message ? error.message : "Could not generate challenges";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
