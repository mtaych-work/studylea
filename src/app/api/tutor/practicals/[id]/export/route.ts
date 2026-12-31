import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getTutorSession } from "@/lib/tutor-classrooms";
import { buildPracticalZip, type ZipExportMode } from "@/lib/coding-practicals";

export const dynamic = "force-dynamic";

export async function GET(req: Request, { params }: { params: { id: string } }) {
  const session = await getTutorSession();
  if (!session) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const practical = await prisma.codingPractical.findUnique({
    where: { id: params.id },
    include: { questions: { orderBy: { orderIndex: "asc" } } },
  });
  if (!practical) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const isAdmin = session.user.role?.toUpperCase() === "ADMIN";
  if (!isAdmin && practical.createdById !== session.user.id) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const url = new URL(req.url);
  const rawMode = (url.searchParams.get("mode") || "both").toLowerCase();
  const mode: ZipExportMode =
    rawMode === "exercises" || rawMode === "solutions" ? rawMode : "both";

  const { buffer, filename } = await buildPracticalZip(practical, mode);

  return new NextResponse(new Uint8Array(buffer), {
    status: 200,
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
