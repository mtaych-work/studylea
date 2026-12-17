/*
 * Change history
 * - 2026-12-13: Added so guest lesson pages can load by opaque urlKey instead of the internal lesson ID.
 */
import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { GET as getGuestLessonById } from "../../[id]/route";

/**
 * Resolves an opaque lesson urlKey to its lesson and returns the same payload as GET /api/guest/lessons/[id].
 * The guest sample cookie check is enforced by that handler.
 */
export async function GET(req: Request, { params }: { params: { key: string } }) {
  const lesson = await prisma.lesson.findUnique({ where: { urlKey: params.key }, select: { id: true } });
  if (!lesson) return NextResponse.json({ error: "Lesson not found" }, { status: 404 });
  return getGuestLessonById(req, { params: { id: lesson.id } });
}
