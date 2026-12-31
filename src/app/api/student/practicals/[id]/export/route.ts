import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import prisma from "@/lib/prisma";
import { buildPracticalZip } from "@/lib/coding-practicals";
import { awardPracticalDownloadCoins } from "@/lib/practical-coins";

export const dynamic = "force-dynamic";

export async function GET(req: Request, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const url = new URL(req.url);
  const mode = (url.searchParams.get("mode") || "exercises").toLowerCase() === "solutions"
    ? "solutions"
    : "exercises";
  const format = (url.searchParams.get("format") || "zip").toLowerCase();

  const practical = await prisma.codingPractical.findUnique({
    where: { id: params.id },
    include: {
      questions: { orderBy: { orderIndex: "asc" } },
      classrooms: { where: { isActive: true }, select: { classroomId: true } },
    },
  });
  if (!practical || practical.status !== "PUBLISHED") {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const isStaff = session.user.role?.toUpperCase() === "ADMIN" || session.user.role?.toUpperCase() === "TUTOR";
  if (!isStaff) {
    const classroomIds = practical.classrooms.map((c) => c.classroomId);
    const membership = await prisma.classroomMember.findFirst({
      where: {
        userId: session.user.id,
        classroomId: { in: classroomIds },
        status: "ACTIVE",
      },
      select: { id: true },
    });
    if (!membership) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  if (mode === "solutions" && !practical.solutionsReleased && !isStaff) {
    return NextResponse.json({ error: "Solutions have not been released yet." }, { status: 403 });
  }

  if (format === "pdf") {
    if (!practical.readmePdfBase64) {
      return NextResponse.json({ error: "No uploaded README.pdf is attached to this practical." }, { status: 404 });
    }
    const bytes = Buffer.from(practical.readmePdfBase64, "base64");
    return new NextResponse(new Uint8Array(bytes), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `inline; filename="Practical_${String(practical.exerciseNumber).padStart(2, "0")}_README.pdf"`,
      },
    });
  }

  let coinsEarned = 0;
  if (!isStaff) {
    try {
      coinsEarned = await awardPracticalDownloadCoins(session.user.id, practical.id, mode);
    } catch (err) {
      console.error("awardPracticalDownloadCoins error:", err);
    }
  }

  const { buffer, filename } = await buildPracticalZip(practical, mode);
  return new NextResponse(new Uint8Array(buffer), {
    status: 200,
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
      "X-Coins-Earned": String(coinsEarned),
    },
  });
}
