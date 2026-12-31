import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getTutorSession } from "@/lib/tutor-classrooms";
import { parsePracticalZip } from "@/lib/coding-practicals";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const session = await getTutorSession();
  if (!session) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const formData = await req.formData().catch(() => null);
  if (!formData) return NextResponse.json({ error: "Expected multipart/form-data." }, { status: 400 });

  const file = formData.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "Please select a .zip file to upload." }, { status: 400 });
  }
  if (!file.name.toLowerCase().endsWith(".zip")) {
    return NextResponse.json({ error: "Only .zip practical archives are supported." }, { status: 400 });
  }
  if (file.size > 100 * 1024 * 1024) {
    return NextResponse.json({ error: "ZIP file exceeds the 100 MB limit." }, { status: 400 });
  }

  const titleOverride = String(formData.get("title") ?? "").trim();
  const statusRaw = String(formData.get("status") ?? "DRAFT").toUpperCase();
  const status = statusRaw === "PUBLISHED" ? "PUBLISHED" : "DRAFT";
  const solutionsReleased = String(formData.get("solutionsReleased") ?? "false").toLowerCase() === "true";
  const rawClassroomIds = String(formData.get("classroomIds") ?? "").trim();
  const classroomIds = rawClassroomIds
    ? rawClassroomIds.split(",").map((s) => s.trim()).filter(Boolean)
    : [];

  try {
    const buffer = Buffer.from(await file.arrayBuffer());
    const parsed = await parsePracticalZip(buffer);

    const isAdmin = session.user.role?.toUpperCase() === "ADMIN";
    const agg = await prisma.codingPractical.aggregate({
      where: isAdmin ? {} : { createdById: session.user.id },
      _max: { exerciseNumber: true },
    });
    const nextNumber = (agg._max.exerciseNumber ?? 0) + 1;

    const created = await prisma.codingPractical.create({
      data: {
        exerciseNumber: parsed.exerciseNumber && parsed.exerciseNumber > 0 ? parsed.exerciseNumber : nextNumber,
        title: titleOverride || parsed.title,
        topicFolder: parsed.topicFolder,
        summary: null,
        readmePdfBase64: parsed.readmePdfBase64,
        packageJsonContent: parsed.packageJsonContent,
        runnerScriptContent: parsed.runnerScriptContent,
        status,
        solutionsReleased,
        solutionsReleasedAt: solutionsReleased ? new Date() : null,
        createdById: session.user.id,
        questions: {
          create: parsed.questions,
        },
        classrooms: {
          create: classroomIds.map((classroomId) => ({ classroomId, isActive: true })),
        },
      },
      include: {
        questions: { orderBy: { orderIndex: "asc" } },
        classrooms: { include: { classroom: { select: { id: true, name: true, subject: true } } } },
      },
    });

    return NextResponse.json(
      {
        practical: {
          ...created,
          hasPdf: Boolean(created.readmePdfBase64),
          readmePdfBase64: undefined,
        },
      },
      { status: 201 },
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Could not parse the uploaded ZIP file." },
      { status: 400 },
    );
  }
}
