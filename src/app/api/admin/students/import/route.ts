// Change history
// - 2026-12-17: Updated admin CSV import to create new students immediately, flag existing student records in the response, and support a follow-up request that assigns flagged existing students to the selected class(es).
// - 2026-12-17: Created admin CSV import endpoint that creates or updates student accounts and optionally assigns them to selected classrooms.

import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getActiveSession } from "@/lib/account-access";
import { CsvImportError, assignExistingStudentsToClassrooms, importStudentsFromCsv } from "@/lib/student-csv";

const MAX_FILE_BYTES = 2 * 1024 * 1024;

/**
 * Returns the active administrator session, or null when the caller is not an admin.
 */
async function adminSession() {
  const session = await getActiveSession();
  return session?.user.role === "ADMIN" ? session : null;
}

/** Reads and normalizes classroom IDs from either form values or a JSON array. */
function parseClassroomIds(values: unknown[]): string[] {
  const flat = values.flatMap((value) => (Array.isArray(value) ? value : [value]));
  return Array.from(
    new Set(
      flat
        .filter((item): item is string => typeof item === "string")
        .map((item) => item.trim())
        .filter(Boolean),
    ),
  ).slice(0, 200);
}

/** Reads and normalizes existing student IDs supplied for the assignment confirmation step. */
function parseStudentIds(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return Array.from(
    new Set(
      value
        .filter((item): item is string => typeof item === "string")
        .map((item) => item.trim())
        .filter(Boolean),
    ),
  ).slice(0, 500);
}

export async function POST(request: Request) {
  const session = await adminSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const contentType = request.headers.get("content-type") || "";
    let csv = "";
    let classroomIds: string[] = [];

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
      classroomIds = parseClassroomIds(form.getAll("classroomIds"));
    } else {
      const body = await request.json().catch(() => null);
      classroomIds = parseClassroomIds([body?.classroomIds]);

      // Follow-up confirmation step: assign existing (flagged) students to the
      // selected classrooms without re-uploading or re-importing the CSV.
      const existingStudentIds = parseStudentIds(body?.existingStudentIds);
      if (existingStudentIds.length > 0) {
        if (classroomIds.length === 0) {
          return NextResponse.json({ error: "Choose a class to assign the existing students to." }, { status: 400 });
        }
        const foundClassrooms = await prisma.classroom.findMany({ where: { id: { in: classroomIds } }, select: { id: true } });
        if (foundClassrooms.length !== classroomIds.length) {
          return NextResponse.json({ error: "One or more selected classrooms no longer exist." }, { status: 400 });
        }
        const assigned = await assignExistingStudentsToClassrooms(existingStudentIds, classroomIds);
        return NextResponse.json({ success: true, ...assigned });
      }

      csv = typeof body?.csv === "string" ? body.csv : "";
      if (Buffer.byteLength(csv, "utf8") > MAX_FILE_BYTES) {
        return NextResponse.json({ error: "The CSV file must be 2MB or smaller." }, { status: 400 });
      }
    }

    if (!csv.trim()) {
      return NextResponse.json({ error: "Choose a CSV file with StudentID and Name columns." }, { status: 400 });
    }

    // Validate classroom selection before importing so no accounts are created
    // when the admin's selected classrooms have been deleted in the meantime.
    if (classroomIds.length > 0) {
      const found = await prisma.classroom.findMany({ where: { id: { in: classroomIds } }, select: { id: true } });
      if (found.length !== classroomIds.length) {
        return NextResponse.json({ error: "One or more selected classrooms no longer exist." }, { status: 400 });
      }
    }

    // New CSV rows are created and assigned now; existing records are returned
    // in `duplicates` so the UI can prompt the admin to assign them afterwards.
    const result = await importStudentsFromCsv(classroomIds, csv);
    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof CsvImportError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    console.error("Admin CSV student import error:", error);
    return NextResponse.json({ error: "Could not import students from the CSV file." }, { status: 500 });
  }
}
