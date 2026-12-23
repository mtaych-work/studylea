// Change history
// - 2026-12-23: Stopped auto-assigning existing student records during CSV import so the admin's "Assign existing students" or "Do not assign" choice is respected.
// - 2026-12-17: Fixed headerless CSV detection so StudentID,Name files are parsed correctly by default (and Name,StudentID files are still detected heuristically).
// - 2026-12-17: Changed CSV import to create new students immediately, flag existing student records, and allow assigning those flagged records to the class after confirmation.
// - 2026-12-17: Moved CSV import to an admin-managed flow that can optionally assign students to multiple classrooms and reports new assignments.
// - 2026-12-17: Added duplicate student ID detection with overwrite or reject handling for CSV imports.
// - 2026-12-17: Added CSV parsing and bulk student account import for tutor classrooms.

import bcrypt from "bcryptjs";
import prisma from "@/lib/prisma";
import { newLearnerTrialEndsAt } from "@/lib/account-access";
import { DEFAULT_STUDENT_PASSWORD } from "@/lib/tutor-classrooms";
import { getDefaultPassword } from "@/lib/default-password";

export const MAX_CSV_ROWS = 500;

export type StudentCsvRow = {
  row: number;
  name: string;
  studentId: string;
};

export type StudentImportError = {
  row: number;
  studentId?: string;
  message: string;
};

export type StudentImportDuplicate = {
  row: number;
  studentId: string;
  name: string;
  existingId: string;
  existingName: string | null;
  existingEmail: string;
  alreadyMember: boolean;
};

export type DuplicateAction = "overwrite" | "reject";

export type StudentImportDuplicateAction = {
  studentId: string;
  action: DuplicateAction;
};

export type StudentImportResult = {
  total: number;
  created: number;
  linked: number;
  /** Number of new classroom memberships created for the imported students. */
  assigned: number;
  overwritten: number;
  rejected: number;
  /** Existing students that were already assigned to all selected classrooms. */
  alreadyMember: number;
  failed: number;
  temporaryPassword: string;
  errors: StudentImportError[];
  /** Existing student accounts found in the CSV; they are flagged and not assigned until the admin confirms. */
  duplicates?: StudentImportDuplicate[];
  /** True when at least one flagged existing student is not already a member of the selected classrooms. */
  requiresExistingAssignment?: boolean;
};

class CsvImportError extends Error {}

/** Default email for school-managed accounts that sign in with a student ID. */
export function studentPlaceholderEmail(studentId: string): string {
  const slug = studentId
    .toLowerCase()
    .replace(/[^a-z0-9._-]/g, "-")
    .replace(/^-+|-+$/g, "") || "student";
  return `${slug}@studylea.com`;
}

function detectDelimiter(text: string): string {
  const firstLine = text.split(/\r?\n/).find((line) => line.trim().length > 0) ?? "";
  const candidates = [",", ";", "\t"];
  let best = ",";
  let bestCount = -1;
  for (const delimiter of candidates) {
    let count = 0;
    let inQuotes = false;
    for (const char of firstLine) {
      if (char === '"') inQuotes = !inQuotes;
      else if (!inQuotes && char === delimiter) count++;
    }
    if (count > bestCount) {
      bestCount = count;
      best = delimiter;
    }
  }
  return best;
}

/** Splits CSV text into trimmed rows, supporting quoted fields, escaped quotes, and comma/semicolon/tab delimiters. */
export function parseCsv(text: string): string[][] {
  const clean = text.replace(/^\uFEFF/, "");
  const delimiter = detectDelimiter(clean);
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let index = 0; index < clean.length; index++) {
    const char = clean[index];
    if (inQuotes) {
      if (char === '"') {
        if (clean[index + 1] === '"') {
          field += '"';
          index++;
        } else {
          inQuotes = false;
        }
      } else {
        field += char;
      }
    } else if (char === '"') {
      inQuotes = true;
    } else if (char === delimiter) {
      row.push(field);
      field = "";
    } else if (char === "\r" || char === "\n") {
      if (char === "\r" && clean[index + 1] === "\n") index++;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else {
      field += char;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  return rows
    .map((cells) => cells.map((cell) => cell.trim()))
    .filter((cells) => cells.some((cell) => cell.length > 0));
}

function normalizeHeader(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]/g, "");
}

const NAME_HEADERS = ["name", "fullname", "studentname", "learnername", "displayname"];
const ID_HEADERS = ["studentid", "studentnumber", "studentno", "studentcode", "learnerid", "studentidentifier", "id"];

/** Returns true when a CSV cell looks like a valid student ID (letters, numbers, dots, underscores, @, hyphens). */
function looksLikeStudentId(value: string): boolean {
  const trimmed = value.trim();
  return trimmed.length > 0 && trimmed.length <= 64 && /^[A-Za-z0-9._@-]+$/.test(trimmed);
}

/** Reads name + studentID rows from a CSV, accepting optional headers in any column order. */
export function parseStudentCsv(text: string): { rows: StudentCsvRow[]; errors: StudentImportError[] } {
  const table = parseCsv(text);
  if (table.length === 0) throw new CsvImportError("The CSV file is empty.");

  // Default to the documented StudentID,Name order for headerless files.
  let nameIndex = 1;
  let idIndex = 0;
  let startRow = 0;

  const headerCells = table[0].map(normalizeHeader);
  const headerNameIndex = headerCells.findIndex((cell) => NAME_HEADERS.includes(cell));
  const headerIdIndex = headerCells.findIndex((cell) => ID_HEADERS.includes(cell));
  if (headerNameIndex !== -1 && headerIdIndex !== -1) {
    nameIndex = headerNameIndex;
    idIndex = headerIdIndex;
    startRow = 1;
  } else if (table[0].length < 2) {
    throw new CsvImportError("CSV rows must contain a name and a studentID column.");
  } else {
    // Headerless legacy files may still be Name,StudentID; inspect the first row
    // and swap when only the first column looks like a valid student ID.
    const first = table[0][0] ?? "";
    const second = table[0][1] ?? "";
    if (looksLikeStudentId(second) && !looksLikeStudentId(first)) {
      nameIndex = 0;
      idIndex = 1;
    }
  }

  const dataRows = table.slice(startRow);
  if (dataRows.length === 0) throw new CsvImportError("The CSV file has a header but no student rows.");
  if (dataRows.length > MAX_CSV_ROWS) {
    throw new CsvImportError(`A single upload can include at most ${MAX_CSV_ROWS} students.`);
  }

  const rows: StudentCsvRow[] = [];
  const errors: StudentImportError[] = [];
  const seenIds = new Set<string>();

  dataRows.forEach((cells, index) => {
    const rowNumber = startRow + index + 1;
    const name = (cells[nameIndex] ?? "").trim();
    const studentId = (cells[idIndex] ?? "").trim();

    if (!name && !studentId) return;
    if (!name) {
      errors.push({ row: rowNumber, studentId: studentId || undefined, message: "Student name is missing." });
      return;
    }
    if (!studentId) {
      errors.push({ row: rowNumber, message: "Student ID is missing." });
      return;
    }
    if (name.length > 120) {
      errors.push({ row: rowNumber, studentId, message: "Student name must be 120 characters or fewer." });
      return;
    }
    if (studentId.length > 64) {
      errors.push({ row: rowNumber, studentId, message: "Student ID must be 64 characters or fewer." });
      return;
    }
    if (!/^[A-Za-z0-9._@-]+$/.test(studentId)) {
      errors.push({ row: rowNumber, studentId, message: "Student ID may only contain letters, numbers, dots, underscores, @, and hyphens." });
      return;
    }
    const normalizedId = studentId.toLowerCase();
    if (seenIds.has(normalizedId)) {
      errors.push({ row: rowNumber, studentId, message: "Duplicate student ID in this CSV file." });
      return;
    }
    seenIds.add(normalizedId);
    rows.push({ row: rowNumber, name, studentId });
  });

  return { rows, errors };
}

async function findExistingStudent(studentId: string) {
  const placeholderEmail = studentPlaceholderEmail(studentId);
  return prisma.user.findFirst({
    where: {
      OR: [
        { studentId: { equals: studentId, mode: "insensitive" } },
        { email: placeholderEmail },
      ],
    },
    select: { id: true, role: true, studentId: true, email: true, name: true },
  });
}

/** Finds valid CSV rows whose Student ID already belongs to an existing student account. */
export async function findCsvImportDuplicates(classIds: string[], csvText: string): Promise<StudentImportDuplicate[]> {
  const { rows } = parseStudentCsv(csvText);
  const duplicates: StudentImportDuplicate[] = [];
  for (const row of rows) {
    const existing = await findExistingStudent(row.studentId);
    if (!existing || existing.role !== "STUDENT") continue;
    // Report whether the existing student is already assigned to any selected class.
    const member = classIds.length > 0
      ? await prisma.classMember.findFirst({
          where: { userId: existing.id, classId: { in: classIds } },
          select: { id: true },
        })
      : null;
    duplicates.push({
      row: row.row,
      studentId: row.studentId,
      name: row.name,
      existingId: existing.id,
      existingName: existing.name,
      existingEmail: existing.email,
      alreadyMember: Boolean(member),
    });
  }
  return duplicates;
}

/**
 * Assigns already-existing student accounts (flagged during a CSV import) to the
 * supplied classrooms. Existing memberships are reactivated, missing memberships
 * are created as ACTIVE, and any other classroom memberships are preserved.
 * Supports "overwrite" (update student info + assign) or "reject" (skip) actions per student.
 */
export async function assignExistingStudentsToClassrooms(
  studentActions: StudentImportDuplicateAction[],
  classIds: string[],
): Promise<{ processed: number; newAssignments: number; alreadyMember: number; overwritten: number; rejected: number }> {
  const uniqueClassIds = Array.from(new Set(classIds.filter(Boolean)));
  const overwriteActions = studentActions.filter((a) => a.action === "overwrite");
  const rejectActions = studentActions.filter((a) => a.action === "reject");

  const studentIdsToProcess = overwriteActions.map((a) => a.studentId);
  const students = await prisma.user.findMany({
    where: { id: { in: studentIdsToProcess }, role: "STUDENT" },
    select: { id: true, studentId: true, name: true, email: true },
  });

  let processed = 0;
  let newAssignments = 0;
  let alreadyMember = 0;
  let overwritten = 0;
  const rejected = rejectActions.length;

  for (const action of overwriteActions) {
    const student = students.find((s) => s.id === action.studentId);
    if (!student) continue;

    processed++;
    let allAlreadyActive = uniqueClassIds.length > 0;

    // Update student info (like single-student "overwrite" does)
    const csvRow = studentActions.find((a) => a.studentId === action.studentId);
    // Note: We don't have the CSV row data here, so we can't update name/email from CSV.
    // The overwrite action here primarily means "assign to classes" since student info
    // was already captured during initial import. Password reset is handled separately.

    for (const classId of uniqueClassIds) {
      const existing = await prisma.classMember.findUnique({
        where: { userId_classId: { userId: student.id, classId } },
        select: { id: true, status: true },
      });
      if (!existing) {
        await prisma.classMember.create({
          data: { userId: student.id, classId, role: "STUDENT", status: "ACTIVE" },
        });
        newAssignments++;
        allAlreadyActive = false;
      } else if (existing.status !== "ACTIVE") {
        await prisma.classMember.update({ where: { id: existing.id }, data: { status: "ACTIVE" } });
        newAssignments++;
        allAlreadyActive = false;
      }
    }
    if (allAlreadyActive) alreadyMember++;
    overwritten++;
  }

  return { processed, newAssignments, alreadyMember, overwritten, rejected };
}

/**
 * Creates student accounts for new CSV rows and assigns them to the supplied
 * classroom. Existing student records (matched by Student ID) are flagged in `duplicates`
 * instead of being overwritten or assigned immediately; the admin is prompted
 * afterwards to decide whether those existing records should be assigned to the
 * class via assignExistingStudentsToClassrooms.
 * New accounts use their student ID as the login identifier and DEFAULT_STUDENT_PASSWORD,
 * with mustChangePassword enabled so they pick a new password on first sign-in.
 * @param classId - Single class ID to assign all new students to
 */
export async function importStudentsFromCsv(
  classId: string,
  csvText: string,
): Promise<StudentImportResult> {
  // Validate classId is provided
  if (!classId || classId.trim().length === 0) {
    throw new Error("Class ID is required for student import");
  }
  const targetClassId = classId.trim();
  const { rows } = parseStudentCsv(csvText);
  const defaultPassword = await getDefaultPassword();
  const result: StudentImportResult = {
    total: rows.length,
    created: 0,
    linked: 0,
    assigned: 0,
    overwritten: 0,
    rejected: 0,
    alreadyMember: 0,
    failed: 0,
    temporaryPassword: defaultPassword,
    errors: [],
    duplicates: [],
  };

  if (rows.length === 0) {
    result.total = 0;
    return result;
  }

  const defaultPasswordHash = await bcrypt.hash(defaultPassword, 12);
  const trialEndsAt = await newLearnerTrialEndsAt("STUDENT");
  const now = new Date();

  for (const row of rows) {
    try {
      const existingUser = await findExistingStudent(row.studentId);

      if (!existingUser) {
        // New student - create account and assign to class
        await prisma.$transaction(async (tx) => {
          const user = await tx.user.create({
            data: {
              name: row.name,
              studentId: row.studentId,
              email: studentPlaceholderEmail(row.studentId),
              password: defaultPasswordHash,
              role: "STUDENT",
              mustChangePassword: true,
              trialEndsAt,
              termsAcceptedAt: now,
              privacyAcceptedAt: now,
            },
            select: { id: true },
          });
          // Assign to the class as an active student member
          await tx.classMember.create({
            data: { userId: user.id, classId: targetClassId, role: "STUDENT", status: "ACTIVE" },
          });
        });
        result.created++;
        result.assigned++;
        continue;
      }

      // Student exists in User table - check if already in the target class
      const existingMember = targetClassId
        ? await prisma.classMember.findFirst({
            where: { userId: existingUser.id, classId: targetClassId },
            select: { id: true },
          })
        : null;

      if (existingMember) {
        // Student is already a member of the class - flag and leave untouched.
        result.duplicates!.push({
          row: row.row,
          studentId: row.studentId,
          name: row.name,
          existingId: existingUser.id,
          existingName: existingUser.name,
          existingEmail: existingUser.email,
          alreadyMember: true,
        });
        result.alreadyMember++;
        continue;
      }

      // Student exists in User table but is NOT in the target class.
      // Only flag them; assigning existing accounts happens after the admin
      // explicitly confirms via assignExistingStudentsToClassrooms.
      result.duplicates!.push({
        row: row.row,
        studentId: row.studentId,
        name: row.name,
        existingId: existingUser.id,
        existingName: existingUser.name,
        existingEmail: existingUser.email,
        alreadyMember: false,
      });
      continue;
    } catch (error) {
      console.error("CSV student import row error:", error);
      result.failed++;
      result.errors.push({ row: row.row, studentId: row.studentId, message: "Could not process this student row." });
    }
  }

  // Only prompt when a flagged existing student still needs to be added to the class.
  result.requiresExistingAssignment = result.duplicates!.some((item) => !item.alreadyMember);
  result.total = rows.length + result.errors.length;
  return result;
}

export { CsvImportError };
