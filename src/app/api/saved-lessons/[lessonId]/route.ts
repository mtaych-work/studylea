import { getActiveSession } from "@/lib/account-access";
import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";

export async function DELETE(
  _req: Request,
  { params }: { params: { lessonId: string } }
) {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    await prisma.savedLesson.deleteMany({
      where: { userId: session.user.id, lessonId: params.lessonId },
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Unsave lesson error:", error);
    return NextResponse.json({ error: "Could not remove saved lesson" }, { status: 500 });
  }
}
