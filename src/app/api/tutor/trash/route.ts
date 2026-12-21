import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getTutorSession } from "@/lib/tutor-classrooms";
import { restoreTutorTrashItem } from "@/lib/tutor-trash";

export async function GET(request: Request) {
  const session = await getTutorSession();
  if (!session) return NextResponse.json({ error: "Tutor access required." }, { status: 403 });

  const url = new URL(request.url);
  const typeParam = url.searchParams.get("type")?.toUpperCase();
  const validType =
    typeParam === "LESSON" || typeParam === "QUIZ" || typeParam === "FLASHCARD" || typeParam === "QUESTION_BANK"
      ? typeParam
      : null;

  const items = await prisma.tutorTrashItem.findMany({
    where: {
      ownerId: session.user.id,
      ...(validType ? { itemType: validType } : {}),
    },
    orderBy: { deletedAt: "desc" },
    select: {
      id: true,
      itemType: true,
      title: true,
      summary: true,
      deletedAt: true,
    },
  });

  return NextResponse.json({ items });
}

export async function POST(request: Request) {
  const session = await getTutorSession();
  if (!session) return NextResponse.json({ error: "Tutor access required." }, { status: 403 });

  try {
    const body = await request.json();
    const action = body.action === "restore" || body.action === "delete" ? body.action : null;
    const ids: string[] = Array.isArray(body.ids)
      ? body.ids.filter((id: unknown): id is string => typeof id === "string" && id.trim().length > 0)
      : [];

    if (!action || ids.length === 0) {
      return NextResponse.json({ error: "Action and at least one item ID are required." }, { status: 400 });
    }

    if (action === "delete") {
      const result = await prisma.tutorTrashItem.deleteMany({
        where: { id: { in: ids }, ownerId: session.user.id },
      });
      return NextResponse.json({ deleted: result.count });
    }

    let restored = 0;
    const errors: string[] = [];
    for (const id of ids) {
      const res = await restoreTutorTrashItem(id, session.user.id);
      if (res.ok) restored += 1;
      else if (res.error) errors.push(res.error);
    }
    return NextResponse.json({ restored, errors });
  } catch (error) {
    console.error("Tutor trash action error:", error);
    return NextResponse.json({ error: "Could not complete trash action." }, { status: 500 });
  }
}
