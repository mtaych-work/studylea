// Change history
// - 2026-12-17: Added duplicate student ID confirmation flow with overwrite or reject options.
// - 2026-12-17: Added CSV upload endpoint to create student accounts and enroll them in a teacher's classroom.

import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getTeacherSession } from "@/lib/teacher-classrooms";
import { CsvImportError, importStudentsFromCsv, type DuplicateAction } from "@/lib/student-csv";

type Context = { params: { id: string } };

const MAX_FILE_BYTES = 2 * 1024 * 1024;

function parseDuplicateAction(value: unknown): DuplicateAction | undefined {
  if (value === "overwrite" || value === "reject") return value;
  return undefined;
}

export async function POST(request: Request, { params }: Context) {
  const session = await getTeacherSession();
  if (!session) return NextResponse.json({ error: "Teacher access required." }, { status: 403 });

  const classroom = await prisma.classroom.findFirst({ where: { id: params.id, createdById: session.user.id }, select: { id: true } });
  if (!classroom) return NextResponse.json({ error: "Classroom not found." }, { status: 404 });

  try {
    const contentType = request.headers.get("content-type") || "";
    let csv = "";
    let duplicateAction: DuplicateAction | undefined;

    if (contentType.includes("multipart/form-data")) {
      const form = await request.formData();
      const file = form.get("file");
      if (!file || typeof file === "string") {
        return NextResponse.json({ error: "Choose a CSV file to upload." }, { status: 400 });
      }
      if (file.size > MAX_FILE_BYTES) {
        return NextResponse.json({ error: "The CSV file must be 2MB or smaller." }, { status: 400 });
      }
      csv = await file.text();
      duplicateAction = parseDuplicateAction(form.get("duplicateAction"));
    } else {
      const body = await request.json().catch(() => null);
      csv = typeof body?.csv === "string" ? body.csv : "";
      duplicateAction = parseDuplicateAction(body?.duplicateAction);
      if (Buffer.byteLength(csv, "utf8") > MAX_FILE_BYTES) {
        return NextResponse.json({ error: "The CSV file must be 2MB or smaller." }, { status: 400 });
      }
    }

    if (!csv.trim()) {
      return NextResponse.json({ error: "Choose a CSV file with name and studentID columns." }, { status: 400 });
    }

    const result = await importStudentsFromCsv(classroom.id, csv, duplicateAction);
    if (result.requiresConfirmation) {
      return NextResponse.json(result, { status: 409 });
    }
    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof CsvImportError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    console.error("CSV student import error:", error);
    return NextResponse.json({ error: "Could not import students from the CSV file." }, { status: 500 });
  }
}
