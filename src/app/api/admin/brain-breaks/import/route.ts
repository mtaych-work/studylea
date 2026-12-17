import { NextResponse } from "next/server";
import { getActiveSession } from "@/lib/account-access";
import { importLessonQuizzes } from "@/lib/brain-breaks";

export async function POST() {
  const session = await getActiveSession();
  if (session?.user.role !== "ADMIN") return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const imported = await importLessonQuizzes();
    return NextResponse.json({ imported });
  } catch (error) {
    console.error("Import brain breaks error:", error);
    return NextResponse.json({ error: "Could not import lesson quizzes" }, { status: 500 });
  }
}
