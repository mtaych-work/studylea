// Change history
// - 2026-12-23: Accepted both classId and classroomIds form/JSON fields so imports and confirmed existing-student assignments use the selected class consistently; existing students remain unassigned until confirmed.
// - 2026-12-17: Updated admin CSV import to create new students immediately, flag existing student records in the response, and support a follow-up request that assigns flagged existing students to the selected class(es).
// - 2026-12-17: Created admin CSV import endpoint that creates or updates student accounts and optionally assigns them to selected classrooms.

import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { getActiveSession } from "@/lib/account-access";
import { CsvImportError, assignExistingStudentsToClassrooms, importStudentsFromCsv, StudentImportDuplicateAction } from "@/lib/student-csv";

const MAX_FILE_BYTES = 2 * 1024 * 1024;

/**
 * Returns the active administrator session, or null when the caller is not an admin.
 */
async function adminSession() {
  const session = await getActiveSession();
  return session?.user.role === "ADMIN" ? session : null;
}

/** Reads and normalizes class IDs from either form values or a JSON array. */
function parseClassIds(values: unknown[]): string[] {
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

/** Reads and normalizes existing student IDs with actions supplied for the assignment confirmation step. */
function parseStudentActions(value: unknown): { studentId: string; action: "overwrite" | "reject" }[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((item): item is { studentId: string; action: "overwrite" | "reject" } =>
      typeof item === "object" && item !== null &&
      typeof item.studentId === "string" &&
      (item.action === "overwrite" || item.action === "reject")
    )
    .map((item) => ({
      studentId: item.studentId.trim(),
      action: item.action,
    }))
    .filter((item) => item.studentId.length > 0)
    .slice(0, 500);
}

export async function POST(request: Request) {
  const session = await adminSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const contentType = request.headers.get("content-type") || "";
    let csv = "";
    let classId: string = "";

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
      const formClassId = (form.get("classId") || "").toString().trim();
      const formClassIds = parseClassIds([
        form.getAll("classroomIds"),
        form.getAll("classIds"),
      ]);
      classId = formClassId || formClassIds[0] || "";
    } else {
      const body = await request.json().catch(() => null);
      const classroomIds = parseClassIds([body?.classroomIds, body?.classId]);
      classId = classroomIds[0] || "";

      // Follow-up confirmation step: assign existing (flagged) students to the
      // selected classrooms without re-uploading or re-importing the CSV.
      // Supports "overwrite" (assign to classes) or "reject" (skip) per student.
      const studentActions = parseStudentActions(body?.existingStudentActions);
      if (studentActions.length > 0) {
        if (classroomIds.length === 0) {
          return NextResponse.json({ error: "Choose a class to assign the existing students to." }, { status: 400 });
        }
        const foundClassrooms = await prisma.class.findMany({ where: { id: { in: classroomIds } }, select: { id: true } });
        if (foundClassrooms.length !== classroomIds.length) {
          return NextResponse.json({ error: "One or more selected classes no longer exist." }, { status: 400 });
        }
        const assigned = await assignExistingStudentsToClassrooms(studentActions, classroomIds);
        return NextResponse.json({ success: true, ...assigned });
      }
    }

    if (!csv.trim()) {
      return NextResponse.json({ error: "Choose a CSV file with StudentID and Name columns." }, { status: 400 });
    }

    // Validate class selection before importing so no accounts are created
    // when the admin's selected class has been deleted in the meantime.
    if (!classId) {
      return NextResponse.json({ error: "Choose a class to import students into." }, { status: 400 });
    }
    const foundClass = await prisma.class.findFirst({ where: { id: classId }, select: { id: true } });
    if (!foundClass) {
      return NextResponse.json({ error: "Selected class does not exist." }, { status: 400 });
    }

    // New CSV rows are created and assigned now; existing records are returned
    // in `duplicates` so the UI can prompt the admin to assign them afterwards.
    const result = await importStudentsFromCsv(classId, csv);
    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof CsvImportError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    console.error("Admin CSV student import error:", error);
    return NextResponse.json({ error: "Could not import students from the CSV file." }, { status: 500 });
  }
}
